import React, { useMemo, useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import type { CertificationBadge, ScreenOrigin } from '../types/portfolio';
import { Badge3DCard } from './Badge3DCard';
import { PixelScroll } from './PixelScroll';

type StatusFilter = 'all' | CertificationBadge['status'];

interface CertChestModalProps {
  certifications: CertificationBadge[];
  origin: ScreenOrigin;
  onClose: () => void;
}

function computeOriginOffset(origin: ScreenOrigin): React.CSSProperties {
  if (typeof window === 'undefined') return {};
  const dx = Math.round(origin.x - window.innerWidth / 2);
  const dy = Math.round(origin.y - window.innerHeight / 2);
  return {
    ['--dnd-dx' as string]: `${Math.max(-420, Math.min(420, dx))}px`,
    ['--dnd-dy' as string]: `${Math.max(-320, Math.min(320, dy))}px`,
  };
}

const FILTER_OPTIONS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All Badges' },
  { id: 'verified', label: 'Verified' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'planned', label: 'Planned' },
];

export const CertChestModal: React.FC<CertChestModalProps> = ({
  certifications,
  origin,
  onClose,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(certifications[0]?.id ?? '');

  const visible = useMemo(() => {
    if (filter === 'all') return certifications;
    return certifications.filter((b) => b.status === filter);
  }, [certifications, filter]);

  const activeBadge = useMemo(() => {
    return visible.find((b) => b.id === selectedId) ?? visible[0] ?? certifications[0] ?? null;
  }, [visible, selectedId, certifications]);

  const verifiedCount = certifications.filter((c) => c.status === 'verified').length;
  const plannedCount = certifications.filter((c) => c.status === 'planned').length;
  const chestStatusLine =
    verifiedCount > 0
      ? `TREASURE CHEST · ${verifiedCount} VERIFIED · ${certifications.length} SLOTS`
      : `TREASURE CHEST · ${plannedCount} PLANNED ${plannedCount === 1 ? 'SLOT' : 'SLOTS'}`;

  return (
    <div
      className="dnd-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/78 p-4 md:p-7"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="chest-modal-title"
    >
      <div
        className="dnd-scroll-enter w-full max-w-3xl max-h-[88vh]"
        style={computeOriginOffset(origin)}
        onClick={(e) => e.stopPropagation()}
      >
        <PixelScroll
          variant="vertical"
          className="w-full max-h-[88vh]"
          innerClassName="overflow-y-auto max-h-[calc(88vh-68px)] px-1 md:px-3 py-1 pr-2"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-3.5">
            <div>
              <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-1.5 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7c1f1a]" />
                <span>{chestStatusLine}</span>
              </p>
              <h2
                id="chest-modal-title"
                className="dnd-pixel-text text-2xl md:text-3xl font-bold text-[#2c1507] leading-tight"
              >
                Certifications & Badges
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="dnd-wax-seal cursor-pointer shrink-0"
              aria-label="Close certifications chest"
            >
              <svg width="12" height="12" viewBox="0 0 6 6" shapeRendering="crispEdges" aria-hidden="true">
                <rect x="0" y="0" width="2" height="2" fill="#f8da9c" />
                <rect x="4" y="0" width="2" height="2" fill="#f8da9c" />
                <rect x="2" y="2" width="2" height="2" fill="#f8da9c" />
                <rect x="0" y="4" width="2" height="2" fill="#f8da9c" />
                <rect x="4" y="4" width="2" height="2" fill="#f8da9c" />
              </svg>
            </button>
          </div>

          <div className="dnd-pixel-divider mb-4" aria-hidden="true" />

          {/* Status Filters */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`dnd-pixel-text px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                  filter === opt.id ? 'dnd-tab-active' : 'dnd-parch-btn'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Main Split: 3D Badge Grid + Selected Badge Spotlight */}
          <div className="grid md:grid-cols-[1.15fr_1fr] gap-4 items-center">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-3">
              {visible.map((badge, idx) => (
                <div
                  key={badge.id}
                  className={
                    visible.length % 2 === 1 && idx === visible.length - 1
                      ? 'col-span-2 sm:col-span-1 md:col-span-2'
                      : ''
                  }
                >
                  <Badge3DCard
                    badge={badge}
                    selected={activeBadge?.id === badge.id}
                    onClick={() => setSelectedId(badge.id)}
                  />
                </div>
              ))}
              {visible.length === 0 && (
                <p className="col-span-full dnd-pixel-body text-sm text-[#5e2d0e] py-6 text-center">
                  No badges match this filter inside the chest yet.
                </p>
              )}
            </div>

            {activeBadge && (
              <div
                className="border-[3px] border-[#633312] bg-[#f4d494] p-4 flex flex-col gap-3"
                style={{
                  boxShadow: 'inset 3px 3px 0 #fae8be, 3px 3px 0 #633312',
                }}
              >
                <div className="flex flex-col items-center py-2 bg-[#2b180e] border-[3px] border-[#4f260c]">
                  <Badge3DCard badge={activeBadge} size="lg" />
                  <span className="dnd-pixel-label text-[7px] text-[#e8c682] mt-1">
                    MOVE CURSOR TO INSPECT 3D BADGE
                  </span>
                </div>

                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#7c1f1a] mb-1">
                    {activeBadge.issuer} · {activeBadge.date}
                  </p>
                  <h3 className="dnd-pixel-text text-xl font-bold text-[#2c1507] leading-tight mb-2">
                    {activeBadge.title}
                  </h3>
                  <p className="dnd-pixel-body text-xs leading-relaxed text-[#3c1e0a]">
                    {activeBadge.summary}
                  </p>
                </div>

                <div className="dnd-pixel-rule" aria-hidden="true" />

                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Skills & Scope</p>
                  <p className="dnd-pixel-body text-xs font-semibold text-[#2c1507]">
                    {activeBadge.skills.join(' · ')}
                  </p>
                </div>

                {activeBadge.credentialUrl && (
                  <a
                    href={activeBadge.credentialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="dnd-ink-btn dnd-pixel-text inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold whitespace-nowrap mt-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Credential</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <p className="mt-4 pt-3 border-t-2 border-dashed border-[#8f4c1e] dnd-pixel-body text-[11px] text-[#5e2d0e]">
            These placeholder crests reserve space for planned AI / ML and Cloud certifications. Actual badge artwork and verification links will replace them once earned.
          </p>
        </PixelScroll>
      </div>
    </div>
  );
};
