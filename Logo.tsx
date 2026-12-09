import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Фирменный логотип: манга-кот в академической шапочке.
 */
export const Logo: React.FC<LogoProps> = ({ size = 44, className = '' }) => (
  <img
    src="/logo.webp"
    alt="Логотип дневника"
    width={size}
    height={size}
    decoding="async"
    loading="eager"
    style={{ width: size, height: size }}
    className={`rounded-[22%] object-cover border border-line select-none ${className}`}
  />
);
