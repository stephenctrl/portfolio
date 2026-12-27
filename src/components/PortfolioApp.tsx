import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GitBranch,
  Globe,
  RotateCcw,
  ScrollText,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PROFILE } from '../data/profile';
import { ARCHETYPE_META } from '../lib/miniatures';
import { dndAudio } from '../lib/dndAudio';
import type { CameraPreset, PieceArchetype, ProjectRepo } from '../types/portfolio';
import {
  DnDBoardCanvas,
  type HeldPieceInfo,
  type HoverInfo,
} from './DnDBoardCanvas';
import { PixelScroll } from './PixelScroll';

interface PortfolioAppProps {
  initialProjects: ProjectRepo[];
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

function hasDescription(repo: Pick<ProjectRepo, 'description'>): boolean {
  return typeof repo.description === 'string' && repo.description.trim().length > 0;
}

export const PortfolioApp: React.FC<PortfolioAppProps> = ({ initialProjects }) => {
  const [projects, setProjects] = useState<ProjectRepo[]>(() =>
    initialProjects.filter(hasDescription)
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('board');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [resetLayoutTrigger, setResetLayoutTrigger] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const [heldPiece, setHeldPiece] = useState<HeldPieceInfo | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<{
    repo: ProjectRepo;
    archetype: PieceArchetype;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Opportunistically refresh public GitHub repositories with graceful fallback to bundled projects.json
  useEffect(() => {
    const controller = new AbortController();
    fetch('https://api.github.com/users/stephenctrl/repos?sort=pushed&per_page=30', {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!Array.isArray(data)) return;
        const fresh: ProjectRepo[] = data
          .filter(
            (r) =>
              r &&
              !r.fork &&
              typeof r.description === 'string' &&
              r.description.trim().length > 0
          )
          .slice(0, 12)
          .map((r) => ({
            name: String(r.name),
            description: r.description.trim(),
            url: String(r.html_url),
            homepage: r.homepage || null,
            created_at: String(r.created_at),
            updated_at: String(r.pushed_at || r.updated_at),
            language: r.language || null,
            topics: Array.isArray(r.topics) ? r.topics : [],
            stars: Number(r.stargazers_count) || 0,
            forks: Number(r.forks_count) || 0,
            watchers: Number(r.watchers_count) || 0,
            open_issues: Number(r.open_issues_count) || 0,
            default_branch: r.default_branch || 'main',
            license: r.license?.spdx_id || null,
            size_kb: Number(r.size) || 0,
            archived: Boolean(r.archived),
          }));
        if (fresh.length > 0) {
          setProjects(fresh);
        }
      })
      .catch(() => {
        // Keep bundled projects.json snapshot when offline or rate-limited
      });
    return () => controller.abort();
  }, []);

  // Keyboard shortcuts: H collapses dock, Escape closes active modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedRepo(null);
        setSheetOpen(false);
      } else if (
        (e.key === 'h' || e.key === 'H') &&
        !selectedRepo &&
        !sheetOpen &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRepo, sheetOpen]);

  const handleSelectPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetTrigger((n) => n + 1);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      dndAudio.enabled = next;
      return next;
    });
  }, []);

  const handleSelectRepo = useCallback((repo: ProjectRepo, archetype: PieceArchetype) => {
    setSheetOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setSelectedRepo({ repo, archetype });
  }, []);

  const handleOpenSheet = useCallback(() => {
    setSelectedRepo(null);
    setHoverInfo(null);
    setHeldPiece(null);
    setSheetOpen(true);
  }, []);

  // Clamp lifted overview card inside viewport edges
  const liftedCardStyle = (() => {
    if (!heldPiece) return undefined;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const cardW = 328;
    const left = Math.min(Math.max(16, heldPiece.screenX - cardW / 2), vw - cardW - 16);
    const top = Math.max(18, heldPiece.screenY - 178);
    return {
      transform: `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`,
      width: `${cardW}px`,
    };
  })();

  const hoverStyle = (() => {
    if (!hoverInfo || heldPiece || selectedRepo || sheetOpen) return undefined;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const left = Math.min(Math.max(16, hoverInfo.screenX + 16), vw - 310);
    const top = Math.max(16, hoverInfo.screenY + 18);
    return {
      transform: `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`,
    };
  })();

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#130e0b] text-[#f0e4cc]">
      {/* Dedicated Full-Viewport 3D Tabletop Canvas */}
      <DnDBoardCanvas
        projects={projects}
        profile={PROFILE}
        cameraPreset={cameraPreset}
        presetTrigger={presetTrigger}
        resetLayoutTrigger={resetLayoutTrigger}
        onSelectRepo={handleSelectRepo}
        onOpenSheet={handleOpenSheet}
        onHoldUpdate={setHeldPiece}
        onHoverUpdate={setHoverInfo}
        onContextLost={setContextLost}
      />

      {/* Minimal Top-Left Guild Scroll Nameplate */}
      <header className="pointer-events-none fixed top-5 left-5 sm:left-6 z-20 max-w-[calc(100vw-2.5rem)]">
        <PixelScroll
          variant="horizontal"
          style={{ padding: '24px 36px' }}
          innerClassName="flex flex-col gap-1.5"
        >
          <h1 className="dnd-pixel-text text-2xl md:text-[26px] font-bold tracking-wide text-[#241004] whitespace-nowrap leading-none">
            {PROFILE.name}
          </h1>
          <p className="dnd-pixel-text text-[12px] sm:text-[13px] font-semibold tracking-[0.04em] uppercase text-[#5c280a] sm:whitespace-nowrap leading-snug">
            {PROFILE.classLabel} · {projects.length} {projects.length === 1 ? 'QUEST' : 'QUESTS'}
          </p>
        </PixelScroll>
      </header>

      {/* WebGL Context Lost Parchment Notice */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#140d09]/88 p-6 text-center">
          <PixelScroll variant="vertical" className="max-w-md w-full" innerClassName="px-2 py-2">
            <h2 className="dnd-pixel-text text-xl font-bold text-[#7c1f1a] mb-2">
              Tabletop Scroll Paused
            </h2>
            <p className="dnd-pixel-body text-sm text-[#3c1e0a] mb-5">
              Your browser paused the 3D scene. You can still inspect the character record or reload the tavern.
            </p>
            <button
              type="button"
              onClick={handleOpenSheet}
              className="dnd-ink-btn dnd-pixel-text px-5 py-2 text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              Open Character Sheet
            </button>
          </PixelScroll>
        </div>
      )}

      {/* Quiet Parchment Hover Note-Slip */}
      {hoverInfo && !heldPiece && !selectedRepo && !sheetOpen && (
        <div
          className="pointer-events-none fixed top-0 left-0 z-20 max-w-[320px]"
          style={hoverStyle}
        >
          <PixelScroll
            variant="sheet"
            style={{ padding: '12px 16px' }}
            innerClassName="dnd-pixel-label text-[9px] leading-snug text-[#2c1507] flex items-center gap-2"
          >
            <span
              className="inline-block w-2 h-2 bg-[#8c231b] border border-[#4a140c] shrink-0"
              aria-hidden="true"
            />
            <span>{hoverInfo.label}</span>
          </PixelScroll>
        </div>
      )}

      {/* Lifted Miniature Unrolled Field Scroll (shown while holding/dragging a piece) */}
      {heldPiece && !selectedRepo && !sheetOpen && (
        <div
          className="pointer-events-none fixed top-0 left-0 z-30"
          style={liftedCardStyle}
        >
          <PixelScroll variant="vertical" style={{ padding: '26px 30px' }}>
            <div className="flex items-baseline justify-between gap-3 mb-1">
              <span className="dnd-pixel-label text-[9px] text-[#7c1f1a]">
                {ARCHETYPE_META[heldPiece.archetype].label}
              </span>
              <span className="dnd-pixel-label text-[9px] tabular-nums text-[#5e2d0e]">
                {new Date(heldPiece.repo.created_at).getFullYear()}
              </span>
            </div>
            <h2 className="dnd-pixel-text text-lg font-bold text-[#2c1507] truncate mb-1">
              {heldPiece.repo.name}
            </h2>
            <div className="dnd-pixel-rule mb-2" aria-hidden="true" />
            <p className="dnd-pixel-body text-xs leading-relaxed text-[#3c1e0a] line-clamp-3 mb-2">
              {heldPiece.repo.description || 'Quest record on GitHub. Release and click to unroll full scroll.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 dnd-pixel-label text-[9px] text-[#5e2d0e]">
              <span>{heldPiece.repo.language || 'REPO'}</span>
              <span aria-hidden="true">·</span>
              <span>{formatSize(heldPiece.repo.size_kb)}</span>
              {heldPiece.repo.license && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{heldPiece.repo.license}</span>
                </>
              )}
            </div>
            <p className="mt-2 pt-1.5 border-t-2 border-dashed border-[#8f4c1e] dnd-pixel-label text-[8px] text-[#5e2d0e]">
              RELEASE ON RELIEF MAP TO PLACE
            </p>
          </PixelScroll>
        </div>
      )}

      {/* Collapsible Bottom Horizontal Scroll Banner Dock */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[94vw]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className={`dnd-ribbon-tab dnd-pixel-label inline-flex items-center gap-1.5 px-3.5 py-1 text-[9px] tracking-wider cursor-pointer whitespace-nowrap shrink-0 relative z-10 ${
            dockCollapsed ? '' : '-mb-[11px]'
          }`}
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{dockCollapsed ? 'UNROLL SCROLL' : 'ROLL UP'}</span>
        </button>

        {!dockCollapsed && (
          <PixelScroll
            variant="horizontal"
            style={{ padding: '22px 34px' }}
            innerClassName="flex flex-wrap items-center justify-center gap-1.5"
          >
            <div className="flex items-center gap-1 pr-2 border-r-2 border-dashed border-[#8f4c1e]">
              {(
                [
                  { id: 'board', label: 'Board View' },
                  { id: 'sheet', label: 'Stat Sheet' },
                  { id: 'overview', label: 'Overview' },
                ] as Array<{ id: CameraPreset; label: string }>
              ).map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => handleSelectPreset(view.id)}
                  className={`dnd-pixel-text px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    cameraPreset === view.id ? 'dnd-tab-active' : 'dnd-tab-idle'
                  }`}
                >
                  {view.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleOpenSheet}
              className="dnd-tab-idle dnd-pixel-text inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ScrollText className="w-3.5 h-3.5 text-[#7c1f1a]" />
              <span>Character Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => setResetLayoutTrigger((n) => n + 1)}
              className="dnd-tab-idle dnd-pixel-text inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#5e2d0e]" />
              <span>Reset Board</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className="dnd-tab-idle inline-flex items-center gap-1 px-2 py-1 text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundEnabled ? 'Sound on' : 'Sound muted'}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#3c1e0a]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#7c1f1a]" />
              )}
            </button>

            <span className="hidden lg:inline-block pl-2 border-l-2 border-dashed border-[#8f4c1e] dnd-pixel-label text-[8px] text-[#5e2d0e] whitespace-nowrap">
              HOLD: LIFT · CLICK: INSPECT
            </span>
          </PixelScroll>
        )}
      </div>

      {/* Full Repository Quest Dossier Scroll Modal */}
      {selectedRepo && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/78 p-7"
          onClick={() => setSelectedRepo(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="repo-modal-title"
        >
          <PixelScroll
            variant="vertical"
            className="w-full max-w-xl max-h-[88vh]"
            innerClassName="overflow-y-auto max-h-[calc(88vh-68px)] px-2 md:px-4 py-1 pr-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4">
              <div className="min-w-0">
                <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-1.5">
                  {ARCHETYPE_META[selectedRepo.archetype].label}
                  {selectedRepo.repo.language ? ` · ${selectedRepo.repo.language}` : ''}
                </p>
                <h2
                  id="repo-modal-title"
                  className="dnd-pixel-text text-2xl md:text-3xl font-bold text-[#2c1507] break-words leading-tight"
                >
                  {selectedRepo.repo.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRepo(null)}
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

            <div className="dnd-pixel-divider mb-5" aria-hidden="true" />

            <div className="space-y-5">
              <p className="dnd-pixel-body text-[15px] leading-relaxed text-[#2c1507]">
                {selectedRepo.repo.description ||
                  'No chronicle description has been inscribed on GitHub yet.'}
              </p>

              <div className="dnd-pixel-rule" aria-hidden="true" />

              {/* Ledger-Ruled Repository Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4 py-1">
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Language</p>
                  <p className="dnd-pixel-text text-sm font-bold text-[#2c1507]">
                    {selectedRepo.repo.language || 'Not set'}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Inscribed</p>
                  <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                    {formatDate(selectedRepo.repo.created_at)}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Updated</p>
                  <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                    {formatDate(selectedRepo.repo.updated_at || selectedRepo.repo.created_at)}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Stars</p>
                  <p className="text-xs font-mono tabular-nums font-bold text-[#2c1507] inline-flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-[#8f4c1e] fill-[#dc994b]" />
                    {selectedRepo.repo.stars ?? 0}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Forks</p>
                  <p className="text-xs font-mono tabular-nums font-bold text-[#2c1507] inline-flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-[#7c1f1a]" />
                    {selectedRepo.repo.forks ?? 0}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Size</p>
                  <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                    {formatSize(selectedRepo.repo.size_kb)}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Branch</p>
                  <p className="text-xs font-mono font-semibold text-[#2c1507]">
                    {selectedRepo.repo.default_branch || 'main'}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">License</p>
                  <p className="text-xs font-mono font-semibold text-[#2c1507]">
                    {selectedRepo.repo.license || 'None'}
                  </p>
                </div>
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">Issues</p>
                  <p className="text-xs font-mono tabular-nums font-semibold text-[#2c1507]">
                    {selectedRepo.repo.open_issues ?? 0}
                  </p>
                </div>
              </div>

              <div className="dnd-pixel-rule" aria-hidden="true" />

              {selectedRepo.repo.topics && selectedRepo.repo.topics.length > 0 && (
                <div>
                  <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">
                    Runes & Topics
                  </p>
                  <p className="dnd-pixel-body text-xs font-medium text-[#3c1e0a]">
                    {selectedRepo.repo.topics.join(' · ')}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={selectedRepo.repo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="dnd-ink-btn dnd-pixel-text inline-flex items-center gap-2 px-4 py-2 text-sm font-bold whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open on GitHub</span>
                </a>
                {selectedRepo.repo.homepage && (
                  <a
                    href={selectedRepo.repo.homepage}
                    target="_blank"
                    rel="noreferrer"
                    className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-2 px-4 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#7c1f1a]" />
                    <span>Live Site</span>
                  </a>
                )}
              </div>
            </div>
          </PixelScroll>
        </div>
      )}

      {/* Full Character Record Scroll Modal */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/80 p-5 md:p-7"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheet-modal-title"
        >
          <PixelScroll
            variant="vertical"
            className="w-full max-w-3xl max-h-[88vh]"
            innerClassName="overflow-y-auto max-h-[calc(88vh-68px)] px-2 md:px-4 py-1 pr-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4">
              <div>
                <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-1.5">
                  CHARACTER RECORD · {PROFILE.availability}
                </p>
                <h2
                  id="sheet-modal-title"
                  className="dnd-pixel-text text-3xl md:text-4xl font-bold text-[#2c1507] leading-tight"
                >
                  {PROFILE.fullName}
                </h2>
                <p className="dnd-pixel-label text-[9px] text-[#5e2d0e] mt-1.5">
                  {PROFILE.title} · {PROFILE.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="dnd-wax-seal cursor-pointer shrink-0"
                aria-label="Close character sheet scroll"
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

            <div className="dnd-pixel-divider mb-6" aria-hidden="true" />

            <div className="space-y-6">
              {/* Bio & Focus */}
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <h3 className="dnd-pixel-text text-lg font-bold tracking-wide text-[#7c1f1a] mb-2 dnd-heading-underline pb-1">
                    Background
                  </h3>
                  <p className="dnd-pixel-body text-[14px] leading-relaxed text-[#2c1507]">
                    {PROFILE.bio}
                  </p>
                </div>
                <div>
                  <h3 className="dnd-pixel-text text-lg font-bold tracking-wide text-[#7c1f1a] mb-2 dnd-heading-underline pb-1">
                    Current Focus
                  </h3>
                  <p className="dnd-pixel-body text-[14px] leading-relaxed text-[#2c1507]">
                    {PROFILE.focus}
                  </p>
                </div>
              </div>

              {/* Skills Ledger */}
              <div>
                <h3 className="dnd-pixel-text text-lg font-bold tracking-wide text-[#7c1f1a] mb-3">
                  Skills & Proficiencies
                </h3>
                <div className="grid sm:grid-cols-3 gap-4 py-1">
                  {PROFILE.skillGroups.map((group) => (
                    <PixelScroll
                      key={group.category}
                      variant="card"
                      shadow={false}
                    >
                      <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-2">
                        {group.category}
                      </p>
                      <p className="dnd-pixel-body text-xs font-semibold leading-relaxed text-[#2c1507]">
                        {group.items.join(' · ')}
                      </p>
                    </PixelScroll>
                  ))}
                </div>
              </div>

              <div className="dnd-pixel-rule" aria-hidden="true" />

              {/* Education & Experience Chronicle */}
              <div>
                <h3 className="dnd-pixel-text text-lg font-bold tracking-wide text-[#7c1f1a] mb-2">
                  Chronicle & Experience
                </h3>
                <div className="divide-y-2 divide-dashed divide-[#8f4c1e]">
                  {PROFILE.experience.map((item) => (
                    <div
                      key={item.role}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                    >
                      <div>
                        <p className="dnd-pixel-text text-base font-bold text-[#2c1507]">
                          {item.role}{' '}
                          <span className="font-normal text-[#5e2d0e]">— {item.org}</span>
                        </p>
                        <p className="dnd-pixel-body text-xs text-[#3c1e0a] mt-1 max-w-xl leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                      <span className="dnd-pixel-label text-[9px] tabular-nums text-[#7c1f1a] whitespace-nowrap shrink-0">
                        {item.period}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="dnd-pixel-rule" aria-hidden="true" />

              {/* Contact Links */}
              <div>
                <h3 className="dnd-pixel-text text-lg font-bold tracking-wide text-[#7c1f1a] mb-3">
                  Send a Raven · Contact
                </h3>
                <div className="grid sm:grid-cols-3 gap-3.5">
                  {PROFILE.contact.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      target={link.href.startsWith('http') ? '_blank' : undefined}
                      rel={link.href.startsWith('http') ? 'noreferrer' : undefined}
                      className="block transition-transform hover:-translate-y-0.5"
                    >
                      <PixelScroll variant="card" shadow={false}>
                        <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-1">
                          {link.label}
                        </p>
                        <p className="text-xs font-mono font-semibold text-[#2c1507] truncate">
                          {link.value}
                        </p>
                      </PixelScroll>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </PixelScroll>
        </div>
      )}
    </div>
  );
};
