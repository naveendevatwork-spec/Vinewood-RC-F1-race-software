import React from 'react';

interface F1LogoMarkProps {
  className?: string;
  width?: number | string;
  height?: number | string;
  color?: string;
  showRegistered?: boolean;
}

export const F1LogoMark: React.FC<F1LogoMarkProps> = ({
  className = '',
  width = 46,
  height = 18,
  color = 'currentColor',
  showRegistered = true,
}) => {
  return (
    <svg
      viewBox="0 0 132 48"
      width={width}
      height={height}
      className={`f1-logo-mark ${className}`}
      fill={color}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      {/* Official F1 Logo Mark geometry */}
      <path d="M72.2 4.5H16.8L0 43.5h20.4l8.8-20.4h22.2l-3.2 7.5H25.4L20.2 43.5h35.2l16.8-39zm25.6 0l-16.8 39h17.2l16.8-39H97.8z" />
      {showRegistered && (
        <text x="120" y="40" fill={color} fontSize="9" fontWeight="bold" fontFamily="sans-serif">®</text>
      )}
    </svg>
  );
};
