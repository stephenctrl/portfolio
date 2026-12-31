import React, { useEffect } from 'react';
import { ExternalLink, Globe, X } from 'lucide-react';
import { ARCHETYPE_META, getArchetypeForRepo } from '../lib/miniatures';
import { resolveLocalPreviewPath, shouldDisplayPreviewImage } from '../lib/repoPreviews';
import type { ProjectRepo } from '../types/portfolio';

interface DesktopQuestDrawerProps {
  projects: ProjectRepo[];
  onInspectRepo: (repo: ProjectRepo) => void;
  onClose: () => void;
}

export const DesktopQuestDrawer: React.FC<DesktopQuestDrawerProps> = ({
  projects,
  onInspectRepo,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside
      aria-label="Quest Board project drawer"
      className="hidden md:flex flex-col fixed top-0 left-0 bottom-0 z-30 w-[396px] max-w-[92vw] bg-[#1e1510]/97 border-r-[3px] border-[#d8ae56] text-[#faf0d8]"
      style={{
        boxShadow: '12px 0 32px rgba(6, 3, 2, 0.65)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b-2 border-[#6e5028]/85 bg-[#281b13] shrink-0">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#f2ca83]">
            Quest Board
          </p>
          <h2 className="dnd-pixel-text text-xl font-bold text-[#fff4d4] leading-tight">
            {projects.length} Public Projects
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quest board drawer"
          className="inline-flex items-center justify-center w-8 h-8 text-[#e8d6ad] hover:text-[#ffffff] hover:bg-[#3a281d] cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Project List */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
        {projects.map((repo, idx) => {
          const archetype = getArchetypeForRepo(repo, idx);
          const meta = ARCHETYPE_META[archetype];
          const localPreview = shouldDisplayPreviewImage(repo)
            ? resolveLocalPreviewPath(repo)
            : null;
          const liveUrl =
            repo.homepage && /^https?:\/\//i.test(repo.homepage) ? repo.homepage : null;

          return (
            <article
              key={repo.name}
              className="bg-[#271b13] border border-[#8a6835]/85 overflow-hidden hover:border-[#d8ae56] transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInspectRepo(repo);
                }}
                className="block w-full text-left cursor-pointer group"
              >
                <div className="aspect-[16/9] w-full bg-[#150e0a] border-b border-[#6e451e] overflow-hidden flex items-center justify-center">
                  {localPreview ? (
                    <img
                      src={localPreview}
                      alt={`${repo.name} preview`}
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-200"
                      decoding="async"
                    />
                  ) : (
                    <div className="w-full h-full p-3 flex flex-col justify-between bg-[#22160f]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#f2ca83]">
                          <span
                            className="inline-block w-2 h-2 border border-[#f5dfb0]/55"
                            style={{ background: meta.colorHex }}
                            aria-hidden="true"
                          />
                          {meta.label}
                        </span>
                        <span className="font-mono text-[9px] text-[#cbb38a] uppercase">
                          {repo.language || 'Source'}
                        </span>
                      </div>
                      <p className="dnd-pixel-text text-xl font-bold text-[#faf0da] leading-tight truncate">
                        {repo.name}
                      </p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-[#b99352]">
                        Preview soon
                      </p>
                    </div>
                  )}
                </div>

                <div className="px-3 pt-2.5 pb-1.5">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <h3 className="dnd-pixel-text text-lg font-bold text-[#ffe899] group-hover:text-[#ffffff] truncate">
                      {repo.name}
                    </h3>
                    <span className="font-mono text-[10px] uppercase text-[#cfb589] shrink-0">
                      {repo.language || 'Source'}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] leading-snug text-[#e2cfa9] line-clamp-2">
                    {repo.description || 'Open repository archive on GitHub.'}
                  </p>
                </div>
              </button>

              <div className="flex items-center justify-between gap-2 px-3 py-2 mt-1 border-t border-[#5d4221]/60 bg-[#21160f]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInspectRepo(repo);
                  }}
                  className="font-mono text-[10.5px] font-semibold text-[#9ee85a] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Inspect Card
                </button>
                <div className="flex items-center gap-3">
                  <a
                    href={repo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#e5d2ac] hover:text-[#ffffff] whitespace-nowrap"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    <span>GitHub</span>
                  </a>
                  {liveUrl && (
                    <a
                      href={liveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#ffe899] hover:text-[#ffffff] whitespace-nowrap"
                    >
                      <Globe className="w-3 h-3" aria-hidden="true" />
                      <span>Live</span>
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </aside>
  );
};
