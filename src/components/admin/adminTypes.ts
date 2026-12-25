export type AdminSection =
  | 'dashboard'
  | 'registrations'
  | 'referrals'
  | 'deposits'
  | 'withdrawals'
  | 'live-sheet'
  | 'games'
  | 'tutorials'
  | 'support'
  | 'moderator'
  | 'settings';

export type TxFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED';

export function buildWhatsAppHref(phone: string, text?: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '#';
  const msg = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${msg}`;
}

export function buildTelegramHref(target: string, text?: string): string {
  const clean = target.trim();
  if (!clean) return '#';
  const baseUrl =
    clean.startsWith('http://') || clean.startsWith('https://')
      ? clean
      : `https://t.me/${clean.replace(/^@/, '')}`;
  if (text && !baseUrl.includes('?')) {
    return `https://t.me/share/url?url=${encodeURIComponent(baseUrl)}&text=${encodeURIComponent(text)}`;
  }
  return baseUrl;
}

export function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  maxLength: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ক্যানভাস পাওয়া যায়নি।'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const qualities = [0.84, 0.72, 0.58, 0.44];
        for (const q of qualities) {
          const webp = canvas.toDataURL('image/webp', q);
          if (webp.length <= maxLength) {
            resolve(webp);
            return;
          }
        }
        const jpg = canvas.toDataURL('image/jpeg', 0.5);
        if (jpg.length <= maxLength) {
          resolve(jpg);
          return;
        }
        reject(new Error('ছবিটি অনেক বড়। দয়া করে ছোট সাইজের ছবি বা সরাসরি URL ব্যবহার করুন।'));
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        reject(new Error('অবৈধ ফাইল ফরম্যাট।'));
      }
    };
    reader.readAsDataURL(file);
  });
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
