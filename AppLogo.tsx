import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

/**
 * Чистый SVG-логотип:
 * синий фон, белый круг в академической шапочке-конфедератке,
 * показывающий жест «дизлайк» (большой палец вниз).
 */
export const AppLogo: React.FC<AppLogoProps> = ({ size = 44, className = '' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Логотип электронного дневника"
    >
      {/* Синий фон */}
      <rect width="128" height="128" rx="26" fill="#1D63ED" />

      {/* Белый круг (персонаж) */}
      <circle cx="56" cy="70" r="34" fill="#FFFFFF" />

      {/* Выразительное лицо на белом круге */}
      <circle cx="45" cy="68" r="3.4" fill="#0B0B0D" />
      <circle cx="65" cy="68" r="3.4" fill="#0B0B0D" />
      <path
        d="M46 81 Q55 77 64 81"
        fill="none"
        stroke="#0B0B0D"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Академическая шапочка-конфедератка */}
      <polygon
        points="56,16 14,32 56,48 98,32"
        fill="#0B0B0D"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M35 40 L35 51 C35 56 77 56 77 51 L77 40 Z" fill="#18181F" />
      {/* Золотая кисточка */}
      <path
        d="M88 36 L96 42 L96 58"
        fill="none"
        stroke="#FACC15"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="96" cy="60" r="3.5" fill="#FACC15" />

      {/* Жест «дизлайк» (большой палец вниз) */}
      <g transform="translate(76, 68)">
        <rect
          x="0"
          y="0"
          width="42"
          height="44"
          rx="12"
          fill="#0B0B0D"
          stroke="#FFFFFF"
          strokeWidth="2.5"
        />
        {/* Манжета */}
        <rect x="28" y="8" width="7" height="15" rx="2" fill="#D91E2A" />
        {/* Рука с большим пальцем вниз */}
        <path
          d="M27 9 H14 C11.5 9 10 10.8 10 13 C10 14.5 11 15.8 12.2 16.2 C10.8 16.8 10 18 10 19.5 C10 21.5 11.5 23 13.8 23 H18 L16.3 31.2 C15.9 33.2 17.3 35.2 19.3 35.5 C21.2 35.8 22.8 34.4 23.4 32.5 L26.2 24.2 C26.7 22.8 27 21.3 27 19.8 Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
};
