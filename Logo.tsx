import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Фирменный SVG-логотип: синий фон, белый кружок в академической профессорской шляпе
 * (конфедератке), показывающий жест «дизлайк» (палец вниз).
 */
export const Logo: React.FC<LogoProps> = ({ size = 44, className = '' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 128 128"
    width={size}
    height={size}
    className={className}
    role="img"
    aria-label="Логотип дневника: академик показывает дизлайк"
  >
    <rect width="128" height="128" rx="26" fill="#1D4ED8" />
    {/* Белый кружок-персонаж */}
    <circle cx="58" cy="74" r="32" fill="#FFFFFF" />
    {/* Глаза и недовольная гримаса */}
    <circle cx="47" cy="70" r="3.2" fill="#0B0B0D" />
    <circle cx="67" cy="70" r="3.2" fill="#0B0B0D" />
    <path
      d="M48 84 Q58 79 68 84"
      fill="none"
      stroke="#0B0B0D"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    {/* Профессорская шляпа (конфедератка) с кисточкой */}
    <polygon
      points="58,18 100,34 58,50 16,34"
      fill="#111827"
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M36 42 L36 53 C36 58 80 58 80 53 L80 42"
      fill="#1F2937"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
    <line x1="94" y1="36" x2="94" y2="56" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
    <circle cx="94" cy="58" r="3.5" fill="#FACC15" />
    {/* Жест «дизлайк» (палец вниз) */}
    <g transform="translate(82, 68)">
      <rect
        x="0"
        y="0"
        width="24"
        height="22"
        rx="6"
        fill="#FFFFFF"
        stroke="#1D4ED8"
        strokeWidth="2.5"
      />
      <path
        d="M5 20 L5 36 C5 41 13 41 13 36 L13 22"
        fill="#FFFFFF"
        stroke="#1D4ED8"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <line x1="16" y1="6" x2="23" y2="6" stroke="#1D4ED8" strokeWidth="2" />
      <line x1="16" y1="12" x2="23" y2="12" stroke="#1D4ED8" strokeWidth="2" />
      <line x1="16" y1="18" x2="23" y2="18" stroke="#1D4ED8" strokeWidth="2" />
    </g>
  </svg>
);
