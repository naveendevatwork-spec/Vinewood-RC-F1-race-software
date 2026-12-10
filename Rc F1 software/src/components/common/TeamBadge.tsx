import React from 'react';

export interface TeamBadgeProps {
  teamKey: string;
  size?: number;
  className?: string;
}

export const TeamBadge: React.FC<TeamBadgeProps> = ({ teamKey, size = 18, className = '' }) => {
  const key = teamKey.toUpperCase();

  // Mercedes Star Icon
  if (key.includes('MERCEDES') || key.includes('TEAL')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8" fill="#000000" fillOpacity="0.4" />
        <path d="M12 3v9M12 12l-7.5 4.5M12 12l7.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  // Ferrari Prancing Horse / Shield Icon
  if (key.includes('FERRARI') || key.includes('RED')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M12 2L4 5v6c0 5.5 3.5 10 8 11 4.5-1 8-5.5 8-11V5l-8-3z" fill="#FFEB00" stroke="#000" strokeWidth="0.8" />
        <path d="M11 7c1 1 2 0 2 2s-1 3 0 4l-2 1v-3l-1-1 2-3z" fill="#000000" />
      </svg>
    );
  }

  // McLaren Speedmark Arc Icon
  if (key.includes('MCLAREN') || key.includes('ORANGE')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M4 17c6-11 15-9 16-2-4-5-10-5-16 2z" fill="#FFFFFF" />
      </svg>
    );
  }

  // Red Bull Racing Icon
  if (key.includes('RED BULL') || key.includes('REDBULL') || key.includes('NAVY')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <circle cx="12" cy="12" r="6" fill="#FFCC00" />
        <path d="M4 14c3-2 5-1 7 1M20 14c-3-2-5-1-7 1" stroke="#E10600" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  // Alpine A Icon
  if (key.includes('ALPINE') || key.includes('BLUE')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M12 3L3 21h4.5l3.5-7h2l3.5 7H21L12 3zm-1 9l1-2 1 2h-2z" fill="#FFFFFF" />
      </svg>
    );
  }

  // Haas H Icon
  if (key.includes('HAAS') || key.includes('WHITE')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <circle cx="12" cy="12" r="9.5" fill="#E10600" />
        <path d="M8 7v10M16 7v10M8 12h8" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  // RB / VCARB Icon
  if (key.includes('RB') || key.includes('VISA') || key.includes('ROYAL')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <rect x="2" y="5" width="20" height="14" rx="3" fill="#0A2540" stroke="#FFFFFF" strokeWidth="1" />
        <text x="12" y="15" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="900" fontFamily="sans-serif">RB</text>
      </svg>
    );
  }

  // Williams W Icon
  if (key.includes('WILLIAMS') || key.includes('DEEP_BLUE')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M4 6l4 12 4-8 4 8 4-12" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Audi 4 Rings Icon
  if (key.includes('AUDI') || key.includes('BURGUNDY')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 8" fill="none" className={className}>
        <circle cx="4" cy="4" r="3" stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="8" cy="4" r="3" stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="12" cy="4" r="3" stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="16" cy="4" r="3" stroke="#FFFFFF" strokeWidth="1.2" />
      </svg>
    );
  }

  // Cadillac Crest Icon
  if (key.includes('CADILLAC') || key.includes('BLACK')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M12 3l7 4v6c0 4-3 7-7 9-4-2-7-5-7-9V7l7-4z" fill="#D4AF37" stroke="#FFFFFF" strokeWidth="0.8" />
        <path d="M12 6l4 2v3c0 2-1.5 4-4 5-2.5-1-4-3-4-5V8l4-2z" fill="#E10600" />
      </svg>
    );
  }

  // Aston Martin Wings Icon
  if (key.includes('ASTON') || key.includes('GREEN')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
        <path d="M2 10c4 0 7 4 10 4s6-4 10-4c-3 4-7 5-10 5s-7-1-10-5z" fill="#005934" stroke="#FFFFFF" strokeWidth="1" />
        <path d="M6 11h12" stroke="#FFFFFF" strokeWidth="1" />
      </svg>
    );
  }

  // Default fallback badge
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.3" />
      <circle cx="12" cy="12" r="4" fill="currentColor" />
    </svg>
  );
};
