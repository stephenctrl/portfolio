import React, { useEffect, useState } from 'react';
import { ARCHETYPE_META } from '../lib/miniatures';
import {
  getPreviewSourceLabel,
  resolveLocalPreviewPath,
  shouldDisplayPreviewImage,
} from '../lib/repoPreviews';
import type { PieceArchetype, ProjectRepo } from '../types/portfolio';

interface RepoHoverCardProps {
  repo: ProjectRepo;
  archetype: PieceArchetype;
}

export const RepoHoverCard: React.FC<RepoHoverCardProps> = ({ repo, archetype }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showRealPreview = shouldDisplayPreviewImage(repo) && !imgFailed;
  const localPreview = showRealPreview ? resolveLocalPreviewPath(repo) : null;
  const sourceLabel = getPreviewSourceLabel(repo.preview_source);
  const meta = ARCHETYPE_META[archetype];
  const isLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));

  useEffect(() => {
    setImgFailed(false);
  }, [repo.name, repo.preview_image]);

  return (
    <div
      className="w-[272px] bg-[#21150e] border-2 border-[#b99352] overflow-hidden text-[#f6e8ca]"
      style={{
        boxShadow: 'inset 0 0 0 1px rgba(248,218,156,0.28), 4px 6px 0 rgba(10,6,3,0.82)',
      }}
      data-testid="repo-hover-card"
    >
      {/* Fixed 16:9 preview stage (real capture/file when available, crisp styled fallback otherwise) */}
      <div className="relative aspect-[16/9] w-full border-b-2 border-[#6e451e] overflow-hidden flex items-center justify-center bg-[#18100b]">
        {localPreview ? (
          <img
            src={localPreview}
            alt={`${repo.name} preview`}
            className="w-full h-full object-cover object-top block"
            decoding="async"
            fetchPriority="high"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-full h-full p-3.5 flex flex-col justify-between bg-[#22160f]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[8px] font-bold uppercase tracking-wider text-[#f2ca83]">
                <span
                  className="inline-block w-2 h-2 border border-[#f5dfb0]/60 shrink-0"
                  style={{ background: meta.colorHex }}
                  aria-hidden="true"
                />
                {meta.label}
              </span>
              <span className="font-mono text-[8px] font-semibold uppercase tracking-wider text-[#c8b28d]">
                {repo.language || 'CODE'}
              </span>
            </div>
            <div>
              <p className="dnd-pixel-text text-xl font-bold text-[#faf0da] leading-tight truncate mb-1">
                {repo.name}
              </p>
              <p className="font-mono text-[9.5px] leading-snug text-[#d8c4a2] line-clamp-2">
                {repo.description || 'Repository archive on GitHub.'}
              </p>
            </div>
            <div className="flex items-center justify-between font-mono text-[7.5px] uppercase tracking-wider text-[#b99352]">
              <span>PREVIEW COMING SOON</span>
              <span>{repo.license || 'GITHUB'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Crisp parchment nameplate footer */}
      <div className="px-3 py-2 bg-[#f0cf91] text-[#2c1507]">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="inline-block w-2 h-2 border border-[#2c1507] shrink-0"
              style={{ background: meta.colorHex }}
              aria-hidden="true"
            />
            <span className="dnd-pixel-text text-[15px] font-bold leading-none truncate">
              {repo.name}
            </span>
            {isLive && (
              <span
                className="inline-block w-1.5 h-1.5 rounded-full bg-[#15803d] shrink-0"
                title="Live site available"
              />
            )}
          </div>
          {repo.language && (
            <span className="font-mono text-[9px] font-semibold text-[#5e2d0e] uppercase shrink-0">
              {repo.language}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[8px] font-semibold tracking-[0.06em] uppercase text-[#6e3412]">
            Click for 3D quest card
          </p>
          <span className="font-mono text-[7px] font-bold tracking-[0.05em] uppercase text-[#7c1f1a] shrink-0">
            {localPreview ? sourceLabel : 'SOURCE'}
          </span>
        </div>
      </div>
    </div>
  );
};
