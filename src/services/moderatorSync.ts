import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  orderBy,
  limit,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  ModeratorConfig,
  ModeratorLogEntry,
  ModeratorQueueItem,
  ModeratorSession,
  ModeratorWalletState,
  PaymentMethod,
  Transaction,
} from '../types';

export const MOD_SESSION_STORAGE_KEY = '11xbdts_mod_session_v1';

const VALID_METHODS: PaymentMethod[] = ['বিকাশ', 'রকেট', 'নগদ', 'উপায়', 'ব্যাংক'];

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizeId(val: string, maxLen = 64): string {
  const cleaned = val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned || 'id_' + Date.now();
}

function roundMoney(val: number): number {
  return Math.round(Math.max(0, Number(val) || 0) * 100) / 100;
}

function nowBnLabel(): string {
  const t = new Date().toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return clampStr(`আজ, ${t}`, 64);
}

function parseTimestampMs(raw: unknown): number {
  if (raw instanceof Timestamp) return raw.toMillis();
  if (raw && typeof raw === 'object' && 'seconds' in raw) {
    return Number((raw as { seconds?: number }).seconds || 0) * 1000;
  }
  return Date.now();
}

function makeLogId(prefix = 'mlog'): string {
  const rand = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < rand.length; i++) rand[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return sanitizeId(`${prefix}_${Date.now()}_${hex}`, 64);
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buf = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('আপনার ব্রাউজার নিরাপদ এনক্রিপশন (Web Crypto) সমর্থন করে না।');
}

export async function computeModeratorLookupKey(username: string, password: string): Promise<string> {
  const cleanUser = username.trim().toLowerCase();
  return sha256Hex(`mod_v1:${cleanUser}:${password}`);
}

export async function computeModeratorWalletKey(sessionSecret: string): Promise<string> {
  return sha256Hex(`wallet:${sessionSecret}`);
}

export function generateModeratorSessionSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function loadSavedModeratorSession(): ModeratorSession | null {
  try {
    const raw = sessionStorage.getItem(MOD_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ModeratorSession>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.sessionSecret === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.sessionSecret) &&
      typeof parsed.walletKey === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.walletKey)
    ) {
      return {
        username: parsed.username,
        sessionSecret: parsed.sessionSecret,
        walletKey: parsed.walletKey,
        loggedInAt: Number(parsed.loggedInAt || Date.now()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveModeratorSession(session: ModeratorSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(MOD_SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(MOD_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function docToModeratorConfig(data: Record<string, unknown>): ModeratorConfig {
  return {
    id: 'main',
    username: String(data.username || ''),
    enabled: Boolean(data.enabled),
    balance: roundMoney(Number(data.balance || 0)),
    totalApprovedDeposits: roundMoney(Number(data.totalApprovedDeposits || 0)),
    totalApprovedWithdrawals: roundMoney(Number(data.totalApprovedWithdrawals || 0)),
    totalRejected: Math.max(0, Math.round(Number(data.totalRejected || 0))),
    lookupKey: String(data.lookupKey || ''),
    sessionSecret: String(data.sessionSecret || ''),
    walletKey: String(data.walletKey || ''),
    ...(typeof data.lastLogId === 'string' && data.lastLogId ? { lastLogId: data.lastLogId } : {}),
  };
}

function docToModeratorWallet(data: Record<string, unknown>): ModeratorWalletState {
  return {
    key: String(data.key || ''),
    username: String(data.username || ''),
    enabled: Boolean(data.enabled),
    balance: roundMoney(Number(data.balance || 0)),
    totalApprovedDeposits: roundMoney(Number(data.totalApprovedDeposits || 0)),
    totalApprovedWithdrawals: roundMoney(Number(data.totalApprovedWithdrawals || 0)),
    totalRejected: Math.max(0, Math.round(Number(data.totalRejected || 0))),
    ...(typeof data.lastLogId === 'string' && data.lastLogId ? { lastLogId: data.lastLogId } : {}),
  };
}

function docToQueueItem(id: string, data: Record<string, unknown>): ModeratorQueueItem & { createdAtMs: number } {
  const rawMethod = String(data.method || '');
  const method = VALID_METHODS.includes(rawMethod as PaymentMethod)
    ? (rawMethod as PaymentMethod)
    : undefined;
  return {
    id,
    userId: String(data.userId || ''),
    username: String(data.username || data.userId || 'Player'),
    type: data.type === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT',
    amount: roundMoney(Number(data.amount || 0)),
    ...(method ? { method } : {}),
    ...(typeof data.senderPhone === 'string' && data.senderPhone ? { senderPhone: data.senderPhone } : {}),
    ...(typeof data.receiverPhone === 'string' && data.receiverPhone ? { receiverPhone: data.receiverPhone } : {}),
    ...(typeof data.trxId === 'string' && data.trxId ? { trxId: data.trxId } : {}),
    status:
      data.status === 'COMPLETED' || data.status === 'REJECTED' ? data.status : 'PENDING',
    date: String(data.date || 'আজ'),
    createdAtMs: parseTimestampMs(data.createdAt),
  };
}

function docToLogEntry(id: string, data: Record<string, unknown>): ModeratorLogEntry {
  return {
    id,
    action: (String(data.action || 'ADMIN_TOGGLE') as ModeratorLogEntry['action']),
    actor: data.actor === 'MODERATOR' ? 'MODERATOR' : 'ADMIN',
    modUsername: String(data.modUsername || ''),
    ...(typeof data.txId === 'string' && data.txId ? { txId: data.txId } : {}),
    ...(typeof data.userId === 'string' && data.userId ? { userId: data.userId } : {}),
    ...(typeof data.username === 'string' && data.username ? { username: data.username } : {}),
    amount: roundMoney(Number(data.amount || 0)),
    ...(typeof data.method === 'string' && data.method ? { method: data.method } : {}),
    ...(typeof data.phoneOrTrx === 'string' && data.phoneOrTrx ? { phoneOrTrx: data.phoneOrTrx } : {}),
    modBalanceBefore: roundMoney(Number(data.modBalanceBefore || 0)),
    modBalanceAfter: roundMoney(Number(data.modBalanceAfter || 0)),
    ...(typeof data.note === 'string' && data.note ? { note: data.note } : {}),
    date: String(data.date || 'আজ'),
    createdAtMs: parseTimestampMs(data.createdAt),
  };
}

/* ===========================
   ADMIN FUNCTIONS
   =========================== */

export function adminSubscribeModeratorConfig(
  onUpdate: (config: ModeratorConfig | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'moderatorConfig', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(docToModeratorConfig(snap.data()));
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function adminSubscribeModeratorLogs(
  onUpdate: (logs: ModeratorLogEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'moderatorLogs'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => docToLogEntry(d.id, d.data()));
      onUpdate(items);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export async function adminSaveModeratorCredentials(params: {
  username: string;
  password: string;
  enabled?: boolean;
  initialBalance?: number;
}): Promise<ModeratorConfig> {
  const cleanUser = params.username.trim();
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
    throw new Error('ইউজারনেম ৩–৪০ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ., _, -)।');
  }
  if (params.password.length < 6 || params.password.length > 100) {
    throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।');
  }

  const lookupKey = await computeModeratorLookupKey(cleanUser, params.password);
  const sessionSecret = generateModeratorSessionSecret();
  const walletKey = await computeModeratorWalletKey(sessionSecret);

  const cfgRef = doc(db, 'moderatorConfig', 'main');
  const existingSnap = await getDoc(cfgRef);
  const oldData = existingSnap.exists() ? existingSnap.data() : null;
  const oldLookupKey = oldData && typeof oldData.lookupKey === 'string' ? oldData.lookupKey : '';
  const oldWalletKey = oldData && typeof oldData.walletKey === 'string' ? oldData.walletKey : '';

  const enabled =
    typeof params.enabled === 'boolean'
      ? params.enabled
      : oldData
        ? Boolean(oldData.enabled)
        : true;
  const balance = oldData
    ? roundMoney(Number(oldData.balance || 0))
    : roundMoney(params.initialBalance || 0);
  const totalApprovedDeposits = oldData
    ? roundMoney(Number(oldData.totalApprovedDeposits || 0))
    : 0;
  const totalApprovedWithdrawals = oldData
    ? roundMoney(Number(oldData.totalApprovedWithdrawals || 0))
    : 0;
  const totalRejected = oldData ? Math.max(0, Math.round(Number(oldData.totalRejected || 0))) : 0;

  const logId = makeLogId('mlog_adm');

  await runTransaction(db, async (trx) => {
    if (oldLookupKey && oldLookupKey !== lookupKey) {
      trx.delete(doc(db, 'moderatorLookup', oldLookupKey));
    }
    if (oldWalletKey && oldWalletKey !== walletKey) {
      trx.delete(doc(db, 'moderatorWallet', oldWalletKey));
    }

    trx.set(doc(db, 'moderatorLookup', lookupKey), {
      key: lookupKey,
      sessionSecret,
      walletKey,
      username: cleanUser,
      active: enabled,
      updatedAt: serverTimestamp(),
    });

    trx.set(doc(db, 'moderatorWallet', walletKey), {
      key: walletKey,
      username: cleanUser,
      enabled,
      balance,
      totalApprovedDeposits,
      totalApprovedWithdrawals,
      totalRejected,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });

    trx.set(cfgRef, {
      id: 'main',
      username: cleanUser,
      enabled,
      balance,
      totalApprovedDeposits,
      totalApprovedWithdrawals,
      totalRejected,
      lookupKey,
      sessionSecret,
      walletKey,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });

    trx.set(doc(db, 'moderatorLogs', logId), {
      id: logId,
      action: 'ADMIN_CREDS_UPDATE',
      actor: 'ADMIN',
      modUsername: cleanUser,
      amount: 0,
      modBalanceBefore: balance,
      modBalanceAfter: balance,
      note: oldData
        ? 'মডারেটর ইউজারনেম/পাসওয়ার্ড আপডেট ও পূর্বের সেশন বাতিল'
        : 'নতুন মডারেটর অ্যাকাউন্ট তৈরি করা হয়েছে',
      date: nowBnLabel(),
      createdAt: serverTimestamp(),
    });
  });

  return {
    id: 'main',
    username: cleanUser,
    enabled,
    balance,
    totalApprovedDeposits,
    totalApprovedWithdrawals,
    totalRejected,
    lookupKey,
    sessionSecret,
    walletKey,
    lastLogId: logId,
  };
}

export async function adminToggleModeratorEnabled(enabled: boolean): Promise<void> {
  const cfgRef = doc(db, 'moderatorConfig', 'main');
  const logId = makeLogId('mlog_adm');

  await runTransaction(db, async (trx) => {
    const snap = await trx.get(cfgRef);
    if (!snap.exists()) {
      throw new Error('আগে মডারেটর ইউজারনেম ও পাসওয়ার্ড সেট করুন।');
    }
    const data = snap.data();
    const balance = roundMoney(Number(data.balance || 0));
    const lookupKey = String(data.lookupKey || '');
    const walletKey = String(data.walletKey || '');
    const modUsername = String(data.username || 'moderator');

    trx.update(cfgRef, {
      enabled,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });
    if (lookupKey) {
      trx.update(doc(db, 'moderatorLookup', lookupKey), {
        active: enabled,
        updatedAt: serverTimestamp(),
      });
    }
    if (walletKey) {
      trx.update(doc(db, 'moderatorWallet', walletKey), {
        enabled,
        lastLogId: logId,
        updatedAt: serverTimestamp(),
      });
    }
    trx.set(doc(db, 'moderatorLogs', logId), {
      id: logId,
      action: 'ADMIN_TOGGLE',
      actor: 'ADMIN',
      modUsername,
      amount: 0,
      modBalanceBefore: balance,
      modBalanceAfter: balance,
      note: enabled ? 'মডারেটর প্যানেল সচল করা হয়েছে' : 'মডারেটর প্যানেল বন্ধ করা হয়েছে',
      date: nowBnLabel(),
      createdAt: serverTimestamp(),
    });
  });
}

export async function adminAdjustModeratorBalance(params: {
  mode: 'ADD' | 'SUBTRACT';
  amount: number;
  note?: string;
}): Promise<{ prevBalance: number; nextBalance: number }> {
  const cleanAmt = roundMoney(params.amount);
  if (cleanAmt <= 0) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  }
  const cfgRef = doc(db, 'moderatorConfig', 'main');
  const logId = makeLogId('mlog_adm');

  return runTransaction(db, async (trx) => {
    const snap = await trx.get(cfgRef);
    if (!snap.exists()) {
      throw new Error('আগে মডারেটর ইউজারনেম ও পাসওয়ার্ড সেট করুন।');
    }
    const data = snap.data();
    const prevBalance = roundMoney(Number(data.balance || 0));
    const nextBalance =
      params.mode === 'ADD'
        ? Math.min(100000000, roundMoney(prevBalance + cleanAmt))
        : Math.max(0, roundMoney(prevBalance - cleanAmt));
    const actualDelta = roundMoney(Math.abs(nextBalance - prevBalance));
    const walletKey = String(data.walletKey || '');
    const modUsername = String(data.username || 'moderator');

    trx.update(cfgRef, {
      balance: nextBalance,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });
    if (walletKey) {
      trx.update(doc(db, 'moderatorWallet', walletKey), {
        balance: nextBalance,
        lastLogId: logId,
        updatedAt: serverTimestamp(),
      });
    }
    trx.set(doc(db, 'moderatorLogs', logId), {
      id: logId,
      action: params.mode === 'ADD' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
      actor: 'ADMIN',
      modUsername,
      amount: actualDelta,
      modBalanceBefore: prevBalance,
      modBalanceAfter: nextBalance,
      note: clampStr(
        params.note ||
          (params.mode === 'ADD'
            ? 'অ্যাডমিন প্যানেল থেকে ব্যালেন্স যোগ'
            : 'অ্যাডমিন প্যানেল থেকে ব্যালেন্স বিয়োগ'),
        200
      ),
      date: nowBnLabel(),
      createdAt: serverTimestamp(),
    });

    return { prevBalance, nextBalance };
  });
}

export async function adminRotateModeratorSession(): Promise<void> {
  const cfgRef = doc(db, 'moderatorConfig', 'main');
  const existingSnap = await getDoc(cfgRef);
  if (!existingSnap.exists()) {
    throw new Error('কোনো মডারেটর অ্যাকাউন্ট পাওয়া যায়নি।');
  }
  const data = existingSnap.data();
  const lookupKey = String(data.lookupKey || '');
  const oldWalletKey = String(data.walletKey || '');
  const sessionSecret = generateModeratorSessionSecret();
  const newWalletKey = await computeModeratorWalletKey(sessionSecret);
  const balance = roundMoney(Number(data.balance || 0));
  const enabled = Boolean(data.enabled);
  const username = String(data.username || 'moderator');
  const logId = makeLogId('mlog_adm');

  await runTransaction(db, async (trx) => {
    if (oldWalletKey && oldWalletKey !== newWalletKey) {
      trx.delete(doc(db, 'moderatorWallet', oldWalletKey));
    }
    if (lookupKey) {
      trx.update(doc(db, 'moderatorLookup', lookupKey), {
        sessionSecret,
        walletKey: newWalletKey,
        updatedAt: serverTimestamp(),
      });
    }
    trx.set(doc(db, 'moderatorWallet', newWalletKey), {
      key: newWalletKey,
      username,
      enabled,
      balance,
      totalApprovedDeposits: roundMoney(Number(data.totalApprovedDeposits || 0)),
      totalApprovedWithdrawals: roundMoney(Number(data.totalApprovedWithdrawals || 0)),
      totalRejected: Math.max(0, Math.round(Number(data.totalRejected || 0))),
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });
    trx.update(cfgRef, {
      sessionSecret,
      walletKey: newWalletKey,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });
    trx.set(doc(db, 'moderatorLogs', logId), {
      id: logId,
      action: 'ADMIN_CREDS_UPDATE',
      actor: 'ADMIN',
      modUsername: username,
      amount: 0,
      modBalanceBefore: balance,
      modBalanceAfter: balance,
      note: 'চলমান মডারেটর সেশন বাতিল (ফোর্স লগআউট)',
      date: nowBnLabel(),
      createdAt: serverTimestamp(),
    });
  });
}

export async function adminSyncPendingToModeratorQueue(
  txs: Transaction[],
  userNameMap: Map<string, string>
): Promise<number> {
  const pending = txs.filter(
    (t) =>
      t.status === 'PENDING' &&
      (t.type === 'DEPOSIT' || t.type === 'WITHDRAW') &&
      roundMoney(t.amount) >= 1
  );
  let synced = 0;
  for (const tx of pending) {
    const safeTxId = sanitizeId(tx.id, 64);
    const qRef = doc(db, 'moderatorQueue', safeTxId);
    const existing = await getDoc(qRef);
    if (existing.exists()) continue;
    const uname = clampStr(userNameMap.get(tx.userId) || tx.userId, 64) || 'Player';
    const payload: Record<string, unknown> = {
      id: safeTxId,
      userId: sanitizeId(tx.userId, 128),
      username: uname,
      type: tx.type,
      amount: roundMoney(tx.amount),
      status: 'PENDING',
      date: clampStr(tx.date || 'আজ', 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (tx.method && VALID_METHODS.includes(tx.method)) payload.method = tx.method;
    if (tx.senderPhone) payload.senderPhone = clampStr(tx.senderPhone, 32);
    if (tx.receiverPhone) payload.receiverPhone = clampStr(tx.receiverPhone, 32);
    if (tx.trxId) payload.trxId = clampStr(tx.trxId, 64);
    await setDoc(qRef, payload);
    synced += 1;
  }
  return synced;
}

export async function adminSyncModeratorQueueStatus(
  txId: string,
  status: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'DELETE'
): Promise<void> {
  const safeTxId = sanitizeId(txId, 64);
  const qRef = doc(db, 'moderatorQueue', safeTxId);
  try {
    if (status === 'DELETE') {
      await deleteDoc(qRef);
      return;
    }
    const snap = await getDoc(qRef);
    if (!snap.exists()) return;
    await updateDoc(qRef, { status, updatedAt: serverTimestamp() });
  } catch {
    // Non-critical queue cleanup; ignore if doc missing or offline
  }
}

/* ===========================
   MODERATOR FUNCTIONS
   =========================== */

export async function moderatorLogin(
  username: string,
  password: string
): Promise<ModeratorSession> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    throw new Error('ইউজারনেম এবং পাসওয়ার্ড উভয়ই দিন।');
  }
  const lookupKey = await computeModeratorLookupKey(cleanUser, password);
  const snap = await getDoc(doc(db, 'moderatorLookup', lookupKey));
  if (!snap.exists()) {
    throw new Error('ইউজারনেম বা পাসওয়ার্ড ভুল হয়েছে।');
  }
  const data = snap.data();
  if (data.active !== true) {
    throw new Error('মডারেটর প্যানেল বর্তমানে অ্যাডমিন কর্তৃক বন্ধ করা আছে।');
  }
  const session: ModeratorSession = {
    username: String(data.username || cleanUser),
    sessionSecret: String(data.sessionSecret || ''),
    walletKey: String(data.walletKey || ''),
    loggedInAt: Date.now(),
  };
  saveModeratorSession(session);
  return session;
}

export function subscribeModeratorWallet(
  walletKey: string,
  onUpdate: (wallet: ModeratorWalletState | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'moderatorWallet', walletKey),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(docToModeratorWallet(snap.data()));
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function subscribeModeratorQueue(
  onUpdate: (items: (ModeratorQueueItem & { createdAtMs: number })[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'moderatorQueue'),
    where('status', '==', 'PENDING'),
    where('type', 'in', ['DEPOSIT', 'WITHDRAW'])
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => docToQueueItem(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(items);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export async function moderatorProcessQueueItem(params: {
  session: ModeratorSession;
  item: ModeratorQueueItem;
  action: 'APPROVE_DEPOSIT' | 'REJECT_DEPOSIT' | 'APPROVE_WITHDRAW' | 'REJECT_WITHDRAW';
}): Promise<{ nextBalance: number; logEntry: ModeratorLogEntry }> {
  const { session, item, action } = params;
  const safeTxId = sanitizeId(item.id, 64);
  const safeUid = sanitizeId(item.userId, 128);
  const logId = makeLogId('mlog');

  const cfgRef = doc(db, 'moderatorConfig', 'main');
  const walletRef = doc(db, 'moderatorWallet', session.walletKey);
  const txRef = doc(db, 'transactions', safeTxId);
  const queueRef = doc(db, 'moderatorQueue', safeTxId);
  const userRef = doc(db, 'users', safeUid);
  const logRef = doc(db, 'moderatorLogs', logId);

  const needsUserCredit = action === 'APPROVE_DEPOSIT' || action === 'REJECT_WITHDRAW';
  const deductsModBalance = action === 'APPROVE_DEPOSIT' || action === 'APPROVE_WITHDRAW';
  const nextStatus =
    action === 'APPROVE_DEPOSIT' || action === 'APPROVE_WITHDRAW' ? 'COMPLETED' : 'REJECTED';

  const phoneOrTrx = clampStr(
    [item.senderPhone || item.receiverPhone || '', item.trxId ? `TrxID: ${item.trxId}` : '']
      .filter(Boolean)
      .join(' • '),
    120
  );

  return runTransaction(db, async (trx) => {
    const walletSnap = await trx.get(walletRef);
    if (!walletSnap.exists()) {
      throw new Error('আপনার সেশনটি বাতিল হয়ে গেছে। পুনরায় লগইন করুন।');
    }
    const wallet = walletSnap.data();
    if (wallet.enabled !== true) {
      throw new Error('মডারেটর প্যানেল বর্তমানে অ্যাডমিন কর্তৃক বন্ধ করা আছে।');
    }

    const txSnap = await trx.get(txRef);
    if (!txSnap.exists()) {
      throw new Error('এই লেনদেনটি ডাটাবেজে পাওয়া যায়নি।');
    }
    const txData = txSnap.data();
    if (txData.status !== 'PENDING') {
      throw new Error('এই লেনদেনটি ইতিমধ্যেই সম্পন্ন বা বাতিল করা হয়েছে।');
    }

    const queueSnap = await trx.get(queueRef);
    const userSnap = needsUserCredit ? await trx.get(userRef) : null;
    if (needsUserCredit && (!userSnap || !userSnap.exists())) {
      throw new Error('খেলোয়াড়ের অ্যাকাউন্ট ডাটাবেজে পাওয়া যায়নি।');
    }

    const amount = roundMoney(Number(txData.amount || 0));
    const prevModBal = roundMoney(Number(wallet.balance || 0));
    const prevDep = roundMoney(Number(wallet.totalApprovedDeposits || 0));
    const prevWd = roundMoney(Number(wallet.totalApprovedWithdrawals || 0));
    const prevRej = Math.max(0, Math.round(Number(wallet.totalRejected || 0)));

    if (deductsModBalance && prevModBal < amount) {
      throw new Error(
        `আপনার প্যানেলের বর্তমান ব্যালেন্স ৳${prevModBal.toLocaleString('en-US')} — এই ৳${amount.toLocaleString('en-US')} লেনদেন সম্পন্ন করতে পর্যাপ্ত ব্যালেন্স নেই।`
      );
    }

    const nextModBal = deductsModBalance ? roundMoney(prevModBal - amount) : prevModBal;
    const nextDep = action === 'APPROVE_DEPOSIT' ? roundMoney(prevDep + amount) : prevDep;
    const nextWd = action === 'APPROVE_WITHDRAW' ? roundMoney(prevWd + amount) : prevWd;
    const nextRej = nextStatus === 'REJECTED' ? prevRej + 1 : prevRej;

    const baseTitle = String(txData.title || (txData.type === 'DEPOSIT' ? 'ডিপোজিট' : 'উইথড্র'));
    const nextTitle = clampStr(
      action === 'APPROVE_DEPOSIT'
        ? `${baseTitle} (মডারেটর অনুমোদিত)`
        : action === 'APPROVE_WITHDRAW'
          ? `${baseTitle} (মডারেটর পরিশোধিত)`
          : action === 'REJECT_WITHDRAW'
            ? `${baseTitle} (বাতিল ও ৳${amount} রিফান্ড)`
            : `${baseTitle} (বাতিল)`,
      160
    );

    const dateLabel = nowBnLabel();

    const logPayload: Record<string, unknown> = {
      id: logId,
      action,
      actor: 'MODERATOR',
      modUsername: clampStr(String(wallet.username || session.username), 40),
      modKey: session.sessionSecret,
      txId: safeTxId,
      userId: safeUid,
      username: clampStr(item.username || safeUid, 64),
      amount,
      modBalanceBefore: prevModBal,
      modBalanceAfter: nextModBal,
      date: dateLabel,
      createdAt: serverTimestamp(),
    };
    if (item.method) logPayload.method = clampStr(item.method, 32);
    if (phoneOrTrx) logPayload.phoneOrTrx = phoneOrTrx;

    trx.set(logRef, logPayload);

    trx.update(cfgRef, {
      balance: nextModBal,
      totalApprovedDeposits: nextDep,
      totalApprovedWithdrawals: nextWd,
      totalRejected: nextRej,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });

    trx.update(walletRef, {
      balance: nextModBal,
      totalApprovedDeposits: nextDep,
      totalApprovedWithdrawals: nextWd,
      totalRejected: nextRej,
      lastLogId: logId,
      updatedAt: serverTimestamp(),
    });

    trx.update(txRef, {
      status: nextStatus,
      title: nextTitle,
      updatedAt: serverTimestamp(),
    });

    if (queueSnap.exists()) {
      trx.update(queueRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }

    if (needsUserCredit && userSnap && userSnap.exists()) {
      const prevUserBal = roundMoney(Number(userSnap.data().balance || 0));
      const nextUserBal = Math.min(100000000, roundMoney(prevUserBal + amount));
      trx.update(userRef, {
        balance: nextUserBal,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      nextBalance: nextModBal,
      logEntry: {
        id: logId,
        action,
        actor: 'MODERATOR',
        modUsername: String(wallet.username || session.username),
        txId: safeTxId,
        userId: safeUid,
        username: item.username,
        amount,
        ...(item.method ? { method: item.method } : {}),
        ...(phoneOrTrx ? { phoneOrTrx } : {}),
        modBalanceBefore: prevModBal,
        modBalanceAfter: nextModBal,
        date: dateLabel,
        createdAtMs: Date.now(),
      },
    };
  });
}

export async function adminFetchPendingQueueCount(): Promise<number> {
  const snap = await getDocs(
    query(collection(db, 'moderatorQueue'), where('status', '==', 'PENDING'))
  );
  return snap.size;
}
