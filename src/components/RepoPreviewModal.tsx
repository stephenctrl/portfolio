import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Star,
} from 'lucide-react';
import { ARCHETYPE_META } from '../lib/miniatures';
import type { PieceArchetype, ProjectRepo, ScreenOrigin } from '../types/portfolio';
import { PixelScroll } from './PixelScroll';

type PreviewTab = 'card' | 'live' | 'readme';

interface RepoPreviewModalProps {
  repo: ProjectRepo;
  archetype: PieceArchetype;
  origin: ScreenOrigin;
  repoIndex: number;
  totalRepos: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatSize(kb?: number): string {
  if (!kb || kb <= 0) return '—';
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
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

function stripMarkdownNoise(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`{3}[\s\S]*?`{3}/g, (block) => block.replace(/`{3}\w*/g, '').trim())
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const RepoPreviewModal: React.FC<RepoPreviewModalProps> = ({
  repo,
  archetype,
  origin,
  repoIndex,
  totalRepos,
  onPrev,
  onNext,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('card');
  const [ogFailed, setOgFailed] = useState(false);
  const [readmeState, setReadmeState] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    text: string;
  }>({ status: 'idle', text: '' });

  const meta = ARCHETYPE_META[archetype];
  const ogUrl = `https://opengraph.githubassets.com/1/stephenctrl/${encodeURIComponent(repo.name)}`;
  const hasLive = Boolean(repo.homepage && /^https?:\/\//i.test(repo.homepage));

  useEffect(() => {
    setActiveTab('card');
    setOgFailed(false);
    setReadmeState({ status: 'idle', text: '' });
  }, [repo.name]);

  useEffect(() => {
    if (activeTab !== 'readme' || readmeState.status !== 'idle') return;
    const controller = new AbortController();
    const branch = repo.default_branch || 'main';
    setReadmeState({ status: 'loading', text: '' });
    fetch(
      `https://raw.githubusercontent.com/stephenctrl/${encodeURIComponent(repo.name)}/${encodeURIComponent(branch)}/README.md`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('not-found'))))
      .then((raw) => {
        const clean = stripMarkdownNoise(raw);
        setReadmeState({
          status: 'ready',
          text: clean.slice(0, 3200) + (clean.length > 3200 ? '\n\n… (View full README on GitHub)' : ''),
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setReadmeState({
          status: 'error',
          text: 'README preview is unavailable right now. Open the repository on GitHub to read the full chronicle.',
        });
      });
    return () => controller.abort();
  }, [activeTab, readmeState.status, repo.name, repo.default_branch]);

  return (
    <div
      className="dnd-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/78 p-4 md:p-7"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="repo-modal-title"
    >
      <div
        key={repo.name}
        className="dnd-scroll-enter w-full max-w-3xl max-h-[90vh]"
        style={computeOriginOffset(origin)}
        onClick={(e) => e.stopPropagation()}
      >
        <PixelScroll
          variant="vertical"
          className="w-full max-h-[90vh]"
          innerClassName="overflow-y-auto max-h-[calc(90vh-68px)] px-1 md:px-3 py-1 pr-2"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span
                  className="inline-block w-2.5 h-2.5 border-2 border-[#2c1507] shrink-0"
                  style={{ background: meta.colorHex }}
                  aria-hidden="true"
                />
                <p className="dnd-pixel-label text-[9px] text-[#7c1f1a]">
                  {meta.label}
                  {repo.language ? ` · ${repo.language}` : ''}
                </p>
                <span className="dnd-pixel-label text-[8px] text-[#5e2d0e]">
                  QUEST {repoIndex + 1}/{totalRepos}
                </span>
              </div>
              <h2
                id="repo-modal-title"
                className="dnd-pixel-text text-2xl md:text-3xl font-bold text-[#2c1507] break-words leading-tight"
              >
                {repo.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="dnd-wax-seal cursor-pointer shrink-0"
              aria-label="Close repository scroll"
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

          {/* Preview Viewport Switcher */}
          <div className="space-y-3 mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('card')}
                  className={`dnd-pixel-text inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    activeTab === 'card' ? 'dnd-tab-active' : 'dnd-parch-btn'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Preview Card</span>
                </button>
                {hasLive && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    className={`dnd-pixel-text inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                      activeTab === 'live' ? 'dnd-tab-active' : 'dnd-parch-btn'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Live Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('readme')}
                  className={`dnd-pixel-text inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    activeTab === 'readme' ? 'dnd-tab-active' : 'dnd-parch-btn'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>README.md</span>
                </button>
              </div>
              {hasLive && activeTab === 'live' && (
                <a
                  href={repo.homepage || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="dnd-pixel-label text-[8px] text-[#7c1f1a] hover:underline whitespace-nowrap"
                >
                  OPEN FULL SITE ↗
                </a>
              )}
            </div>

            {/* Framed Preview Stage */}
            <div
              className="border-[3px] border-[#4f260c] bg-[#1e130c] overflow-hidden"
              style={{ boxShadow: 'inset 0 0 0 2px #8f4c1e, 3px 3px 0 #633312' }}
            >
              {activeTab === 'card' && (
                <div className="relative aspect-[16/9] max-h-[290px] w-full flex items-center justify-center bg-[#1c130d]">
                  {!ogFailed ? (
                    <img
                      src={ogUrl}
                      alt={`${repo.name} GitHub preview card`}
                      className="w-full h-full object-cover"
                      onError={() => setOgFailed(true)}
                    />
                  ) : (
                    <div className="w-full h-full p-6 flex flex-col justify-between bg-[#24160e] text-[#f5dfb0]">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="dnd-pixel-label text-[9px] px-2 py-1 border-2 border-[#f5dfb0]/40"
                          style={{ background: meta.colorHex, color: '#1b0f06' }}
                        >
                          {meta.label}
                        </span>
                        <span className="dnd-pixel-label text-[9px] text-[#d9a45b]">
                          {repo.language || 'SOURCE'}
                        </span>
                      </div>
                      <div>
                        <p className="dnd-pixel-text text-2xl md:text-3xl font-bold text-[#fae8be] mb-2">
                          {repo.name}
                        </p>
                        <p className="dnd-pixel-body text-xs md:text-sm text-[#e8cf9b] line-clamp-2 max-w-xl">
                          {repo.description || 'Repository artifact stored on GitHub.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 dnd-pixel-label text-[8px] text-[#d9a45b]">
                        <span>STARS {repo.stars ?? 0}</span>
                        <span>FORKS {repo.forks ?? 0}</span>
                        <span>{formatSize(repo.size_kb)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'live' && hasLive && repo.homepage && (
                <div className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#2d1a0f] border-b-2 border-[#5e2d0e]">
                    <span className="font-mono text-[10px] text-[#e8c682] truncate">
                      {repo.homepage}
                    </span>
                    <span className="dnd-pixel-label text-[7px] text-[#c99552] whitespace-nowrap shrink-0">
                      SANDBOXED
                    </span>
                  </div>
                  <iframe
                    src={repo.homepage}
                    title={`${repo.name} live preview`}
                    className="w-full h-[290px] bg-white border-0"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    loading="lazy"
                  />
                  <p className="px-3 py-1.5 bg-[#24160e] text-[10px] font-mono text-[#c99f65]">
                    If the preview stays blank due to site framing rules, click Live Site below.
                  </p>
                </div>
              )}

              {activeTab === 'readme' && (
                <div className="h-[260px] overflow-y-auto p-4 bg-[#f2cf8d] text-[#2c1507]">
                  {readmeState.status === 'loading' && (
                    <p className="dnd-pixel-label text-[9px] text-[#7c1f1a]">
                      Unrolling README chronicle...
                    </p>
                  )}
                  {(readmeState.status === 'ready' || readmeState.status === 'error') && (
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#2c1507]">
                      {readmeState.text}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <p className="dnd-pixel-body text-[15px] leading-relaxed text-[#2c1507] mb-4">
            {repo.description || 'No chronicle description has been inscribed on GitHub yet.'}
          </p>

          <div className="dnd-pixel-rule mb-4" aria-hidden="true" />

          {/* Ledger Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3.5 py-1 mb-4">
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Language</p>
              <p className="dnd-pixel-text text-sm font-bold text-[#2c1507]">
                {repo.language || 'Not set'}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Stars / Forks</p>
              <p className="text-xs font-mono tabular-nums font-bold text-[#2c1507] inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#8f4c1e] fill-[#dc994b]" />
                  {repo.stars ?? 0}
                </span>
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="w-3.5 h-3.5 text-[#7c1f1a]" />
                  {repo.forks ?? 0}
                </span>
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Watchers</p>
              <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                {repo.watchers ?? 0}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Issues</p>
              <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                {repo.open_issues ?? 0}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Inscribed</p>
              <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                {formatDate(repo.created_at)}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Updated</p>
              <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                {formatDate(repo.updated_at || repo.created_at)}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Size</p>
              <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                {formatSize(repo.size_kb)}
              </p>
            </div>
            <div>
              <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Branch / License</p>
              <p className="text-xs font-mono font-semibold text-[#2c1507] truncate">
                {repo.default_branch || 'main'} · {repo.license || 'None'}
              </p>
            </div>
          </div>

          {repo.topics && repo.topics.length > 0 && (
            <>
              <div className="dnd-pixel-rule mb-3" aria-hidden="true" />
              <div className="mb-4">
                <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Runes & Topics</p>
                <p className="dnd-pixel-body text-xs font-semibold text-[#3c1e0a]">
                  {repo.topics.join(' · ')}
                </p>
              </div>
            </>
          )}

          {/* Actions & Quest Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-dashed border-[#8f4c1e]">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={repo.url}
                target="_blank"
                rel="noreferrer"
                className="dnd-ink-btn dnd-pixel-text inline-flex items-center gap-2 px-4 py-2 text-sm font-bold whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open on GitHub</span>
              </a>
              {hasLive && repo.homepage && (
                <a
                  href={repo.homepage}
                  target="_blank"
                  rel="noreferrer"
                  className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-2 px-4 py-2 text-sm font-bold whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-[#7c1f1a]" />
                  <span>Live Site</span>
                </a>
              )}
            </div>

            {totalRepos > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                  aria-label="Inspect previous quest miniature"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev Quest</span>
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                  aria-label="Inspect next quest miniature"
                >
                  <span>Next Quest</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </PixelScroll>
      </div>
    </div>
  );
};
