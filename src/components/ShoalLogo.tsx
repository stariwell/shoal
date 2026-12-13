import React, { useId } from 'react';

interface ShoalLogoProps {
  size?: number;
  className?: string;
}

/**
 * Shoal Studio emblem: precision layered ocean-current ribbons forming
 * a stylized optical S-wave representing multi-layer raster & vector craft.
 */
export const ShoalLogo: React.FC<ShoalLogoProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `shoal-bg-${uid}`;
  const topGradId = `shoal-top-${uid}`;
  const midGradId = `shoal-mid-${uid}`;
  const botGradId = `shoal-bot-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#082032" />
          <stop offset="55%" stopColor="#0b2d42" />
          <stop offset="100%" stopColor="#071926" />
        </linearGradient>
        <linearGradient id={topGradId} x1="14" y1="14" x2="52" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={midGradId} x1="12" y1="26" x2="52" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2dd4bf" />
          <stop offset="55%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id={botGradId} x1="14" y1="40" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
      </defs>

      {/* Rounded-square studio icon frame */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill={`url(#${bgId})`} stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />

      {/* Top tidal layer ribbon */}
      <path
        d="M18 22.5C22.5 15.8 33.5 14 45.5 18.2C47.4 18.9 48.2 21 47.2 22.7C46.3 24.2 44.5 24.8 42.8 24.2C33.8 21.1 26.2 22.4 23.1 26.5C21.2 29 17.5 28.4 16.9 25.5C16.7 24.4 17.1 23.4 18 22.5Z"
        fill={`url(#${topGradId})`}
      />

      {/* Center interlocking S-wave shoal ribbon */}
      <path
        d="M15.5 33.2C20.5 26.5 31.2 27.6 37.8 31.2C42.2 33.6 46.8 33.2 49.6 30.2C51.2 28.5 53.9 29.8 53.3 32.1C51.4 39.2 42.6 42.3 34.4 38.2C28.6 35.3 23.2 35.2 19.6 38.4C17.2 40.5 13.7 36.1 15.5 33.2Z"
        fill={`url(#${midGradId})`}
      />

      {/* Lower depth layer ribbon */}
      <path
        d="M18.2 44.6C25.4 47.8 34.8 47.1 42.2 41.8C44.1 40.4 46.8 41.6 46.6 44C46.4 45.9 45.2 47.5 43.4 48.5C35.2 53.1 24.2 53.4 16.4 49.4C14.3 48.3 15.6 43.5 18.2 44.6Z"
        fill={`url(#${botGradId})`}
      />

      {/* Subtle optical highlight dot */}
      <circle cx="48.5" cy="17.5" r="2.6" fill="#99f6e4" />
    </svg>
  );
};
