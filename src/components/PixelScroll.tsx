import React, { useMemo } from 'react';
import { getScrollSprite, type ScrollVariant } from '../lib/pixelScrollAssets';

interface PixelScrollProps {
  variant: ScrollVariant;
  className?: string;
  innerClassName?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  shadow?: boolean;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export const PixelScroll: React.FC<PixelScrollProps> = ({
  variant,
  className = '',
  innerClassName = '',
  style,
  children,
  shadow = true,
  onClick,
}) => {
  const sprite = useMemo(() => getScrollSprite(variant), [variant]);

  const frameStyle: React.CSSProperties = {
    borderStyle: 'solid',
    borderColor: 'transparent',
    borderImageSource: sprite.url ? `url(${sprite.url})` : undefined,
    borderImageSlice: sprite.slice,
    borderImageWidth: sprite.width,
    borderImageRepeat: 'repeat',
    imageRendering: 'pixelated',
    padding: sprite.pad,
    filter: shadow ? 'drop-shadow(4px 6px 0 rgba(14, 8, 4, 0.72))' : undefined,
    ...style,
  };

  return (
    <div
      className={`relative box-border text-[#2c1507] ${className}`}
      style={frameStyle}
      onClick={onClick}
    >
      <div className={innerClassName}>{children}</div>
    </div>
  );
};
