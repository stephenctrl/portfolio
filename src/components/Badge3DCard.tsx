import React, { useState } from 'react';
import type { BadgeShape, CertificationBadge } from '../types/portfolio';

interface Badge3DCardProps {
  badge: CertificationBadge;
  selected?: boolean;
  size?: 'sm' | 'lg';
  onClick?: () => void;
}

const STATUS_META: Record<
  CertificationBadge['status'],
  { label: string; bg: string; fg: string; border: string }
> = {
  verified: {
    label: 'VERIFIED',
    bg: '#244f32',
    fg: '#e8f5d6',
    border: '#132e1c',
  },
  in_progress: {
    label: 'IN PROGRESS',
    bg: '#2d4675',
    fg: '#e0eeff',
    border: '#182745',
  },
  planned: {
    label: 'PLANNED',
    bg: '#5a4d41',
    fg: '#f2e4c7',
    border: '#332b24',
  },
};

function renderShapePixels(
  shape: BadgeShape,
  primary: string,
  accent: string,
  outline: string,
  shade: string
) {
  switch (shape) {
    case 'shield':
      return (
        <>
          <rect x="4" y="2" width="12" height="2" fill={outline} />
          <rect x="2" y="4" width="16" height="8" fill={outline} />
          <rect x="4" y="12" width="12" height="3" fill={outline} />
          <rect x="6" y="15" width="8" height="2" fill={outline} />
          <rect x="8" y="17" width="4" height="2" fill={outline} />

          <rect x="4" y="4" width="12" height="7" fill={accent} />
          <rect x="5" y="11" width="10" height="3" fill={accent} />
          <rect x="7" y="14" width="6" height="2" fill={accent} />
          <rect x="9" y="16" width="2" height="1" fill={accent} />

          <rect x="5" y="5" width="10" height="6" fill={primary} />
          <rect x="6" y="11" width="8" height="2" fill={primary} />
          <rect x="8" y="13" width="4" height="2" fill={primary} />

          {/* Cross crest */}
          <rect x="9" y="6" width="2" height="7" fill={accent} />
          <rect x="7" y="8" width="6" height="2" fill={accent} />
          <rect x="5" y="5" width="3" height="2" fill={shade} opacity="0.45" />
        </>
      );
    case 'gem':
      return (
        <>
          <rect x="6" y="2" width="8" height="2" fill={outline} />
          <rect x="4" y="4" width="12" height="2" fill={outline} />
          <rect x="2" y="6" width="16" height="5" fill={outline} />
          <rect x="4" y="11" width="12" height="3" fill={outline} />
          <rect x="6" y="14" width="8" height="2" fill={outline} />
          <rect x="8" y="16" width="4" height="2" fill={outline} />

          <rect x="6" y="4" width="8" height="2" fill={accent} />
          <rect x="4" y="6" width="12" height="5" fill={primary} />
          <rect x="6" y="11" width="8" height="2" fill={primary} />
          <rect x="8" y="13" width="4" height="2" fill={accent} />

          {/* Facets */}
          <rect x="5" y="6" width="4" height="3" fill={accent} />
          <rect x="9" y="8" width="4" height="3" fill={shade} opacity="0.55" />
          <rect x="6" y="5" width="2" height="1" fill="#ffffff" opacity="0.7" />
        </>
      );
    case 'star':
      return (
        <>
          <rect x="8" y="1" width="4" height="3" fill={outline} />
          <rect x="7" y="4" width="6" height="2" fill={outline} />
          <rect x="1" y="6" width="18" height="4" fill={outline} />
          <rect x="3" y="10" width="14" height="3" fill={outline} />
          <rect x="5" y="13" width="10" height="3" fill={outline} />
          <rect x="4" y="16" width="4" height="3" fill={outline} />
          <rect x="12" y="16" width="4" height="3" fill={outline} />

          <rect x="9" y="2" width="2" height="4" fill={accent} />
          <rect x="3" y="7" width="14" height="2" fill={accent} />
          <rect x="5" y="9" width="10" height="3" fill={accent} />
          <rect x="6" y="12" width="8" height="2" fill={accent} />
          <rect x="5" y="14" width="3" height="3" fill={accent} />
          <rect x="12" y="14" width="3" height="3" fill={accent} />

          <rect x="7" y="7" width="6" height="5" fill={primary} />
          <rect x="8" y="6" width="4" height="6" fill={primary} />
          <rect x="9" y="8" width="2" height="2" fill="#fff3c4" />
          <rect x="6" y="7" width="2" height="1" fill={shade} opacity="0.45" />
        </>
      );
    case 'compass':
      return (
        <>
          <rect x="6" y="2" width="8" height="2" fill={outline} />
          <rect x="4" y="4" width="12" height="2" fill={outline} />
          <rect x="2" y="6" width="16" height="8" fill={outline} />
          <rect x="4" y="14" width="12" height="2" fill={outline} />
          <rect x="6" y="16" width="8" height="2" fill={outline} />

          <rect x="6" y="4" width="8" height="12" fill={accent} />
          <rect x="4" y="6" width="12" height="8" fill={accent} />
          <rect x="6" y="6" width="8" height="8" fill={primary} />

          {/* Cardinal rose */}
          <rect x="9" y="4" width="2" height="12" fill={accent} />
          <rect x="4" y="9" width="12" height="2" fill={accent} />
          <rect x="8" y="8" width="4" height="4" fill="#fff3c4" />
          <rect x="9" y="9" width="2" height="2" fill={primary} />
        </>
      );
    case 'seal':
    default:
      return (
        <>
          <rect x="6" y="2" width="8" height="16" fill={outline} />
          <rect x="2" y="6" width="16" height="8" fill={outline} />
          <rect x="4" y="4" width="12" height="12" fill={outline} />

          <rect x="6" y="4" width="8" height="12" fill={accent} />
          <rect x="4" y="6" width="12" height="8" fill={accent} />
          <rect x="6" y="6" width="8" height="8" fill={primary} />

          <rect x="7" y="7" width="6" height="6" fill={shade} opacity="0.55" />
          <rect x="9" y="7" width="2" height="4" fill={accent} />
          <rect x="9" y="12" width="2" height="2" fill={accent} />
        </>
      );
  }
}

export const Badge3DCard: React.FC<Badge3DCardProps> = ({
  badge,
  selected = false,
  size = 'sm',
  onClick,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const statusMeta = STATUS_META[badge.status];
  const isLarge = size === 'lg';
  const emblemPx = isLarge ? 116 : 68;
  const depthCount = isLarge ? 6 : 4;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round(-ny * 24),
      ry: Math.round(nx * 28),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const Emblem = (
    <div
      className="dnd-badge-stage flex items-center justify-center shrink-0"
      style={{ width: emblemPx, height: emblemPx }}
      onPointerMove={handleMove}
      onPointerLeave={resetTilt}
    >
      <div
        className="dnd-badge-3d relative"
        style={{
          width: emblemPx,
          height: emblemPx,
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        {/* Back extrusion slices for real 3D pixel thickness */}
        {Array.from({ length: depthCount }).map((_, idx) => {
          const z = -(depthCount - idx) * (isLarge ? 2.4 : 2);
          const isRear = idx < 2;
          return (
            <svg
              key={idx}
              width={emblemPx}
              height={emblemPx}
              viewBox="0 0 20 20"
              shapeRendering="crispEdges"
              className="dnd-badge-layer pixelated"
              style={{
                transform: `translateZ(${z}px)`,
                filter: isRear ? 'brightness(0.42)' : 'brightness(0.68)',
              }}
              aria-hidden="true"
            >
              {renderShapePixels(
                badge.shape,
                badge.primaryColor,
                badge.accentColor,
                '#2b1507',
                '#1a0c04'
              )}
            </svg>
          );
        })}

        {/* Front crisp face */}
        <svg
          width={emblemPx}
          height={emblemPx}
          viewBox="0 0 20 20"
          shapeRendering="crispEdges"
          className="relative pixelated"
          style={{
            transform: 'translateZ(2px)',
            filter: 'drop-shadow(0 4px 0 rgba(20, 10, 4, 0.45))',
          }}
          aria-hidden="true"
        >
          {renderShapePixels(
            badge.shape,
            badge.primaryColor,
            badge.accentColor,
            '#2b1507',
            '#f8da9c'
          )}
        </svg>
      </div>
    </div>
  );

  if (isLarge) {
    return Emblem;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left flex flex-col items-center gap-2 p-3 cursor-pointer border-[3px] transition-colors ${
        selected
          ? 'bg-[#f4d291] border-[#7c1f1a]'
          : 'bg-[#dfaf63]/60 border-[#8f4c1e] hover:bg-[#ecbe75]/80 hover:border-[#633312]'
      }`}
      style={{
        boxShadow: selected
          ? 'inset 2px 2px 0 #fff1cb, 3px 3px 0 #633312'
          : 'inset 2px 2px 0 rgba(248, 218, 156, 0.55), 2px 2px 0 #633312',
      }}
      aria-pressed={selected}
    >
      {Emblem}
      <div className="w-full text-center min-w-0">
        <p className="dnd-pixel-text text-xs font-bold leading-tight text-[#2c1507] line-clamp-2">
          {badge.title}
        </p>
        <span
          className="inline-block mt-1.5 px-1.5 py-0.5 dnd-pixel-label text-[7px] tracking-wider border-2"
          style={{
            background: statusMeta.bg,
            color: statusMeta.fg,
            borderColor: statusMeta.border,
          }}
        >
          {statusMeta.label}
        </span>
      </div>
    </button>
  );
};
