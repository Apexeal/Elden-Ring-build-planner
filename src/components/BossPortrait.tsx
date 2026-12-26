import React, { useEffect, useState } from 'react';
import { BossCategory } from '../types/character';
import { BOSS_CATEGORY_STYLES } from '../utils/bossIndex';

interface BossPortraitProps {
  name: string;
  category: BossCategory;
  imageUrl?: string | null;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}

/**
 * Displays a boss portrait image when available and gracefully falls back
 * to a restrained Ashen Grace category sigil when missing or unreachable.
 */
export const BossPortrait: React.FC<BossPortraitProps> = ({
  name,
  category,
  imageUrl,
  className = 'w-full h-full',
  imgClassName = 'object-cover object-top',
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const style = BOSS_CATEGORY_STYLES[category];

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#111315] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          loading={eager ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full select-none transition-transform duration-300 ${imgClassName}`}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(17,19,21,0.08) 0%, rgba(17,19,21,0.18) 55%, rgba(17,19,21,0.88) 100%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#111315] flex flex-col items-center justify-center ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(52,56,58,0.65) 0%, rgba(20,22,25,0.96) 62%, #111315 100%)',
      }}
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        className="w-14 h-14 opacity-75"
        style={{ color: style.markerColor }}
        aria-hidden="true"
      >
        {category === 'Shardbearer' || category === 'Demigod' ? (
          <>
            <circle cx="40" cy="40" r="22" stroke="currentColor" strokeWidth="1.4" opacity="0.65" />
            <circle cx="40" cy="34" r="14" stroke="currentColor" strokeWidth="1.6" />
            <path d="M40 12v56M22 46c10 7 26 7 36 0" stroke="currentColor" strokeWidth="1.6" />
            <path d="M30 22l10-8 10 8" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
          </>
        ) : category === 'Final Boss' ? (
          <>
            <circle cx="40" cy="40" r="24" stroke="currentColor" strokeWidth="1.5" opacity="0.8" />
            <circle cx="40" cy="28" r="11" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="40" cy="52" r="11" stroke="currentColor" strokeWidth="1.4" />
            <path d="M40 10v60M18 40h44" stroke="currentColor" strokeWidth="1.6" />
          </>
        ) : category === 'Legend' ? (
          <>
            <path
              d="M40 12l7 17 18 2-14 12 4 19-15-9-15 9 4-19-14-12 18-2 7-17z"
              stroke="currentColor"
              strokeWidth="1.4"
              fill="currentColor"
              fillOpacity="0.1"
            />
            <circle cx="40" cy="41" r="7" stroke="currentColor" strokeWidth="1.2" />
          </>
        ) : category === 'Field Boss' ? (
          <>
            <path
              d="M18 52c8-18 16-24 22-34 6 10 14 16 22 34-8 4-15 6-22 6s-14-2-22-6z"
              stroke="currentColor"
              strokeWidth="1.4"
              fill="currentColor"
              fillOpacity="0.08"
            />
            <path d="M40 24v28M30 40h20" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
          </>
        ) : (
          <>
            <path
              d="M40 14L20 23v19c0 13 8.5 21.5 20 26 11.5-4.5 20-13 20-26V23L40 14z"
              stroke="currentColor"
              strokeWidth="1.4"
              fill="currentColor"
              fillOpacity="0.08"
            />
            <path d="M40 22v36M28 34h24" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
          </>
        )}
      </svg>
      <span className="mt-1 text-[10px] tracking-[0.18em] uppercase text-[#81745A]">
        Portrait Unavailable
      </span>
    </div>
  );
};
