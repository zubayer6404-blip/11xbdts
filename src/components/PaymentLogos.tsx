import React from 'react';

interface PaymentLogoStripProps {
  compact?: boolean;
}

export const PaymentLogoStrip: React.FC<PaymentLogoStripProps> = ({ compact = false }) => {
  const boxSize = compact ? 'h-8 px-2.5' : 'h-9 px-3';
  const iconSize = compact ? 'w-6 h-6' : 'w-7 h-7';

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
      {/* bKash Logo Mark */}
      <div
        title="bKash"
        aria-label="bKash"
        className={`${boxSize} rounded-lg bg-[#E2136E] flex items-center justify-center shadow-2xs border border-white/15`}
      >
        <svg viewBox="0 0 32 32" className={iconSize} aria-hidden="true">
          <path d="M5 17L17 6l-3 10.5L5 17z" fill="#FFFFFF" />
          <path d="M14 16.5L26.5 11l-7 13L14 16.5z" fill="#FCE7F3" />
          <path d="M9 24.5l5-8 5.5 7.5-10.5.5z" fill="#FBCFE8" />
        </svg>
      </div>

      {/* Nagad Logo Mark */}
      <div
        title="Nagad"
        aria-label="Nagad"
        className={`${boxSize} rounded-lg bg-gradient-to-br from-[#F7941D] to-[#ED1C24] flex items-center justify-center shadow-2xs border border-white/15`}
      >
        <svg viewBox="0 0 32 32" className={iconSize} aria-hidden="true">
          <circle cx="16" cy="16" r="10" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
          <path
            d="M11 21c1-6 4.5-10 9.5-10.5-1.5 3-1 6 1 9.5-3.2 0-6.8.3-10.5 1z"
            fill="#FFFFFF"
          />
        </svg>
      </div>

      {/* Rocket Logo Mark */}
      <div
        title="Rocket"
        aria-label="Rocket"
        className={`${boxSize} rounded-lg bg-[#8C3494] flex items-center justify-center shadow-2xs border border-white/15`}
      >
        <svg viewBox="0 0 32 32" className={iconSize} aria-hidden="true">
          <path
            d="M16 5c4 3.5 5.5 8 5.5 12.5l3 3.5-4.5-.5-1.5 3.5h-5L12 20.5l-4.5.5 3-3.5C10.5 13 12 8.5 16 5z"
            fill="#FFFFFF"
          />
          <circle cx="16" cy="13.5" r="2.3" fill="#8C3494" />
        </svg>
      </div>

      {/* Upay Logo Mark */}
      <div
        title="Upay"
        aria-label="Upay"
        className={`${boxSize} rounded-lg bg-[#0072BC] flex items-center justify-center shadow-2xs border border-white/15`}
      >
        <svg viewBox="0 0 32 32" className={iconSize} aria-hidden="true">
          <path
            d="M8 8h16v9c0 4.5-3.5 8-8 9.5C11.5 25 8 21.5 8 17V8z"
            fill="#FFD200"
          />
          <path
            d="M12 12v5.5c0 2.2 1.8 3.8 4 3.8s4-1.6 4-3.8V12h-2.5v5.3c0 .9-.7 1.6-1.5 1.6s-1.5-.7-1.5-1.6V12H12z"
            fill="#00529B"
          />
        </svg>
      </div>
    </div>
  );
};
