import React, { useEffect, useState } from 'react';

export type SlotIconKind =
  | 'rightHand'
  | 'leftHand'
  | 'arrows'
  | 'bolts'
  | 'head'
  | 'chest'
  | 'arms'
  | 'legs'
  | 'talisman'
  | 'spell'
  | 'quickItem';

interface ItemSilhouetteIconProps {
  kind: SlotIconKind;
  category?: string;
  equipped?: boolean;
  imageUrl?: string;
  alt?: string;
  className?: string;
}

/**
 * Renders the item's in-game PNG icon when available,
 * falling back cleanly to Ashen Grace slot/category SVG silhouettes.
 */
export const ItemSilhouetteIcon: React.FC<ItemSilhouetteIconProps> = ({
  kind,
  category = '',
  equipped = false,
  imageUrl,
  alt = '',
  className = 'w-8 h-8',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (equipped && imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`object-contain select-none ${className}`}
      />
    );
  }

  const cat = category.toLowerCase();
  const colorClass = equipped ? 'text-[#DDD9CC]' : 'text-[#81745A] opacity-30';

  if (equipped && (kind === 'rightHand' || kind === 'leftHand')) {
    if (cat.includes('shield')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M24 6L10 11v12c0 9.5 6 16.5 14 19 8-2.5 14-9.5 14-19V11L24 6z"
            stroke="currentColor"
            strokeWidth="2.2"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path d="M24 10v28M14 16h20" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
        </svg>
      );
    }
    if (cat.includes('staff')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M11 39L32 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="35" cy="15" r="4.5" stroke="#B49A62" strokeWidth="2" fill="#B49A62" fillOpacity="0.22" />
          <path d="M29 14l4-4M36 21l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    }
    if (cat.includes('seal')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <circle cx="24" cy="24" r="11" stroke="#B49A62" strokeWidth="2" fill="#B49A62" fillOpacity="0.18" />
          <path d="M24 10v28M16 17l16 14M32 17L16 31" stroke="#B49A62" strokeWidth="1.6" />
        </svg>
      );
    }
    if (cat.includes('bow')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M16 8c12 4 16 12 16 16s-4 12-16 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16 8v32" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
          <path d="M12 24h24M32 20l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    }
    if (cat.includes('katana') || cat.includes('curved')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M11 37l7-7M16 28l4 4M19 29C27 21 33 13 38 7c-2 7-8 16-16 24"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    if (cat.includes('axe') || cat.includes('halberd') || cat.includes('reaper')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M11 38L36 13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M27 10c6 1 10 5 11 11-4-1-8-3-11-6z"
            stroke="currentColor"
            strokeWidth="2"
            fill="currentColor"
            fillOpacity="0.2"
          />
        </svg>
      );
    }
    if (cat.includes('hammer') || cat.includes('flail') || cat.includes('fist')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M12 37L31 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <rect
            x="25"
            y="8"
            width="14"
            height="9"
            rx="1.5"
            transform="rotate(45 32 12)"
            stroke="currentColor"
            strokeWidth="2"
            fill="currentColor"
            fillOpacity="0.22"
          />
        </svg>
      );
    }
    if (cat.includes('spear') || cat.includes('lance') || cat.includes('thrusting')) {
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M10 38L34 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M31 11l9-3-3 9-6-6z"
            stroke="currentColor"
            strokeWidth="1.8"
            fill="currentColor"
            fillOpacity="0.24"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
        <path
          d="M11 37l5-5M14 29l5 5M17 31L36 12l2-4-4 2-19 19"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  switch (kind) {
    case 'rightHand':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M12 36L35 13M26 11c5 1 9 5 10 10-4-1-7-3-10-6zM13 31l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'leftHand':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M24 8L12 13v10c0 8.5 5 14.5 12 17 7-2.5 12-8.5 12-17V13L24 8z" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'arrows':
    case 'bolts':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path d="M13 35L35 13M21 37l16-16M11 27l16-16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M31 12l5 1-1 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'head':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M15 34v-8a9 9 0 0118 0v8l-4 3H19l-4-3zM18 24h12M24 17v13"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            fill={equipped ? 'currentColor' : 'none'}
            fillOpacity={equipped ? 0.16 : 0}
          />
        </svg>
      );
    case 'chest':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M16 11l4 3h8l4-3 6 6-3 7-3-2v15H16V22l-3 2-3-7 6-6z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            fill={equipped ? 'currentColor' : 'none'}
            fillOpacity={equipped ? 0.16 : 0}
          />
        </svg>
      );
    case 'arms':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M15 35l4-18 6-3 5 3-1 14-5 5-9-1zM29 20l4 2-2 10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            fill={equipped ? 'currentColor' : 'none'}
            fillOpacity={equipped ? 0.16 : 0}
          />
        </svg>
      );
    case 'legs':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M16 11h16l-2 25h-5l-1-14-1 14h-5l-2-25z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            fill={equipped ? 'currentColor' : 'none'}
            fillOpacity={equipped ? 0.16 : 0}
          />
        </svg>
      );
    case 'talisman':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M24 10l9 8-4 15-5 5-5-5-4-15 9-8z"
            stroke={equipped ? '#B49A62' : 'currentColor'}
            strokeWidth="2"
            fill={equipped ? '#B49A62' : 'none'}
            fillOpacity={equipped ? 0.2 : 0}
          />
          <circle cx="24" cy="22" r="3.5" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'spell': {
      const spellColor = !equipped
        ? 'currentColor'
        : cat.includes('sorcery')
          ? '#969A98'
          : '#B49A62';
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <circle
            cx="24"
            cy="24"
            r="11"
            stroke={spellColor}
            strokeWidth="2"
            fill={equipped ? spellColor : 'none'}
            fillOpacity={equipped ? 0.16 : 0}
          />
          <path
            d="M24 10v28M10 24h28M16 16l16 16M32 16L16 32"
            stroke={spellColor}
            strokeWidth="1.4"
            opacity="0.85"
          />
        </svg>
      );
    }
    case 'quickItem':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${colorClass} ${className}`} aria-hidden="true">
          <path
            d="M20 11h8v4l5 6v14a3 3 0 01-3 3H18a3 3 0 01-3-3V21l5-6v-4z"
            stroke={equipped ? '#B49A62' : 'currentColor'}
            strokeWidth="2"
            fill={equipped ? '#B49A62' : 'none'}
            fillOpacity={equipped ? 0.18 : 0}
          />
          <path d="M18 11h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
};
