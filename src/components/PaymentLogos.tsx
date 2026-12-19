import React from 'react';

export const PAYMENT_LOGO_URLS = {
  bkash: '/assets/aistudio/bKash-Logo_ab31d84a.png',
  nagad: '/assets/aistudio/1725618898nagad-vertical-logo-png_82006dfa.png',
  rocket: '/assets/aistudio/images__6__0f244732.jfif',
  upay: '/assets/aistudio/upay-logo-mobile-banking-app-icon-transparent-background-free-png_16300fe2.webp',
} as const;

interface PaymentLogoBadgeProps {
  brand: keyof typeof PAYMENT_LOGO_URLS;
  size?: 'sm' | 'md' | 'lg';
}

export const PaymentLogoBadge: React.FC<PaymentLogoBadgeProps> = ({ brand, size = 'md' }) => {
  if (brand === 'bkash') {
    const dim = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
    return (
      <div
        title="bKash"
        aria-label="bKash"
        className={`${dim} rounded-xl overflow-hidden bg-[#E2136E] flex items-center justify-center shrink-0 shadow-sm border border-white/15`}
      >
        <img
          src={PAYMENT_LOGO_URLS.bkash}
          alt="bKash"
          className="w-full h-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  if (brand === 'nagad') {
    const dim = size === 'sm' ? 'h-9 w-9 p-1' : size === 'lg' ? 'h-12 w-12 p-1' : 'h-10 w-10 p-1';
    return (
      <div
        title="Nagad"
        aria-label="Nagad"
        className={`${dim} rounded-xl overflow-hidden bg-white flex items-center justify-center shrink-0 shadow-sm border border-white/20`}
      >
        <img
          src={PAYMENT_LOGO_URLS.nagad}
          alt="Nagad"
          className="w-full h-full object-contain"
          loading="lazy"
        />
      </div>
    );
  }

  if (brand === 'rocket') {
    const dim =
      size === 'sm' ? 'h-9 w-[54px]' : size === 'lg' ? 'h-12 w-[72px]' : 'h-10 w-[60px]';
    return (
      <div
        title="Rocket"
        aria-label="Rocket"
        className={`${dim} rounded-xl overflow-hidden bg-[#80338F] flex items-center justify-center shrink-0 shadow-sm border border-white/15`}
      >
        <img
          src={PAYMENT_LOGO_URLS.rocket}
          alt="Rocket"
          className="w-full h-full object-cover object-center scale-[1.27]"
          loading="lazy"
        />
      </div>
    );
  }

  const dim = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  return (
    <div
      title="Upay"
      aria-label="Upay"
      className={`${dim} rounded-xl overflow-hidden bg-[#E5E7EB] flex items-center justify-center shrink-0 shadow-sm border border-white/20`}
    >
      <img
        src={PAYMENT_LOGO_URLS.upay}
        alt="Upay"
        className="w-full h-full object-contain"
        loading="lazy"
      />
    </div>
  );
};

interface PaymentLogoStripProps {
  compact?: boolean;
}

export const PaymentLogoStrip: React.FC<PaymentLogoStripProps> = ({ compact = false }) => {
  const size = compact ? 'sm' : 'md';
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
      <PaymentLogoBadge brand="bkash" size={size} />
      <PaymentLogoBadge brand="nagad" size={size} />
      <PaymentLogoBadge brand="rocket" size={size} />
      <PaymentLogoBadge brand="upay" size={size} />
    </div>
  );
};
