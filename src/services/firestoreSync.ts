import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  runTransaction,
  serverTimestamp,
  orderBy,
  query,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import {
  UserProfile,
  Transaction,
  SupportTicket,
  SiteSettings,
  ReferralCodeItem,
  AffiliateRequestItem,
  AffiliateRequestStatus,
  AdminSecretSettings,
  TutorialGuide,
  GameOverrideItem,
  AccountChannelType,
  PaymentMethod,
} from '../types';
import { StoredAccountRecord, DEFAULT_SITE_SETTINGS } from '../utils/storage';

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizeId(val: string, maxLen = 128): string {
  const cleaned = val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned || 'id_' + Date.now();
}

function appendRecentTxId(prevIds: unknown, newId: string): string[] {
  const cleanId = sanitizeId(newId, 64);
  const existing = Array.isArray(prevIds)
    ? prevIds
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => sanitizeId(x, 64))
    : [];
  return [cleanId, ...existing.filter((id) => id !== cleanId)].slice(0, 30);
}

function docToTransaction(
  docId: string,
  data: Record<string, unknown>,
  fallbackUid = ''
): Transaction {
  return {
    id: String(data.id || docId),
    userId: String(data.userId || fallbackUid),
    type: data.type as Transaction['type'],
    title: String(data.title || ''),
    amount: Number(data.amount || 0),
    method: data.method as PaymentMethod | undefined,
    senderPhone: data.senderPhone ? String(data.senderPhone) : undefined,
    receiverPhone: data.receiverPhone ? String(data.receiverPhone) : undefined,
    trxId: data.trxId ? String(data.trxId) : undefined,
    status: data.status as Transaction['status'],
    date: String(data.date || ''),
    note: data.note ? String(data.note) : undefined,
  };
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(input);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuf));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-char hex fallback if crypto.subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const chunk = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4);
  return chunk.slice(0, 64);
}

export async function getUsernameLookupKey(username: string): Promise<string> {
  return sha256Hex(`uname:${username.trim().toLowerCase()}`);
}

function toAsciiDigits(input: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return input.replace(/[০-৯]/g, (ch) => String(bn.indexOf(ch)));
}

export async function getPhoneLookupKey(phone: string): Promise<string | null> {
  const digits = toAsciiDigits(phone).replace(/[^\d]/g, '');
  if (digits.length < 6) return null;
  const tail = digits.length >= 10 ? digits.slice(-10) : digits;
  return sha256Hex(`phone:${tail}`);
}

export interface CloudUserRecord {
  uid: string;
  username: string;
  country: string;
  phone: string;
  email?: string;
  password?: string;
  balance: number;
  totalEarnings: number;
  totalBetsCount: number;
  winsCount: number;
  lossCount: number;
  vipLevel: number;
  referralCode?: string;
  customWinRate?: number | null;
  suspended?: boolean;
  joinedAt: string;
}

export function normalizeRegistrationUsername(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

export async function checkUsernameAvailabilityInFirestore(
  username: string
): Promise<'AVAILABLE' | 'TAKEN' | 'ERROR'> {
  const clean = normalizeRegistrationUsername(username);
  if (!clean) return 'AVAILABLE';
  const key = await getUsernameLookupKey(clean);
  const path = `usernames/${key}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    return snap.exists() ? 'TAKEN' : 'AVAILABLE';
  } catch (error) {
    console.warn('Username lookup check error:', path, error);
    return 'ERROR';
  }
}

export async function isUsernameTakenInFirestore(username: string): Promise<boolean> {
  const status = await checkUsernameAvailabilityInFirestore(username);
  return status === 'TAKEN';
}

export interface ReferralCodeLookupResult {
  exists: boolean;
  active: boolean;
  code: string;
  agentName: string;
  bonusAmount: number;
}

export async function lookupReferralCodeInFirestore(
  rawCode: string
): Promise<ReferralCodeLookupResult | null> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode || !/^[A-Z0-9_-]{1,32}$/.test(cleanCode)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'referralCodes', cleanCode));
    if (!snap.exists()) {
      return {
        exists: false,
        active: false,
        code: cleanCode,
        agentName: '',
        bonusAmount: 0,
      };
    }
    const d = snap.data();
    return {
      exists: true,
      active: d.active === true,
      code: String(d.code || cleanCode),
      agentName: String(d.agentName || ''),
      bonusAmount: Math.max(0, Math.min(5000, Number(d.bonusAmount || 0))),
    };
  } catch {
    return null;
  }
}

export async function registerPlayerInFirestore(
  profile: UserProfile,
  password: string,
  email?: string | null,
  referralBonusAmount = 0
): Promise<{ bonusApplied: number; bonusTx?: Transaction }> {
  const safeUid = sanitizeId(profile.id, 128);
  const username = clampStr(normalizeRegistrationUsername(profile.name || 'Player'), 64);
  const country = clampStr(profile.country || '🇧🇩 বাংলাদেশ', 80);
  const phone = clampStr(profile.phone || '+88000000', 32);
  const joinedAt = clampStr(profile.joinedAt || 'আজ', 64);
  const normalizedRefCode = (profile.referralCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  const cleanBonus =
    normalizedRefCode && Number.isFinite(referralBonusAmount) && referralBonusAmount > 0
      ? Math.round(Math.min(5000, referralBonusAmount) * 100) / 100
      : 0;

  const unameKey = await getUsernameLookupKey(username);
  const phoneKey = await getPhoneLookupKey(phone);
  const passHash = await sha256Hex(password);

  const userRef = doc(db, 'users', safeUid);
  const privateRef = doc(db, 'users', safeUid, 'private', 'info');
  const unameRef = doc(db, 'usernames', unameKey);

  const publicPayload: Record<string, unknown> = {
    uid: safeUid,
    username,
    country,
    balance: cleanBonus,
    totalEarnings: 0,
    totalBetsCount: 0,
    winsCount: 0,
    lossCount: 0,
    vipLevel: 1,
    joinedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (normalizedRefCode) {
    publicPayload.referralCode = normalizedRefCode;
  }

  let bonusTx: Transaction | undefined;
  const bonusTxId =
    cleanBonus > 0
      ? sanitizeId('ref_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), 64)
      : '';
  if (cleanBonus > 0 && bonusTxId) {
    publicPayload.lastTxId = bonusTxId;
    publicPayload.recentTxIds = [bonusTxId];
    bonusTx = {
      id: bonusTxId,
      userId: safeUid,
      type: 'BONUS',
      title: clampStr(`রেফারেল সাইনআপ বোনাস (${normalizedRefCode})`, 160),
      amount: cleanBonus,
      status: 'COMPLETED',
      date: joinedAt,
    };
  }

  const privatePayload: Record<string, unknown> = {
    uid: safeUid,
    phone: phone.length >= 4 ? phone : '+8800000',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (email && email.trim()) {
    privatePayload.email = clampStr(email, 128);
  }
  if (password) {
    privatePayload.password = password.slice(0, 128);
  }

  try {
    await runTransaction(db, async (trx) => {
      // Firestore requires ALL reads to execute before ANY writes inside a transaction.
      const existingUname = await trx.get(unameRef);
      if (existingUname.exists()) {
        throw new Error('USERNAME_TAKEN');
      }

      const phoneRef = phoneKey ? doc(db, 'phoneLookups', phoneKey) : null;
      const existingPhone = phoneRef ? await trx.get(phoneRef) : null;

      trx.set(userRef, publicPayload);
      trx.set(privateRef, privatePayload);
      if (bonusTx && bonusTxId) {
        trx.set(doc(db, 'transactions', bonusTxId), {
          id: bonusTxId,
          userId: safeUid,
          type: 'BONUS',
          title: bonusTx.title,
          amount: cleanBonus,
          status: 'COMPLETED',
          date: joinedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      trx.set(unameRef, {
        key: unameKey,
        uid: safeUid,
        username,
        passHash,
        createdAt: serverTimestamp(),
      });

      if (phoneRef && phoneKey && existingPhone && !existingPhone.exists()) {
        trx.set(phoneRef, {
          key: phoneKey,
          uid: safeUid,
          username,
          passHash,
          createdAt: serverTimestamp(),
        });
      }
    });
    return { bonusApplied: cleanBonus, bonusTx };
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `users/${safeUid}`);
  }
}

export async function loginPlayerFromFirestore(
  identifier: string,
  password: string
): Promise<
  | { status: 'OK'; profile: UserProfile }
  | { status: 'WRONG_PASSWORD' }
  | { status: 'NOT_FOUND' }
  | { status: 'SUSPENDED' }
> {
  const clean = identifier.trim();
  const passHash = await sha256Hex(password);

  const unameKey = await getUsernameLookupKey(clean);
  const phoneKey = await getPhoneLookupKey(clean);

  let lookupData: Record<string, unknown> | null = null;

  try {
    const unameSnap = await getDoc(doc(db, 'usernames', unameKey));
    if (unameSnap.exists()) {
      lookupData = unameSnap.data();
    } else if (phoneKey) {
      const phoneSnap = await getDoc(doc(db, 'phoneLookups', phoneKey));
      if (phoneSnap.exists()) {
        lookupData = phoneSnap.data();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${unameKey}`);
  }

  if (!lookupData) {
    return { status: 'NOT_FOUND' };
  }

  if (String(lookupData.passHash || '') !== passHash) {
    return { status: 'WRONG_PASSWORD' };
  }

  const uid = String(lookupData.uid || '');
  if (!uid) return { status: 'NOT_FOUND' };

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return { status: 'NOT_FOUND' };
    const data = userSnap.data();
    if (data.suspended === true) {
      return { status: 'SUSPENDED' };
    }
    const isPhone = /^[+\d\s-]+$/.test(clean);

    const profile: UserProfile = {
      id: String(data.uid || uid),
      name: String(data.username || lookupData.username || clean),
      country: String(data.country || '🇧🇩 বাংলাদেশ'),
      phone: isPhone ? clean : 'ভেরিফাইড ফোন',
      balance: Number(data.balance || 0),
      totalEarnings: Number(data.totalEarnings || 0),
      totalBetsCount: Number(data.totalBetsCount || 0),
      winsCount: Number(data.winsCount || 0),
      lossCount: Number(data.lossCount || 0),
      vipLevel: Number(data.vipLevel || 1),
      avatarSeed: String(data.username || 'usr').slice(0, 3).toLowerCase(),
      joinedAt: String(data.joinedAt || 'আজ'),
      referralCode: data.referralCode ? String(data.referralCode) : undefined,
      suspended: false,
      freeSpinAvailable: true,
    };

    return { status: 'OK', profile };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export interface FetchedPlayerProfile {
  exists: boolean;
  balance: number;
  totalEarnings: number;
  suspended?: boolean;
  lastTxId?: string;
  recentTxIds?: string[];
}

export async function fetchPlayerProfileFromFirestore(
  playerUid: string
): Promise<FetchedPlayerProfile | null> {
  const safeUid = sanitizeId(playerUid, 128);
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return { exists: false, balance: 0, totalEarnings: 0 };
    const data = snap.data();
    const recentTxIds = Array.isArray(data.recentTxIds)
      ? data.recentTxIds
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 30)
      : undefined;
    return {
      exists: true,
      balance: Number(data.balance || 0),
      totalEarnings: Number(data.totalEarnings || 0),
      suspended: data.suspended === true,
      lastTxId: typeof data.lastTxId === 'string' ? data.lastTxId : undefined,
      recentTxIds,
    };
  } catch {
    return null;
  }
}

export async function fetchTransactionsByIdsFromFirestore(
  txIds: string[]
): Promise<Transaction[]> {
  const uniqueIds = Array.from(
    new Set(
      txIds
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => sanitizeId(x, 64))
    )
  ).slice(0, 30);

  if (uniqueIds.length === 0) return [];

  const results = await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snap = await getDoc(doc(db, 'transactions', id));
        if (!snap.exists()) return null;
        return docToTransaction(snap.id, snap.data());
      } catch {
        return null;
      }
    })
  );

  return results.filter((tx): tx is Transaction => tx !== null);
}

export async function syncPlayerToFirestore(
  playerUid: string,
  profile: UserProfile,
  email?: string | null,
  password?: string,
  options?: { onlyIfMissing?: boolean }
): Promise<boolean> {
  const safeUid = sanitizeId(playerUid, 128);
  const userRef = doc(db, 'users', safeUid);
  const privateRef = doc(db, 'users', safeUid, 'private', 'info');
  const path = `users/${safeUid}`;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists() && options?.onlyIfMissing) {
      return false;
    }
    const username = clampStr(normalizeRegistrationUsername(profile.name || 'Player'), 64);
    const country = clampStr(profile.country || '🇧🇩 বাংলাদেশ', 80);
    const phone = clampStr(profile.phone || '+880 00000000', 32);
    const joinedAt = clampStr(profile.joinedAt || 'আজ', 64);
    const cleanRefCode = (profile.referralCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);

    if (!snap.exists()) {
      const batch = writeBatch(db);
      const isSignedAdmin = !!auth.currentUser;
      const publicPayload: Record<string, unknown> = {
        uid: safeUid,
        username,
        country,
        balance: isSignedAdmin ? Math.max(0, Number(profile.balance) || 0) : 0,
        totalEarnings: isSignedAdmin ? Math.max(0, Number(profile.totalEarnings) || 0) : 0,
        totalBetsCount: isSignedAdmin ? Math.max(0, Number(profile.totalBetsCount) || 0) : 0,
        winsCount: isSignedAdmin ? Math.max(0, Number(profile.winsCount) || 0) : 0,
        lossCount: isSignedAdmin ? Math.max(0, Number(profile.lossCount) || 0) : 0,
        vipLevel: isSignedAdmin ? Math.min(100, Math.max(1, Number(profile.vipLevel) || 1)) : 1,
        joinedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanRefCode) {
        publicPayload.referralCode = cleanRefCode;
      }

      const privatePayload: Record<string, unknown> = {
        uid: safeUid,
        phone: phone.length >= 4 ? phone : '+8800000',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (email && email.trim()) {
        privatePayload.email = clampStr(email, 128);
      }
      if (password) {
        privatePayload.password = password.slice(0, 128);
      }

      batch.set(userRef, publicPayload);
      batch.set(privateRef, privatePayload);

      if (password) {
        const unameKey = await getUsernameLookupKey(username);
        const phoneKey = await getPhoneLookupKey(phone);
        const passHash = await sha256Hex(password);
        batch.set(doc(db, 'usernames', unameKey), {
          key: unameKey,
          uid: safeUid,
          username,
          passHash,
          createdAt: serverTimestamp(),
        });
        if (phoneKey) {
          batch.set(doc(db, 'phoneLookups', phoneKey), {
            key: phoneKey,
            uid: safeUid,
            username,
            passHash,
            createdAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } else {
      await updateDoc(userRef, {
        balance: Math.max(0, Number(profile.balance) || 0),
        totalEarnings: Math.max(0, Number(profile.totalEarnings) || 0),
        totalBetsCount: Math.max(0, Number(profile.totalBetsCount) || 0),
        winsCount: Math.max(0, Number(profile.winsCount) || 0),
        lossCount: Math.max(0, Number(profile.lossCount) || 0),
        vipLevel: Math.min(100, Math.max(1, Number(profile.vipLevel) || 1)),
        updatedAt: serverTimestamp(),
      });
      if (password && auth.currentUser) {
        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          await updateDoc(privateRef, {
            password: password.slice(0, 128),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(privateRef, {
            uid: safeUid,
            phone: phone.length >= 4 ? phone : '+8800000',
            password: password.slice(0, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const unameKey = await getUsernameLookupKey(username);
        const phoneKey = await getPhoneLookupKey(phone);
        const passHash = await sha256Hex(password);
        const unameRef = doc(db, 'usernames', unameKey);
        const unameSnap = await getDoc(unameRef);
        if (!unameSnap.exists()) {
          await setDoc(unameRef, {
            key: unameKey,
            uid: safeUid,
            username,
            passHash,
            createdAt: serverTimestamp(),
          });
        } else {
          const existingLookup = unameSnap.data();
          if (
            String(existingLookup.uid || '') === safeUid &&
            (String(existingLookup.passHash || '') !== passHash ||
              String(existingLookup.username || '') !== username)
          ) {
            await updateDoc(unameRef, {
              username,
              passHash,
            });
          }
        }
        if (phoneKey) {
          const phoneRef = doc(db, 'phoneLookups', phoneKey);
          const phoneSnap = await getDoc(phoneRef);
          if (!phoneSnap.exists()) {
            await setDoc(phoneRef, {
              key: phoneKey,
              uid: safeUid,
              username,
              passHash,
              createdAt: serverTimestamp(),
            });
          } else {
            const existingLookup = phoneSnap.data();
            if (
              String(existingLookup.uid || '') === safeUid &&
              (String(existingLookup.passHash || '') !== passHash ||
                String(existingLookup.username || '') !== username)
            ) {
              await updateDoc(phoneRef, {
                username,
                passHash,
              });
            }
          }
        }
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncTransactionToFirestore(
  playerUid: string,
  tx: Transaction
): Promise<void> {
  const safeUid = sanitizeId(playerUid, 128);
  const safeTxId = sanitizeId(tx.id, 64);
  const path = `transactions/${safeTxId}`;
  const txRef = doc(db, 'transactions', safeTxId);

  try {
    const payload: Record<string, unknown> = {
      id: safeTxId,
      userId: safeUid,
      type: tx.type,
      title: clampStr(tx.title || 'লেনদেন', 160),
      amount: Math.max(0, Number(tx.amount) || 0),
      status: tx.type === 'WITHDRAW' || tx.type === 'DEPOSIT' ? 'PENDING' : tx.status,
      date: clampStr(tx.date || 'আজ', 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (tx.method) payload.method = tx.method;
    if (tx.senderPhone) payload.senderPhone = clampStr(tx.senderPhone, 32);
    if (tx.receiverPhone) payload.receiverPhone = clampStr(tx.receiverPhone, 32);
    if (tx.trxId) payload.trxId = clampStr(tx.trxId, 64);

    await setDoc(txRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordGameUpdateInFirestore(
  playerUid: string,
  params: {
    txId: string;
    type: 'GAME_ENTRY' | 'GAME_WIN' | 'GAME_LOSS' | 'BET_WON' | 'BET_CASHOUT' | 'QUIZ_WIN';
    title: string;
    amount: number;
    date: string;
    incrementBetCount: boolean;
  }
): Promise<
  | { synced: true; balance: number; totalEarnings: number }
  | {
      synced: false;
      reason: 'NOT_FOUND' | 'INSUFFICIENT' | 'SKIPPED' | 'SUSPENDED' | 'ERROR';
      balance?: number;
    }
> {
  const safeUid = sanitizeId(playerUid, 128);
  const safeTxId = sanitizeId(params.txId, 64);
  const userRef = doc(db, 'users', safeUid);
  const txRef = doc(db, 'transactions', safeTxId);

  try {
    return await runTransaction(db, async (trx) => {
      const userSnap = await trx.get(userRef);
      if (!userSnap.exists()) {
        return { synced: false as const, reason: 'NOT_FOUND' as const };
      }

      const data = userSnap.data();
      if (data.suspended === true) {
        return { synced: false as const, reason: 'SUSPENDED' as const };
      }
      const prevBalance = Number(data.balance || 0);
      const prevEarnings = Number(data.totalEarnings || 0);
      const prevBets = Number(data.totalBetsCount || 0);
      const prevWins = Number(data.winsCount || 0);
      const prevLoss = Number(data.lossCount || 0);

      const cleanAmount = Math.round(Math.max(0, Number(params.amount) || 0) * 100) / 100;

      let effectiveAmount = cleanAmount;
      let nextBalance = prevBalance;
      let nextEarnings = prevEarnings;
      let nextBets = prevBets;
      let nextWins = prevWins;
      let nextLoss = prevLoss;

      if (params.type === 'GAME_ENTRY') {
        if (cleanAmount <= 0) {
          return { synced: false as const, reason: 'SKIPPED' as const, balance: prevBalance };
        }
        if (prevBalance < cleanAmount) {
          return { synced: false as const, reason: 'INSUFFICIENT' as const, balance: prevBalance };
        }
        nextBalance = Math.max(0, Math.round((prevBalance - cleanAmount) * 100) / 100);
        nextBets = prevBets + 1;
      } else if (params.type === 'GAME_LOSS') {
        effectiveAmount = Math.round(Math.min(cleanAmount, prevBalance, 10) * 100) / 100;
        nextBalance = Math.max(0, Math.round((prevBalance - effectiveAmount) * 100) / 100);
        nextLoss = prevLoss + 1;
        nextBets = params.incrementBetCount ? prevBets + 1 : prevBets;
      } else {
        effectiveAmount = Math.round(Math.min(cleanAmount, 25000) * 100) / 100;
        if (effectiveAmount <= 0) {
          return { synced: false as const, reason: 'SKIPPED' as const, balance: prevBalance };
        }
        nextBalance = Math.round((prevBalance + effectiveAmount) * 100) / 100;
        nextEarnings = Math.round((prevEarnings + effectiveAmount) * 100) / 100;
        nextWins = prevWins + 1;
        nextBets = params.incrementBetCount ? prevBets + 1 : prevBets;
      }

      trx.update(userRef, {
        balance: nextBalance,
        totalEarnings: nextEarnings,
        totalBetsCount: nextBets,
        winsCount: nextWins,
        lossCount: nextLoss,
        lastTxId: safeTxId,
        recentTxIds: appendRecentTxId(data.recentTxIds, safeTxId),
        updatedAt: serverTimestamp(),
      });

      trx.set(txRef, {
        id: safeTxId,
        userId: safeUid,
        type: params.type,
        title: clampStr(params.title || 'গেম লেনদেন', 160),
        amount: effectiveAmount,
        status: 'COMPLETED',
        date: clampStr(params.date || 'আজ', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { synced: true as const, balance: nextBalance, totalEarnings: nextEarnings };
    });
  } catch (error) {
    console.warn('Atomic game sync error:', error);
    return { synced: false, reason: 'ERROR' };
  }
}

export async function submitDepositInFirestore(
  playerUid: string,
  tx: Transaction,
  playerUsername?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const safeUid = sanitizeId(playerUid, 128);
  const safeTxId = sanitizeId(tx.id, 64);
  const cleanTrxId = clampStr(tx.trxId || '', 64);
  const cleanAmount = Math.round(Math.max(0, Number(tx.amount) || 0) * 100) / 100;

  if (cleanAmount < 1) {
    return { ok: false, error: 'সঠিক পরিমাণ লিখুন।' };
  }

  try {
    const userSnap = await getDoc(doc(db, 'users', safeUid));
    if (!userSnap.exists()) {
      return { ok: false, error: 'ক্লাউডে ইউজার অ্যাকাউন্ট পাওয়া যায়নি।' };
    }
    if (userSnap.data().suspended === true) {
      return {
        ok: false,
        error: 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে।',
      };
    }

    const resolvedName =
      clampStr(playerUsername || String(userSnap.data().username || '') || safeUid, 64) ||
      'Player';

    const payload: Record<string, unknown> = {
      id: safeTxId,
      userId: safeUid,
      type: 'DEPOSIT',
      title: clampStr(tx.title || 'ডিপোজিট রিকোয়েস্ট', 160),
      amount: cleanAmount,
      status: 'PENDING',
      date: clampStr(tx.date || 'আজ', 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanTrxId) payload.trxId = cleanTrxId;
    if (tx.method) payload.method = tx.method;
    if (tx.senderPhone) payload.senderPhone = clampStr(tx.senderPhone, 32);

    const queuePayload: Record<string, unknown> = {
      id: safeTxId,
      userId: safeUid,
      username: resolvedName,
      type: 'DEPOSIT',
      amount: cleanAmount,
      status: 'PENDING',
      date: clampStr(tx.date || 'আজ', 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (tx.method) queuePayload.method = tx.method;
    if (tx.senderPhone) queuePayload.senderPhone = clampStr(tx.senderPhone, 32);
    if (cleanTrxId) queuePayload.trxId = cleanTrxId;

    const batch = writeBatch(db);
    batch.set(doc(db, 'transactions', safeTxId), payload);
    batch.set(doc(db, 'moderatorQueue', safeTxId), queuePayload);
    await batch.commit();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'ডিপোজিট সাবমিট করতে সমস্যা হয়েছে।',
    };
  }
}

export async function submitWithdrawalInFirestore(
  playerUid: string,
  tx: Transaction,
  playerUsername?: string
): Promise<
  | { ok: true; balance: number }
  | {
      ok: false;
      reason: 'NOT_FOUND' | 'INSUFFICIENT' | 'INVALID_AMOUNT' | 'DUPLICATE_AMOUNT' | 'ERROR';
      balance?: number;
      error?: string;
    }
> {
  const safeUid = sanitizeId(playerUid, 128);
  const safeTxId = sanitizeId(tx.id, 64);
  const userRef = doc(db, 'users', safeUid);
  const txRef = doc(db, 'transactions', safeTxId);
  const cleanAmount = Math.round(Math.max(0, Number(tx.amount) || 0) * 100) / 100;

  if (cleanAmount < 1) {
    return { ok: false, reason: 'INVALID_AMOUNT', error: 'সঠিক পরিমাণ লিখুন।' };
  }

  try {
    return await runTransaction(db, async (trx) => {
      const userSnap = await trx.get(userRef);
      if (!userSnap.exists()) {
        return {
          ok: false as const,
          reason: 'NOT_FOUND' as const,
          error: 'ক্লাউডে ইউজার অ্যাকাউন্ট পাওয়া যায়নি।',
        };
      }

      if (userSnap.data().suspended === true) {
        return {
          ok: false as const,
          reason: 'ERROR' as const,
          error: 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে সাসপেন্ড করা হয়েছে।',
        };
      }

      const prevRecentIds: string[] = Array.isArray(userSnap.data().recentTxIds)
        ? (userSnap.data().recentTxIds as unknown[])
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 12)
        : [];
      for (const prevId of prevRecentIds) {
        if (!prevId.startsWith('wd_') || prevId.startsWith('wd_adm_')) continue;
        const prevTxSnap = await trx.get(doc(db, 'transactions', sanitizeId(prevId, 64)));
        if (prevTxSnap.exists()) {
          const prevData = prevTxSnap.data();
          if (String(prevData.type || '') === 'WITHDRAW') {
            const prevAmount = Math.round(Number(prevData.amount || 0) * 100);
            if (prevAmount === Math.round(cleanAmount * 100)) {
              return {
                ok: false as const,
                reason: 'DUPLICATE_AMOUNT' as const,
                error: `পরপর দুইবার একই পরিমাণ (৳${Math.round(cleanAmount)}) উইথড্র রিকোয়েস্ট পাঠানো যাবে না! অনুগ্রহ করে ভিন্ন পরিমাণ দিয়ে চেষ্টা করুন।`,
              };
            }
            break;
          }
        }
      }

      const prevBalance = Number(userSnap.data().balance || 0);
      if (prevBalance < cleanAmount) {
        return {
          ok: false as const,
          reason: 'INSUFFICIENT' as const,
          balance: prevBalance,
          error: `আপনার লাইভ ব্যালেন্স ৳${prevBalance.toFixed(0)} — এর বেশি উত্তোলন করা যাবে না।`,
        };
      }

      const nextBalance = Math.max(0, Math.round((prevBalance - cleanAmount) * 100) / 100);
      trx.update(userRef, {
        balance: nextBalance,
        lastTxId: safeTxId,
        recentTxIds: appendRecentTxId(userSnap.data().recentTxIds, safeTxId),
        updatedAt: serverTimestamp(),
      });

      const txPayload: Record<string, unknown> = {
        id: safeTxId,
        userId: safeUid,
        type: 'WITHDRAW',
        title: clampStr(tx.title || 'উইথড্র আবেদন', 160),
        amount: cleanAmount,
        status: 'PENDING',
        date: clampStr(tx.date || 'আজ', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (tx.method) txPayload.method = tx.method;
      if (tx.receiverPhone) txPayload.receiverPhone = clampStr(tx.receiverPhone, 32);

      const resolvedName =
        clampStr(playerUsername || String(userSnap.data().username || '') || safeUid, 64) ||
        'Player';
      const queuePayload: Record<string, unknown> = {
        id: safeTxId,
        userId: safeUid,
        username: resolvedName,
        type: 'WITHDRAW',
        amount: cleanAmount,
        status: 'PENDING',
        date: clampStr(tx.date || 'আজ', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (tx.method) queuePayload.method = tx.method;
      if (tx.receiverPhone) queuePayload.receiverPhone = clampStr(tx.receiverPhone, 32);

      trx.set(txRef, txPayload);
      trx.set(doc(db, 'moderatorQueue', safeTxId), queuePayload);
      return { ok: true as const, balance: nextBalance };
    });
  } catch (error) {
    return {
      ok: false,
      reason: 'ERROR',
      error: error instanceof Error ? error.message : 'উইথড্র সাবমিট ব্যর্থ হয়েছে।',
    };
  }
}

export function subscribePlayerCloudState(
  playerUid: string,
  pendingTxIds: string[],
  onUserSnapshot: (data: {
    exists: boolean;
    balance: number;
    totalEarnings: number;
    customWinRate?: number | null;
    suspended?: boolean;
  }) => void,
  onTxUpdate: (tx: Transaction) => void,
  onError?: (err: Error) => void
): () => void {
  const safeUid = sanitizeId(playerUid, 128);
  const userPath = `users/${safeUid}`;
  const fetchedIds = new Set<string>();
  let lastSeenLastTxId = '';

  const pullTxById = async (rawId: string) => {
    const cleanTxId = sanitizeId(rawId, 64);
    try {
      const d = await getDoc(doc(db, 'transactions', cleanTxId));
      if (!d.exists()) return;
      onTxUpdate(docToTransaction(d.id, d.data(), safeUid));
    } catch {
      // ignore missing/transient tx doc read errors
    }
  };

  const unsubUser = onSnapshot(
    doc(db, 'users', safeUid),
    (snap) => {
      if (!snap.exists()) {
        onUserSnapshot({ exists: false, balance: 0, totalEarnings: 0 });
        return;
      }
      const data = snap.data();
      onUserSnapshot({
        exists: true,
        balance: Number(data.balance || 0),
        totalEarnings: Number(data.totalEarnings || 0),
        customWinRate:
          typeof data.customWinRate === 'number' && Number.isFinite(data.customWinRate)
            ? Math.min(100, Math.max(0, Math.round(data.customWinRate)))
            : null,
        suspended: data.suspended === true,
      });

      const candidateIds: string[] = [];
      if (Array.isArray(data.recentTxIds)) {
        for (const item of data.recentTxIds) {
          if (typeof item === 'string' && item.trim()) {
            candidateIds.push(sanitizeId(item, 64));
          }
        }
      }
      const latestId = typeof data.lastTxId === 'string' && data.lastTxId.trim()
        ? sanitizeId(data.lastTxId, 64)
        : '';
      if (latestId && latestId !== lastSeenLastTxId) {
        lastSeenLastTxId = latestId;
        void pullTxById(latestId);
        fetchedIds.add(latestId);
      }

      for (const cid of candidateIds.slice(0, 30)) {
        if (!fetchedIds.has(cid)) {
          fetchedIds.add(cid);
          void pullTxById(cid);
        }
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userPath);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );

  const txUnsubs: Unsubscribe[] = pendingTxIds.slice(0, 15).map((rawId) => {
    const safeTxId = sanitizeId(rawId, 64);
    return onSnapshot(
      doc(db, 'transactions', safeTxId),
      (d) => {
        if (!d.exists()) return;
        onTxUpdate(docToTransaction(d.id, d.data(), safeUid));
      },
      () => {
        // Ignore single-tx listener permission edge cases if doc not yet written
      }
    );
  });

  return () => {
    unsubUser();
    txUnsubs.forEach((fn) => fn());
  };
}

export function subscribeAdminCloudData(
  onUsers: (users: CloudUserRecord[]) => void,
  onTransactions: (txs: Transaction[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }

  let unsubUsers: Unsubscribe = () => {};
  let unsubTxs: Unsubscribe = () => {};

  const usersPath = 'users';
  const txPath = 'transactions';

  unsubUsers = onSnapshot(
    query(collection(db, usersPath), orderBy('updatedAt', 'desc')),
    async (snapshot) => {
      try {
        const records = await Promise.all(
          snapshot.docs.map(async (docSnap) => {
            const data = docSnap.data();
            let phone = '';
            let email: string | undefined;
            let password: string | undefined;
            try {
              const privSnap = await getDoc(doc(db, 'users', docSnap.id, 'private', 'info'));
              if (privSnap.exists()) {
                const priv = privSnap.data();
                phone = String(priv.phone || '');
                email = priv.email ? String(priv.email) : undefined;
                password = priv.password ? String(priv.password) : undefined;
              }
            } catch (privErr) {
              console.warn(`Private profile read skipped for ${docSnap.id}:`, privErr);
            }
            return {
              uid: String(data.uid || docSnap.id),
              username: String(data.username || ''),
              country: String(data.country || ''),
              phone,
              email,
              password,
              balance: Number(data.balance || 0),
              totalEarnings: Number(data.totalEarnings || 0),
              totalBetsCount: Number(data.totalBetsCount || 0),
              winsCount: Number(data.winsCount || 0),
              lossCount: Number(data.lossCount || 0),
              vipLevel: Number(data.vipLevel || 1),
              referralCode: data.referralCode ? String(data.referralCode) : undefined,
              customWinRate:
                typeof data.customWinRate === 'number' && Number.isFinite(data.customWinRate)
                  ? Math.min(100, Math.max(0, Math.round(data.customWinRate)))
                  : null,
              suspended: data.suspended === true,
              joinedAt: String(data.joinedAt || ''),
            } as CloudUserRecord;
          })
        );
        onUsers(records);
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, usersPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  unsubTxs = onSnapshot(
    query(collection(db, txPath), orderBy('createdAt', 'desc'), limit(500)),
    (snapshot) => {
      const list: Transaction[] = snapshot.docs.map((d) => docToTransaction(d.id, d.data()));
      onTransactions(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, txPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubUsers();
    unsubTxs();
  };
}

export async function adminEnsureUserLoginLookup(user: {
  uid: string;
  username: string;
  phone: string;
  password: string;
}): Promise<boolean> {
  if (!auth.currentUser) return false;
  const safeUid = sanitizeId(user.uid, 128);
  const username = clampStr(user.username || 'Player', 64);
  const phone = clampStr(user.phone || '', 32);
  const password = user.password.slice(0, 128);
  if (!username || !password) return false;

  const unameKey = await getUsernameLookupKey(username);
  const phoneKey = phone ? await getPhoneLookupKey(phone) : null;
  const passHash = await sha256Hex(password);
  let changed = false;

  const unameRef = doc(db, 'usernames', unameKey);
  const unameSnap = await getDoc(unameRef);
  if (!unameSnap.exists()) {
    await setDoc(unameRef, {
      key: unameKey,
      uid: safeUid,
      username,
      passHash,
      createdAt: serverTimestamp(),
    });
    changed = true;
  } else {
    const existingLookup = unameSnap.data();
    if (
      String(existingLookup.uid || '') === safeUid &&
      (String(existingLookup.passHash || '') !== passHash ||
        String(existingLookup.username || '') !== username)
    ) {
      await updateDoc(unameRef, {
        username,
        passHash,
      });
      changed = true;
    }
  }

  if (phoneKey) {
    const phoneRef = doc(db, 'phoneLookups', phoneKey);
    const phoneSnap = await getDoc(phoneRef);
    if (!phoneSnap.exists()) {
      await setDoc(phoneRef, {
        key: phoneKey,
        uid: safeUid,
        username,
        passHash,
        createdAt: serverTimestamp(),
      });
      changed = true;
    } else {
      const existingLookup = phoneSnap.data();
      if (
        String(existingLookup.uid || '') === safeUid &&
        (String(existingLookup.passHash || '') !== passHash ||
          String(existingLookup.username || '') !== username)
      ) {
        await updateDoc(phoneRef, {
          username,
          passHash,
        });
        changed = true;
      }
    }
  }

  return changed;
}

export async function adminSetPlayerPasswordInFirestore(
  user: CloudUserRecord,
  newPassword: string
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('প্রথমে অ্যাডমিন গুগল অ্যাকাউন্টে লগইন করুন।');
  }
  const cleanPass = newPassword.slice(0, 128);
  if (cleanPass.length < 4) {
    throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
  }
  const safeUid = sanitizeId(user.uid, 128);
  const userRef = doc(db, 'users', safeUid);
  const privateRef = doc(db, 'users', safeUid, 'private', 'info');
  const username = clampStr(user.username || 'Player', 64);
  const country = clampStr(user.country || '🇧🇩 বাংলাদেশ', 80);
  const phone = clampStr(user.phone || '+8800000', 32);
  const safePhone = phone.length >= 4 ? phone : '+8800000';
  const joinedAt = clampStr(user.joinedAt || 'আজ', 64);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await syncPlayerToFirestore(
        safeUid,
        {
          id: safeUid,
          name: username,
          country,
          phone: safePhone,
          balance: Math.max(0, Number(user.balance) || 0),
          totalEarnings: Math.max(0, Number(user.totalEarnings) || 0),
          totalBetsCount: Math.max(0, Number(user.totalBetsCount) || 0),
          winsCount: Math.max(0, Number(user.winsCount) || 0),
          lossCount: Math.max(0, Number(user.lossCount) || 0),
          vipLevel: Math.min(100, Math.max(1, Number(user.vipLevel) || 1)),
          referralCode: user.referralCode,
          avatarSeed: username.slice(0, 3).toLowerCase(),
          joinedAt,
          freeSpinAvailable: true,
        },
        user.email,
        cleanPass
      );
      return;
    }

    const privSnap = await getDoc(privateRef);
    if (privSnap.exists()) {
      await updateDoc(privateRef, {
        password: cleanPass,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(privateRef, {
        uid: safeUid,
        phone: safePhone,
        password: cleanPass,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await adminEnsureUserLoginLookup({
      uid: safeUid,
      username,
      phone: safePhone,
      password: cleanPass,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}/private/info`);
  }
}

export async function adminSyncAndRepairAllUsers(
  users: CloudUserRecord[]
): Promise<{ repaired: number; skippedNoPassword: number }> {
  if (!auth.currentUser || users.length === 0) {
    return { repaired: 0, skippedNoPassword: 0 };
  }
  let repaired = 0;
  let skippedNoPassword = 0;

  for (const u of users) {
    const safeUid = sanitizeId(u.uid, 128);
    if (!u.password || u.password.trim().length === 0) {
      skippedNoPassword += 1;
      continue;
    }
    try {
      const userSnap = await getDoc(doc(db, 'users', safeUid));
      if (!userSnap.exists()) {
        await syncPlayerToFirestore(
          safeUid,
          {
            id: safeUid,
            name: u.username,
            country: u.country || '🇧🇩 বাংলাদেশ',
            phone: u.phone || '+8800000',
            balance: Math.max(0, Number(u.balance) || 0),
            totalEarnings: Math.max(0, Number(u.totalEarnings) || 0),
            totalBetsCount: Math.max(0, Number(u.totalBetsCount) || 0),
            winsCount: Math.max(0, Number(u.winsCount) || 0),
            lossCount: Math.max(0, Number(u.lossCount) || 0),
            vipLevel: Math.min(100, Math.max(1, Number(u.vipLevel) || 1)),
            referralCode: u.referralCode,
            avatarSeed: (u.username || 'usr').slice(0, 3).toLowerCase(),
            joinedAt: u.joinedAt || 'আজ',
            freeSpinAvailable: true,
          },
          u.email,
          u.password
        );
        repaired += 1;
      } else {
        const changed = await adminEnsureUserLoginLookup({
          uid: safeUid,
          username: u.username,
          phone: u.phone,
          password: u.password,
        });
        if (changed) {
          repaired += 1;
        }
      }
    } catch {
      // skip individual user error so other accounts still get repaired
    }
  }

  return { repaired, skippedNoPassword };
}

export async function adminSyncLocalAccountsToFirestore(
  records: StoredAccountRecord[]
): Promise<number> {
  if (!auth.currentUser || records.length === 0) return 0;
  let synced = 0;
  for (const rec of records) {
    const uid = sanitizeId(rec.profile.id, 128);
    const created = await syncPlayerToFirestore(uid, rec.profile, undefined, rec.password, {
      onlyIfMissing: true,
    });
    if (created) synced += 1;
  }
  return synced;
}

export async function adminUpdateFirestoreUserBalance(
  userId: string,
  newBalance: number
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      balance: Math.max(0, newBalance),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetFirestoreUserSuspended(
  userId: string,
  suspended: boolean
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      suspended,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteFirestoreUser(
  userId: string,
  username?: string,
  phone?: string
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  try {
    let resolvedUsername = username ? normalizeRegistrationUsername(username) : '';
    let resolvedPhone = phone ? phone.trim() : '';

    if (!resolvedUsername) {
      try {
        const userSnap = await getDoc(doc(db, 'users', safeUid));
        if (userSnap.exists()) {
          resolvedUsername = normalizeRegistrationUsername(String(userSnap.data().username || ''));
        }
      } catch {
        // continue deletion even if pre-read fails
      }
    }

    if (!resolvedPhone) {
      try {
        const privSnap = await getDoc(doc(db, 'users', safeUid, 'private', 'info'));
        if (privSnap.exists()) {
          resolvedPhone = String(privSnap.data().phone || '').trim();
        }
      } catch {
        // continue deletion even if pre-read fails
      }
    }

    if (resolvedUsername) {
      try {
        const unameKey = await getUsernameLookupKey(resolvedUsername);
        const unameRef = doc(db, 'usernames', unameKey);
        const unameSnap = await getDoc(unameRef);
        if (unameSnap.exists() && String(unameSnap.data().uid || '') === safeUid) {
          await deleteDoc(unameRef);
        }
      } catch {
        // ignore if lookup doc missing or already deleted
      }
    }

    if (resolvedPhone) {
      try {
        const phoneKey = await getPhoneLookupKey(resolvedPhone);
        if (phoneKey) {
          const phoneRef = doc(db, 'phoneLookups', phoneKey);
          const phoneSnap = await getDoc(phoneRef);
          if (phoneSnap.exists() && String(phoneSnap.data().uid || '') === safeUid) {
            await deleteDoc(phoneRef);
          }
        }
      } catch {
        // ignore if lookup doc missing or already deleted
      }
    }

    try {
      await deleteDoc(doc(db, 'users', safeUid, 'private', 'info'));
    } catch {
      // ignore if private info doc doesn't exist
    }
    await deleteDoc(doc(db, 'users', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateFirestoreTxStatus(
  txId: string,
  status: 'COMPLETED' | 'REJECTED',
  approvedAmount?: number,
  newTitle?: string,
  userId?: string
): Promise<void> {
  const safeId = sanitizeId(txId, 64);
  const path = `transactions/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (approvedAmount !== undefined && !Number.isNaN(approvedAmount) && approvedAmount >= 0) {
      payload.amount = Math.round(approvedAmount * 100) / 100;
    }
    if (newTitle && newTitle.trim()) {
      payload.title = clampStr(newTitle, 160);
    }
    if (userId) {
      const safeUid = sanitizeId(userId, 128);
      const userRef = doc(db, 'users', safeUid);
      const txRef = doc(db, 'transactions', safeId);
      await runTransaction(db, async (trx) => {
        const userSnap = await trx.get(userRef);
        trx.update(txRef, payload);
        if (userSnap.exists()) {
          trx.update(userRef, {
            lastTxId: safeId,
            recentTxIds: appendRecentTxId(userSnap.data().recentTxIds, safeId),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } else {
      await updateDoc(doc(db, 'transactions', safeId), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminApproveDepositInFirestore(
  txId: string,
  userId: string,
  approvedAmount: number,
  newTitle: string
): Promise<
  | { status: 'APPROVED'; newBalance: number | null }
  | { status: 'ALREADY_PROCESSED' }
  | { status: 'NOT_FOUND' }
> {
  const safeTxId = sanitizeId(txId, 64);
  const safeUid = sanitizeId(userId, 128);
  const txRef = doc(db, 'transactions', safeTxId);
  const userRef = doc(db, 'users', safeUid);
  const cleanAmount = Math.round(Math.max(0, Number(approvedAmount) || 0) * 100) / 100;

  try {
    return await runTransaction(db, async (trx) => {
      const txSnap = await trx.get(txRef);
      if (!txSnap.exists()) {
        return { status: 'NOT_FOUND' as const };
      }
      if (txSnap.data().status !== 'PENDING') {
        return { status: 'ALREADY_PROCESSED' as const };
      }

      const userSnap = await trx.get(userRef);
      let newBalance: number | null = null;
      if (userSnap.exists()) {
        const curBal = Number(userSnap.data().balance || 0);
        newBalance = Math.round((curBal + cleanAmount) * 100) / 100;
        trx.update(userRef, {
          balance: newBalance,
          lastTxId: safeTxId,
          recentTxIds: appendRecentTxId(userSnap.data().recentTxIds, safeTxId),
          updatedAt: serverTimestamp(),
        });
      }

      trx.update(txRef, {
        status: 'COMPLETED',
        amount: cleanAmount,
        title: clampStr(newTitle, 160),
        updatedAt: serverTimestamp(),
      });

      return { status: 'APPROVED' as const, newBalance };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${safeTxId}`);
  }
}

export async function adminForceUpdateTxStatusInFirestore(
  txId: string,
  status: 'PENDING' | 'COMPLETED' | 'REJECTED',
  newTitle?: string
): Promise<'UPDATED' | 'NOT_FOUND'> {
  const safeId = sanitizeId(txId, 64);
  const txRef = doc(db, 'transactions', safeId);
  try {
    const snap = await getDoc(txRef);
    if (!snap.exists()) {
      return 'NOT_FOUND';
    }
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (newTitle && newTitle.trim()) {
      payload.title = clampStr(newTitle, 160);
    }
    await updateDoc(txRef, payload);
    return 'UPDATED';
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${safeId}`);
    return 'NOT_FOUND';
  }
}

export async function adminDeleteTransactionInFirestore(txId: string): Promise<void> {
  const safeId = sanitizeId(txId, 64);
  const path = `transactions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminRejectWithdrawInFirestore(
  txId: string,
  userId: string,
  newTitle: string
): Promise<
  | { status: 'REJECTED'; refundAmount: number; newBalance: number | null }
  | { status: 'ALREADY_PROCESSED' }
> {
  const safeTxId = sanitizeId(txId, 64);
  const safeUid = sanitizeId(userId, 128);
  const txRef = doc(db, 'transactions', safeTxId);
  const userRef = doc(db, 'users', safeUid);

  try {
    return await runTransaction(db, async (trx) => {
      const txSnap = await trx.get(txRef);
      if (!txSnap.exists() || txSnap.data().status !== 'PENDING') {
        return { status: 'ALREADY_PROCESSED' as const };
      }

      const refundAmount = Math.round(Math.max(0, Number(txSnap.data().amount || 0)) * 100) / 100;
      const userSnap = await trx.get(userRef);
      let newBalance: number | null = null;
      if (userSnap.exists()) {
        const curBal = Number(userSnap.data().balance || 0);
        newBalance = Math.round((curBal + refundAmount) * 100) / 100;
        trx.update(userRef, {
          balance: newBalance,
          lastTxId: safeTxId,
          recentTxIds: appendRecentTxId(userSnap.data().recentTxIds, safeTxId),
          updatedAt: serverTimestamp(),
        });
      }

      trx.update(txRef, {
        status: 'REJECTED',
        title: clampStr(newTitle, 160),
        updatedAt: serverTimestamp(),
      });

      return { status: 'REJECTED' as const, refundAmount, newBalance };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${safeTxId}`);
  }
}

export async function adminDirectTransactionInFirestore(params: {
  userId: string;
  txType: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  method?: PaymentMethod;
  accountNumber?: string;
  note?: string;
}): Promise<{ newBalance: number; tx: Transaction }> {
  const safeUid = sanitizeId(params.userId, 128);
  const cleanAmount = Math.round(Number(params.amount || 0) * 100) / 100;
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('দয়া করে ০-এর বেশি সঠিক টাকার পরিমাণ লিখুন।');
  }

  const userRef = doc(db, 'users', safeUid);
  const prefix = params.txType === 'DEPOSIT' ? 'dep_adm_' : 'wd_adm_';
  const safeTxId = sanitizeId(
    prefix + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    64
  );
  const txRef = doc(db, 'transactions', safeTxId);

  const cleanNote = clampStr(params.note || '', 120);
  const cleanAccount = clampStr(params.accountNumber || '', 32);
  const baseLabel =
    params.txType === 'DEPOSIT'
      ? 'ডিপোজিট'
      : 'উইথড্র';
  const title = clampStr(
    cleanNote ? `${baseLabel} · ${cleanNote}` : baseLabel,
    160
  );
  const nowStr = new Date().toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateLabel = clampStr(`আজ, ${nowStr}`, 64);

  try {
    return await runTransaction(db, async (trx) => {
      const userSnap = await trx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('ক্লাউডে ইউজার অ্যাকাউন্ট পাওয়া যায়নি।');
      }

      const prevBalance = Number(userSnap.data().balance || 0);
      if (params.txType === 'WITHDRAW' && prevBalance < cleanAmount) {
        throw new Error(
          `ইউজারের বর্তমান ব্যালেন্স ৳${prevBalance.toFixed(0)} — এর বেশি উইথড্র করা যাবে না।`
        );
      }

      const nextBalance =
        params.txType === 'DEPOSIT'
          ? Math.round((prevBalance + cleanAmount) * 100) / 100
          : Math.max(0, Math.round((prevBalance - cleanAmount) * 100) / 100);

      trx.update(userRef, {
        balance: nextBalance,
        lastTxId: safeTxId,
        recentTxIds: appendRecentTxId(userSnap.data().recentTxIds, safeTxId),
        updatedAt: serverTimestamp(),
      });

      const txPayload: Record<string, unknown> = {
        id: safeTxId,
        userId: safeUid,
        type: params.txType,
        title,
        amount: cleanAmount,
        status: 'COMPLETED',
        date: dateLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.method) {
        txPayload.method = params.method;
      }
      if (cleanAccount) {
        if (params.txType === 'DEPOSIT') {
          txPayload.senderPhone = cleanAccount;
        } else {
          txPayload.receiverPhone = cleanAccount;
        }
      }
      if (cleanNote) {
        txPayload.note = cleanNote;
      }

      trx.set(txRef, txPayload);

      const createdTx: Transaction = {
        id: safeTxId,
        userId: safeUid,
        type: params.txType,
        title,
        amount: cleanAmount,
        method: params.method,
        senderPhone: params.txType === 'DEPOSIT' && cleanAccount ? cleanAccount : undefined,
        receiverPhone: params.txType === 'WITHDRAW' && cleanAccount ? cleanAccount : undefined,
        status: 'COMPLETED',
        date: dateLabel,
        note: cleanNote || undefined,
      };

      return { newBalance: nextBalance, tx: createdTx };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ব্যালেন্স')) {
      throw error;
    }
    if (error instanceof Error && error.message.includes('অ্যাকাউন্ট পাওয়া যায়নি')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `transactions/${safeTxId}`);
    throw error;
  }
}

export async function submitSupportTicketToFirestore(
  ticket: Omit<SupportTicket, 'status'>
): Promise<void> {
  const safeId = sanitizeId(ticket.id, 64);
  const safeUid = sanitizeId(ticket.userId || 'guest', 128);
  const path = `supportTickets/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      userId: safeUid,
      username: clampStr(ticket.username || 'Guest', 64),
      message: clampStr(ticket.message, 1000),
      status: 'OPEN',
      date: clampStr(ticket.date || 'আজ', 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (ticket.phone && ticket.phone.trim()) {
      payload.phone = clampStr(ticket.phone, 32);
    }
    await setDoc(doc(db, 'supportTickets', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminSyncLocalTicketsToFirestore(
  tickets: SupportTicket[]
): Promise<number> {
  if (!auth.currentUser || tickets.length === 0) return 0;
  let synced = 0;
  for (const ticket of tickets.slice(0, 100)) {
    const safeId = sanitizeId(ticket.id, 64);
    try {
      const ref = doc(db, 'supportTickets', safeId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await submitSupportTicketToFirestore({
          id: safeId,
          userId: ticket.userId || 'guest',
          username: ticket.username || 'Guest',
          phone: ticket.phone,
          message: ticket.message,
          date: ticket.date || 'আজ',
        });
        synced += 1;
      }
    } catch {
      // skip invalid or inaccessible legacy ticket without halting batch
    }
  }
  return synced;
}

export function subscribeAdminSupportTickets(
  onTickets: (tickets: SupportTicket[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  const path = 'supportTickets';
  const unsub = onSnapshot(
    query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)),
    (snapshot) => {
      const items: SupportTicket[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          userId: String(data.userId || 'guest'),
          username: String(data.username || 'Guest'),
          phone: data.phone ? String(data.phone) : undefined,
          message: String(data.message || ''),
          status: data.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN',
          date: String(data.date || ''),
        };
      });
      onTickets(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
  return unsub;
}

export async function adminUpdateSupportTicketStatus(
  ticketId: string,
  status: 'OPEN' | 'RESOLVED'
): Promise<void> {
  const safeId = sanitizeId(ticketId, 64);
  const path = `supportTickets/${safeId}`;
  try {
    await updateDoc(doc(db, 'supportTickets', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteSupportTicket(ticketId: string): Promise<void> {
  const safeId = sanitizeId(ticketId, 64);
  const path = `supportTickets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'supportTickets', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateFirestoreUserVipLevel(
  userId: string,
  vipLevel: number
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  const clamped = Math.min(100, Math.max(1, Math.round(vipLevel) || 1));
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      vipLevel: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateFirestoreUserReferralCode(
  userId: string,
  referralCode: string
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  const cleanCode = (referralCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      referralCode: cleanCode ? cleanCode : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateFirestoreUserWinRate(
  userId: string,
  customWinRate: number | null
): Promise<void> {
  const safeUid = sanitizeId(userId, 128);
  const path = `users/${safeUid}`;
  try {
    if (customWinRate === null || !Number.isFinite(customWinRate)) {
      await updateDoc(doc(db, 'users', safeUid), {
        customWinRate: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const clamped = Math.min(100, Math.max(0, Math.round(customWinRate)));
      await updateDoc(doc(db, 'users', safeUid), {
        customWinRate: clamped,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAdminReferralCodes(
  onCodes: (codes: ReferralCodeItem[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  const path = 'referralCodes';
  return onSnapshot(
    query(collection(db, path), orderBy('createdAt', 'desc')),
    (snapshot) => {
      const list: ReferralCodeItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          code: String(data.code || d.id),
          agentName: String(data.agentName || ''),
          bonusAmount: Math.max(0, Math.min(5000, Number(data.bonusAmount || 0))),
          active: data.active !== false,
          createdAtLabel: String(data.createdAtLabel || ''),
        };
      });
      onCodes(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function adminSaveReferralCodeInFirestore(
  item: ReferralCodeItem,
  isNew: boolean
): Promise<void> {
  const cleanCode = item.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (!cleanCode) {
    throw new Error('বৈধ রেফারেল কোড লিখুন (শুধু ইংরেজি অক্ষর ও সংখ্যা)।');
  }
  const bonus = Math.max(0, Math.min(5000, Math.round(Number(item.bonusAmount) || 0)));
  const path = `referralCodes/${cleanCode}`;
  try {
    if (isNew) {
      const refDoc = doc(db, 'referralCodes', cleanCode);
      const existing = await getDoc(refDoc);
      if (existing.exists()) {
        throw new Error(`রেফারেল কোড "${cleanCode}" ইতিমধ্যে বিদ্যমান আছে।`);
      }
      await setDoc(refDoc, {
        code: cleanCode,
        agentName: clampStr(item.agentName || '', 64),
        bonusAmount: bonus,
        active: Boolean(item.active),
        createdAtLabel: clampStr(item.createdAtLabel || 'আজ', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'referralCodes', cleanCode), {
        agentName: clampStr(item.agentName || '', 64),
        bonusAmount: bonus,
        active: Boolean(item.active),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ইতিমধ্যে বিদ্যমান')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteReferralCodeInFirestore(code: string): Promise<void> {
  const cleanCode = sanitizeId(code.trim().toUpperCase(), 32);
  const path = `referralCodes/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'referralCodes', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitAffiliateRequestToFirestore(
  req: Omit<AffiliateRequestItem, 'status' | 'assignedCode' | 'bonusAmount'>
): Promise<AffiliateRequestItem> {
  const safeId = sanitizeId(req.id, 64);
  const cleanName = clampStr(req.applicantName, 80);
  const cleanPhone = clampStr(req.phone, 32);
  const cleanDesiredCode = req.desiredCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const cleanContact = clampStr(req.contactChannel || '', 120);
  const cleanPromo = clampStr(req.promotionInfo || '', 500);
  const cleanDate = clampStr(req.date || new Date().toLocaleDateString('bn-BD'), 64) || 'আজ';

  if (cleanName.length < 2) {
    throw new Error('আপনার পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
  }
  if (cleanPhone.length < 6) {
    throw new Error('দয়া করে সঠিক মোবাইল নম্বর লিখুন।');
  }
  if (cleanDesiredCode.length < 2) {
    throw new Error('পছন্দের রেফারেল কোড কমপক্ষে ২ অক্ষরের (ইংরেজি/সংখ্যা) হতে হবে।');
  }

  const payload: Record<string, unknown> = {
    id: safeId,
    applicantName: cleanName,
    phone: cleanPhone,
    desiredCode: cleanDesiredCode,
    promotionInfo: cleanPromo,
    status: 'PENDING',
    date: cleanDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanContact) {
    payload.contactChannel = cleanContact;
  }

  const path = `affiliateRequests/${safeId}`;
  try {
    await setDoc(doc(db, 'affiliateRequests', safeId), payload);
    return {
      id: safeId,
      applicantName: cleanName,
      phone: cleanPhone,
      desiredCode: cleanDesiredCode,
      contactChannel: cleanContact || undefined,
      promotionInfo: cleanPromo,
      status: 'PENDING',
      date: cleanDate,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export function subscribeAdminAffiliateRequests(
  onRequests: (requests: AffiliateRequestItem[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  const path = 'affiliateRequests';
  return onSnapshot(
    query(collection(db, path), orderBy('createdAt', 'desc'), limit(200)),
    (snapshot) => {
      const list: AffiliateRequestItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          applicantName: String(data.applicantName || ''),
          phone: String(data.phone || ''),
          desiredCode: String(data.desiredCode || ''),
          contactChannel:
            typeof data.contactChannel === 'string' && data.contactChannel
              ? data.contactChannel
              : undefined,
          promotionInfo: String(data.promotionInfo || ''),
          status: (data.status as AffiliateRequestStatus) || 'PENDING',
          assignedCode:
            typeof data.assignedCode === 'string' && data.assignedCode
              ? data.assignedCode
              : undefined,
          bonusAmount:
            typeof data.bonusAmount === 'number'
              ? Math.max(0, Math.min(5000, data.bonusAmount))
              : undefined,
          date: String(data.date || ''),
        };
      });
      onRequests(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function adminApproveAffiliateRequestInFirestore(
  requestId: string,
  agentName: string,
  rawCode: string,
  bonusAmount: number
): Promise<{ finalCode: string; bonusAmount: number }> {
  const safeId = sanitizeId(requestId, 64);
  const finalCode = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (finalCode.length < 2) {
    throw new Error('বৈধ রেফারেল কোড দিন (কমপক্ষে ২ অক্ষরের ইংরেজি/সংখ্যা)।');
  }
  const cleanBonus = Math.max(0, Math.min(5000, Math.round(Number(bonusAmount) || 0)));
  const cleanAgent = clampStr(agentName || finalCode, 64) || finalCode;
  const createdAtLabel = clampStr(new Date().toLocaleDateString('bn-BD'), 64) || 'আজ';

  const path = `affiliateRequests/${safeId}`;
  try {
    const refDocRef = doc(db, 'referralCodes', finalCode);
    const existingRefSnap = await getDoc(refDocRef);

    const batch = writeBatch(db);
    if (existingRefSnap.exists()) {
      batch.update(refDocRef, {
        agentName: cleanAgent,
        bonusAmount: cleanBonus,
        active: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(refDocRef, {
        code: finalCode,
        agentName: cleanAgent,
        bonusAmount: cleanBonus,
        active: true,
        createdAtLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'affiliateRequests', safeId), {
      status: 'APPROVED',
      assignedCode: finalCode,
      bonusAmount: cleanBonus,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { finalCode, bonusAmount: cleanBonus };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function adminRejectAffiliateRequestInFirestore(
  requestId: string
): Promise<void> {
  const safeId = sanitizeId(requestId, 64);
  const path = `affiliateRequests/${safeId}`;
  try {
    await updateDoc(doc(db, 'affiliateRequests', safeId), {
      status: 'REJECTED',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteAffiliateRequestInFirestore(
  requestId: string
): Promise<void> {
  const safeId = sanitizeId(requestId, 64);
  const path = `affiliateRequests/${safeId}`;
  try {
    await deleteDoc(doc(db, 'affiliateRequests', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadSecretsFromFirestore(): Promise<AdminSecretSettings> {
  const empty: AdminSecretSettings = {
    notifyTelegramBotToken: '',
    notifyTelegramChatId: '',
    notifyNtfyTopic: '',
    notifyNtfyServer: 'https://ntfy.sh',
    notifyNtfyAccessToken: '',
  };
  if (!auth.currentUser) {
    return empty;
  }
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'adminSecrets'));
    if (!snap.exists()) {
      return empty;
    }
    const d = snap.data();
    return {
      notifyTelegramBotToken: String(d.notifyTelegramBotToken || ''),
      notifyTelegramChatId: String(d.notifyTelegramChatId || ''),
      notifyNtfyTopic: typeof d.notifyNtfyTopic === 'string' ? d.notifyNtfyTopic : '',
      notifyNtfyServer:
        typeof d.notifyNtfyServer === 'string' && d.notifyNtfyServer.trim()
          ? d.notifyNtfyServer.trim()
          : 'https://ntfy.sh',
      notifyNtfyAccessToken:
        typeof d.notifyNtfyAccessToken === 'string' ? d.notifyNtfyAccessToken : '',
      ...(typeof d.adminUsername === 'string' && d.adminUsername.trim()
        ? { adminUsername: String(d.adminUsername) }
        : {}),
      ...(typeof d.adminPasswordSalt === 'string' && d.adminPasswordSalt.length === 32
        ? { adminPasswordSalt: String(d.adminPasswordSalt) }
        : {}),
      ...(typeof d.adminPasswordHash === 'string' && d.adminPasswordHash.length === 64
        ? { adminPasswordHash: String(d.adminPasswordHash) }
        : {}),
    };
  } catch {
    return empty;
  }
}

function sanitizeNtfyTopicForRule(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned.length >= 3 ? cleaned : '';
}

function sanitizeNtfyServerForRule(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://ntfy.sh';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return 'https://ntfy.sh';
    const normalized = (parsed.origin + parsed.pathname.replace(/\/+$/, '')).slice(0, 200);
    return /^https:\/\/[^\s]+$/.test(normalized) ? normalized : 'https://ntfy.sh';
  } catch {
    return 'https://ntfy.sh';
  }
}

export async function adminSaveSecretsToFirestore(
  secrets: AdminSecretSettings
): Promise<void> {
  const path = 'siteSettings/adminSecrets';
  try {
    const payload: Record<string, unknown> = {
      id: 'adminSecrets',
      notifyTelegramBotToken: clampStr(secrets.notifyTelegramBotToken || '', 128),
      notifyTelegramChatId: clampStr(secrets.notifyTelegramChatId || '', 64),
      notifyNtfyTopic: sanitizeNtfyTopicForRule(secrets.notifyNtfyTopic),
      notifyNtfyServer: sanitizeNtfyServerForRule(secrets.notifyNtfyServer),
      notifyNtfyAccessToken: clampStr(secrets.notifyNtfyAccessToken || '', 200),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'siteSettings', 'adminSecrets'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminLoadPanelCredentials(): Promise<{
  adminUsername: string;
  adminPasswordSalt: string;
  adminPasswordHash: string;
} | null> {
  if (!auth.currentUser) return null;
  const path = 'siteSettings/adminSecrets';
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'adminSecrets'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const adminUsername = typeof d.adminUsername === 'string' ? d.adminUsername.trim() : '';
    const adminPasswordSalt =
      typeof d.adminPasswordSalt === 'string' ? d.adminPasswordSalt.trim() : '';
    const adminPasswordHash =
      typeof d.adminPasswordHash === 'string' ? d.adminPasswordHash.trim() : '';
    if (
      adminUsername.length >= 3 &&
      adminPasswordSalt.length === 32 &&
      adminPasswordHash.length === 64
    ) {
      return { adminUsername, adminPasswordSalt, adminPasswordHash };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function adminSavePanelCredentials(creds: {
  adminUsername: string;
  adminPasswordSalt: string;
  adminPasswordHash: string;
}): Promise<void> {
  const path = 'siteSettings/adminSecrets';
  try {
    const ref = doc(db, 'siteSettings', 'adminSecrets');
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : {};
    await setDoc(ref, {
      id: 'adminSecrets',
      notifyTelegramBotToken: clampStr(String(existingData.notifyTelegramBotToken || ''), 128),
      notifyTelegramChatId: clampStr(String(existingData.notifyTelegramChatId || ''), 64),
      notifyNtfyTopic: sanitizeNtfyTopicForRule(String(existingData.notifyNtfyTopic || '')),
      notifyNtfyServer: sanitizeNtfyServerForRule(String(existingData.notifyNtfyServer || '')),
      notifyNtfyAccessToken: clampStr(String(existingData.notifyNtfyAccessToken || ''), 200),
      adminUsername: clampStr(creds.adminUsername.trim(), 40),
      adminPasswordSalt: creds.adminPasswordSalt.trim(),
      adminPasswordHash: creds.adminPasswordHash.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function cleanTutorialsList(list?: TutorialGuide[]): TutorialGuide[] {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 20)
    .filter((t) => t && t.title && t.videoUrl)
    .map((t) => ({
      id: sanitizeId(String(t.id || 'tut_' + Date.now()), 64),
      title: clampStr(String(t.title), 120),
      description: clampStr(String(t.description || ''), 300),
      videoUrl: clampStr(String(t.videoUrl), 300),
    }));
}

function cleanGameOverridesList(list?: GameOverrideItem[]): GameOverrideItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((g): g is GameOverrideItem => Boolean(g && typeof g === 'object' && g.id))
    .slice(0, 60)
    .map((g) => {
      const obj: GameOverrideItem = {
        id: sanitizeId(String(g.id), 64),
      };
    if (g.title !== undefined) obj.title = clampStr(String(g.title), 80);
    if (g.category !== undefined) obj.category = g.category;
    if (g.categoryLabel !== undefined) obj.categoryLabel = clampStr(String(g.categoryLabel), 40);
    if (g.image !== undefined) obj.image = String(g.image).trim().slice(0, 40000);
    if (g.badge !== undefined) obj.badge = clampStr(String(g.badge), 32);
    if (typeof g.multiplier === 'number' && g.multiplier > 0) obj.multiplier = g.multiplier;
    if (typeof g.minEntryFee === 'number' && g.minEntryFee >= 1) obj.minEntryFee = g.minEntryFee;
    if (g.description !== undefined) obj.description = clampStr(String(g.description), 240);
    if (g.isHidden !== undefined) obj.isHidden = Boolean(g.isHidden);
    if (g.isLiveBetting !== undefined) obj.isLiveBetting = Boolean(g.isLiveBetting);
    if (typeof g.order === 'number') obj.order = g.order;
    if (g.deleted !== undefined) obj.deleted = Boolean(g.deleted);
    if (g.isCustom !== undefined) obj.isCustom = Boolean(g.isCustom);
    return obj;
  });
}

export function subscribeSiteSettings(
  onSettings: (settings: SiteSettings) => void
): () => void {
  const docRef = doc(db, 'siteSettings', 'main');
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onSettings({
        siteName: String(d.siteName ?? DEFAULT_SITE_SETTINGS.siteName),
        siteLogoUrl: String(d.siteLogoUrl ?? DEFAULT_SITE_SETTINGS.siteLogoUrl),
        bkashNumber: String(d.bkashNumber ?? DEFAULT_SITE_SETTINGS.bkashNumber),
        nagadNumber: String(d.nagadNumber ?? DEFAULT_SITE_SETTINGS.nagadNumber),
        rocketNumber: String(d.rocketNumber ?? DEFAULT_SITE_SETTINGS.rocketNumber),
        upayNumber: String(d.upayNumber ?? DEFAULT_SITE_SETTINGS.upayNumber),
        bkashEnabled: d.bkashEnabled !== false,
        nagadEnabled: d.nagadEnabled !== false,
        rocketEnabled: d.rocketEnabled !== false,
        upayEnabled: d.upayEnabled !== false,
        bkashAccountType: (d.bkashAccountType as AccountChannelType) || 'Personal',
        nagadAccountType: (d.nagadAccountType as AccountChannelType) || 'Personal',
        rocketAccountType: (d.rocketAccountType as AccountChannelType) || 'Agent',
        upayAccountType: (d.upayAccountType as AccountChannelType) || 'Personal',
        bankAccountInfo: String(d.bankAccountInfo ?? ''),
        bankAccountType: (d.bankAccountType as AccountChannelType) || 'Personal',
        bankEnabled: Boolean(d.bankEnabled),
        defaultPaymentMethod: (d.defaultPaymentMethod as PaymentMethod) || 'বিকাশ',
        minDeposit: Math.max(1, Number(d.minDeposit ?? DEFAULT_SITE_SETTINGS.minDeposit)),
        maxDeposit: Math.max(50, Number(d.maxDeposit ?? DEFAULT_SITE_SETTINGS.maxDeposit)),
        minWithdraw: Math.max(1, Number(d.minWithdraw ?? DEFAULT_SITE_SETTINGS.minWithdraw)),
        depositsEnabled: d.depositsEnabled !== false,
        withdrawalsEnabled: d.withdrawalsEnabled !== false,
        whatsappNumber: String(d.whatsappNumber ?? DEFAULT_SITE_SETTINGS.whatsappNumber),
        telegramSupport: String(d.telegramSupport ?? DEFAULT_SITE_SETTINGS.telegramSupport),
        supportPhone: String(d.supportPhone ?? DEFAULT_SITE_SETTINGS.supportPhone),
        supportHours: String(d.supportHours ?? DEFAULT_SITE_SETTINGS.supportHours),
        mainSiteUrl: String(d.mainSiteUrl ?? ''),
        showMoreGamesButton: d.showMoreGamesButton !== false,
        newsEnabled: d.newsEnabled !== false,
        announcementText: String(d.announcementText ?? ''),
        notifyWhatsappEnabled: d.notifyWhatsappEnabled !== false,
        notifyWhatsappNumber: String(
          d.notifyWhatsappNumber ?? DEFAULT_SITE_SETTINGS.notifyWhatsappNumber
        ),
        notifyTelegramEnabled: d.notifyTelegramEnabled !== false,
        notifyTelegramTarget: String(
          d.notifyTelegramTarget ?? DEFAULT_SITE_SETTINGS.notifyTelegramTarget
        ),
        notifyNtfyEnabled: d.notifyNtfyEnabled !== false,
        notifyNtfyTopic: typeof d.notifyNtfyTopic === 'string' ? d.notifyNtfyTopic.trim() : '',
        notifyNtfyServer:
          typeof d.notifyNtfyServer === 'string' && d.notifyNtfyServer.trim()
            ? d.notifyNtfyServer.trim()
            : 'https://ntfy.sh',
        notifyOnDeposit: d.notifyOnDeposit !== false,
        notifyOnWithdraw: d.notifyOnWithdraw !== false,
        notifyOnRegister: d.notifyOnRegister !== false,
        notifyOnSupport: d.notifyOnSupport !== false,
        heroBannerUrl: String(d.heroBannerUrl ?? ''),
        regBannerUrl: String(d.regBannerUrl ?? ''),
        depositBannerUrl: String(d.depositBannerUrl ?? ''),
        depositTitle: String(d.depositTitle ?? DEFAULT_SITE_SETTINGS.depositTitle),
        depositNotice: String(d.depositNotice ?? DEFAULT_SITE_SETTINGS.depositNotice),
        withdrawBannerUrl: String(d.withdrawBannerUrl ?? ''),
        withdrawTitle: String(d.withdrawTitle ?? DEFAULT_SITE_SETTINGS.withdrawTitle),
        withdrawNotice: String(d.withdrawNotice ?? DEFAULT_SITE_SETTINGS.withdrawNotice),
        tutorials: Array.isArray(d.tutorials) ? (d.tutorials as TutorialGuide[]) : [],
        gameOverrides: Array.isArray(d.gameOverrides)
          ? (d.gameOverrides as GameOverrideItem[])
          : [],
        globalWinRateEnabled: Boolean(d.globalWinRateEnabled),
        globalWinRatePercent:
          typeof d.globalWinRatePercent === 'number' && Number.isFinite(d.globalWinRatePercent)
            ? Math.min(100, Math.max(0, Math.round(d.globalWinRatePercent)))
            : DEFAULT_SITE_SETTINGS.globalWinRatePercent,
      });
    },
    () => {
      // Fall back silently to stored/default settings if offline or not yet created
    }
  );
}

export async function hasSiteSettingsInFirestore(): Promise<boolean | null> {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'main'));
    return snap.exists();
  } catch {
    return null;
  }
}

export async function adminSaveSiteSettingsToFirestore(
  settings: SiteSettings
): Promise<void> {
  const path = 'siteSettings/main';
  const minDeposit = Math.min(1000000, Math.max(1, Math.round(Number(settings.minDeposit) || 50)));
  const maxDeposit = Math.min(
    1000000,
    Math.max(minDeposit, Math.round(Number(settings.maxDeposit) || 25000))
  );
  const minWithdraw = Math.min(1000000, Math.max(1, Math.round(Number(settings.minWithdraw) || 50)));

  try {
    await setDoc(doc(db, 'siteSettings', 'main'), {
      id: 'main',
      siteName: clampStr(settings.siteName || '11xbdts', 40),
      siteLogoUrl: (settings.siteLogoUrl || '').trim().slice(0, 16000),
      bkashNumber: clampStr(settings.bkashNumber || '', 32),
      nagadNumber: clampStr(settings.nagadNumber || '', 32),
      rocketNumber: clampStr(settings.rocketNumber || '', 32),
      upayNumber: clampStr(settings.upayNumber || '', 32),
      bkashEnabled: Boolean(settings.bkashEnabled),
      nagadEnabled: Boolean(settings.nagadEnabled),
      rocketEnabled: Boolean(settings.rocketEnabled),
      upayEnabled: Boolean(settings.upayEnabled),
      bkashAccountType: clampStr(settings.bkashAccountType || 'Personal', 24),
      nagadAccountType: clampStr(settings.nagadAccountType || 'Personal', 24),
      rocketAccountType: clampStr(settings.rocketAccountType || 'Agent', 24),
      upayAccountType: clampStr(settings.upayAccountType || 'Personal', 24),
      bankAccountInfo: clampStr(settings.bankAccountInfo || '', 64),
      bankAccountType: clampStr(settings.bankAccountType || 'Personal', 24),
      bankEnabled: Boolean(settings.bankEnabled),
      defaultPaymentMethod: clampStr(settings.defaultPaymentMethod || 'বিকাশ', 24),
      minDeposit,
      maxDeposit,
      minWithdraw,
      depositsEnabled: Boolean(settings.depositsEnabled),
      withdrawalsEnabled: Boolean(settings.withdrawalsEnabled),
      whatsappNumber: clampStr(settings.whatsappNumber || '', 64),
      telegramSupport: clampStr(settings.telegramSupport || '', 128),
      supportPhone: clampStr(settings.supportPhone || '', 32),
      supportHours: clampStr(settings.supportHours || '', 64),
      mainSiteUrl: clampStr(settings.mainSiteUrl || '', 500),
      showMoreGamesButton: Boolean(settings.showMoreGamesButton),
      newsEnabled: Boolean(settings.newsEnabled),
      announcementText: clampStr(settings.announcementText || '', 300),
      notifyWhatsappEnabled: Boolean(settings.notifyWhatsappEnabled),
      notifyWhatsappNumber: clampStr(settings.notifyWhatsappNumber || '', 32),
      notifyTelegramEnabled: Boolean(settings.notifyTelegramEnabled),
      notifyTelegramTarget: clampStr(settings.notifyTelegramTarget || '', 128),
      notifyNtfyEnabled: settings.notifyNtfyEnabled !== false,
      notifyNtfyTopic: sanitizeNtfyTopicForRule(settings.notifyNtfyTopic),
      notifyNtfyServer: sanitizeNtfyServerForRule(settings.notifyNtfyServer),
      notifyOnDeposit: Boolean(settings.notifyOnDeposit),
      notifyOnWithdraw: Boolean(settings.notifyOnWithdraw),
      notifyOnRegister: settings.notifyOnRegister !== false,
      notifyOnSupport: Boolean(settings.notifyOnSupport),
      heroBannerUrl: (settings.heroBannerUrl || '').trim().slice(0, 120000),
      regBannerUrl: (settings.regBannerUrl || '').trim().slice(0, 120000),
      depositBannerUrl: (settings.depositBannerUrl || '').trim().slice(0, 120000),
      depositTitle: clampStr(settings.depositTitle || '', 120),
      depositNotice: clampStr(settings.depositNotice || '', 600),
      withdrawBannerUrl: (settings.withdrawBannerUrl || '').trim().slice(0, 120000),
      withdrawTitle: clampStr(settings.withdrawTitle || '', 120),
      withdrawNotice: clampStr(settings.withdrawNotice || '', 600),
      tutorials: cleanTutorialsList(settings.tutorials),
      gameOverrides: cleanGameOverridesList(settings.gameOverrides),
      globalWinRateEnabled: Boolean(settings.globalWinRateEnabled),
      globalWinRatePercent:
        typeof settings.globalWinRatePercent === 'number' &&
        Number.isFinite(settings.globalWinRatePercent)
          ? Math.min(100, Math.max(0, Math.round(settings.globalWinRatePercent)))
          : 25,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSaveMoreGamesUrlToFirestore(
  mainSiteUrl: string,
  showMoreGamesButton: boolean,
  fallbackSettings?: SiteSettings
): Promise<void> {
  const path = 'siteSettings/main';
  const docRef = doc(db, 'siteSettings', 'main');
  try {
    await updateDoc(docRef, {
      mainSiteUrl: clampStr(mainSiteUrl || '', 500),
      showMoreGamesButton: Boolean(showMoreGamesButton),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'not-found' && fallbackSettings) {
      await adminSaveSiteSettingsToFirestore({
        ...fallbackSettings,
        mainSiteUrl: clampStr(mainSiteUrl || '', 500),
        showMoreGamesButton: Boolean(showMoreGamesButton),
      });
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
