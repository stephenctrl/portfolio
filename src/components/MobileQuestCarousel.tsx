import React from 'react';
import { X } from 'lucide-react';
import { ARCHETYPE_META, getArchetypeForRepo } from '../lib/miniatures';
import { resolveLocalPreviewPath, shouldDisplayPreviewImage } from '../lib/repoPreviews';
import type { ProjectRepo } from '../types/portfolio';

interface MobileQuestCarouselProps {
  projects: ProjectRepo[];
  onSelectRepo: (repo: ProjectRepo) => void;
  onClose: () => void;
}

export const MobileQuestCarousel: React.FC<MobileQuestCarouselProps> = ({
  projects,
  onSelectRepo,
  onClose,
}) => {
  return (
    <section
      aria-label="Browse projects"
      className="md:hidden w-[94vw] max-w-[460px] mb-2.5"
    >
      <div className="flex items-center justify-between px-2.5 py-1.5 mb-1.5 bg-[#21150e]/95 border border-[#b99352]/75">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#f2ca83]">
          Quests · {projects.length}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 font-mono text-[10px] text-[#e6d5b8] cursor-pointer"
          aria-label="Close quests carousel"
        >
          <X className="w-3.5 h-3.5" />
          <span>Hide</span>
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory [-webkit-overflow-scrolling:touch]">
        {projects.map((repo, idx) => {
          const archetype = getArchetypeForRepo(repo, idx);
          const meta = ARCHETYPE_META[archetype];
          const localPreview = shouldDisplayPreviewImage(repo)
            ? resolveLocalPreviewPath(repo)
            : null;
          const isLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));

          return (
            <button
              key={repo.name}
              type="button"
              onClick={() => onSelectRepo(repo)}
              className="snap-start shrink-0 w-[212px] text-left bg-[#21150e] border-2 border-[#b99352]/85 overflow-hidden cursor-pointer active:scale-[0.98] transition-transform"
              style={{ boxShadow: '3px 4px 0 rgba(10,6,3,0.75)' }}
            >
              <div className="aspect-[16/9] w-full bg-[#160f0a] border-b border-[#6e451e] overflow-hidden flex items-center justify-center">
                {localPreview ? (
                  <img
                    src={localPreview}
                    alt={`${repo.name} preview`}
                    className="w-full h-full object-cover object-top"
                    decoding="async"
                  />
                ) : (
                  <div className="w-full h-full p-2.5 flex flex-col justify-between bg-[#241710]">
                    <span
                      className="inline-block w-2 h-2 border border-[#f5dfb0]/50"
                      style={{ background: meta.colorHex }}
                      aria-hidden="true"
                    />
                    <p className="dnd-pixel-text text-base font-bold text-[#faf0da] leading-tight truncate">
                      {repo.name}
                    </p>
                    <p className="font-mono text-[8px] uppercase text-[#b99352]">
                      PREVIEW SOON
                    </p>
                  </div>
                )}
              </div>
              <div className="px-2.5 py-1.5 bg-[#f0cf91] text-[#2c1507]">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="dnd-pixel-text text-sm font-bold truncate">{repo.name}</span>
                  {isLive && (
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full bg-[#15803d] shrink-0"
                      aria-label="Live site"
                    />
                  )}
                </div>
                <p className="font-mono text-[8.5px] font-semibold uppercase text-[#5e2d0e] truncate">
                  {repo.language || 'Source'} · Tap to view
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
