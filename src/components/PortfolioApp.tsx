import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Dices,
  Download,
  Package,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import { downloadCvPdf } from '../lib/cvPdf';
import { createRollResult } from '../lib/dice';
import { ARCHETYPE_META, getArchetypeForRepo } from '../lib/miniatures';
import { dndAudio } from '../lib/dndAudio';
import { filterDescribedProjects, normalizeGithubRepos } from '../lib/repos';
import type {
  CameraPreset,
  DiceRollResult,
  DieType,
  PieceArchetype,
  ProjectRepo,
  ScreenOrigin,
} from '../types/portfolio';
import { CertChestModal } from './CertChestModal';
import { DiceRollerModal } from './DiceRollerModal';
import {
  DnDBoardCanvas,
  type BoardCanvasHandle,
  type BookStatusInfo,
  type HeldPieceInfo,
  type HoverInfo,
} from './DnDBoardCanvas';
import { PixelScroll } from './PixelScroll';
import { RepoPreviewModal } from './RepoPreviewModal';
import { SecretaryIsland } from './SecretaryIsland';

interface PortfolioAppProps {
  initialProjects: ProjectRepo[];
}

function formatSize(kb?: number): string {
  if (!kb || kb <= 0) return '—';
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

function defaultOrigin(): ScreenOrigin {
  if (typeof window === 'undefined') return { x: 640, y: 360 };
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export const PortfolioApp: React.FC<PortfolioAppProps> = ({ initialProjects }) => {
  const boardRef = useRef<BoardCanvasHandle | null>(null);
  const rollIdRef = useRef(1);
  const openTimerRef = useRef<number | null>(null);

  const [projects, setProjects] = useState<ProjectRepo[]>(() =>
    filterDescribedProjects(initialProjects)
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
    origin: ScreenOrigin;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [bookStatus, setBookStatus] = useState<BookStatusInfo>({
    open: false,
    pageStart: 1,
    pageEnd: 2,
    totalPages: 8,
    canPrev: false,
    canNext: true,
  });

  const [chestOpen, setChestOpen] = useState(false);
  const [chestModalOpen, setChestModalOpen] = useState(false);
  const [chestOrigin, setChestOrigin] = useState<ScreenOrigin>(() => defaultOrigin());

  const [diceOpen, setDiceOpen] = useState(false);
  const [diceOrigin, setDiceOrigin] = useState<ScreenOrigin>(() => defaultOrigin());
  const [secretaryOpen, setSecretaryOpen] = useState(false);
  const [selectedDie, setSelectedDie] = useState<DieType>('d20');
  const [currentRoll, setCurrentRoll] = useState<DiceRollResult>(() =>
    createRollResult(0, 'd20', 20)
  );
  const [rollHistory, setRollHistory] = useState<DiceRollResult[]>([]);

  const otherModalOpen = Boolean(selectedRepo || sheetOpen || bookOpen || chestModalOpen || diceOpen);
  const anyModalOpen = otherModalOpen || secretaryOpen;

  const clearPendingOpen = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearPendingOpen();
  }, [clearPendingOpen]);

  // Opportunistically refresh public GitHub repositories with graceful fallback to bundled projects.json
  useEffect(() => {
    const controller = new AbortController();
    fetch('https://api.github.com/users/stephenctrl/repos?sort=pushed&per_page=30', {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const fresh = normalizeGithubRepos(data, 12);
        if (fresh.length > 0) {
          setProjects(fresh);
        }
      })
      .catch(() => {
        // Keep bundled projects.json snapshot when offline or rate-limited
      });
    return () => controller.abort();
  }, []);

  const handleDownloadCv = useCallback(() => {
    downloadCvPdf(PROFILE, projects, CERTIFICATIONS);
  }, [projects]);

  const closeAllModals = useCallback(
    (returnToBoard = true) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
      setBookOpen(false);
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setSecretaryOpen(false);
      if (returnToBoard) {
        setCameraPreset('board');
        boardRef.current?.moveCameraTo('board');
      }
    },
    [clearPendingOpen]
  );

  // Keyboard shortcuts: Escape closes active view, Arrows/Page navigate sheet or CV book, H collapses dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (anyModalOpen || chestOpen) {
          closeAllModals(true);
        }
      } else if (bookOpen) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          boardRef.current?.bookNextPage();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          boardRef.current?.bookPrevPage();
        }
      } else if (sheetOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          boardRef.current?.scrollSheetBy(140);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          boardRef.current?.scrollSheetBy(-140);
        } else if (e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          boardRef.current?.scrollSheetBy(420);
        } else if (e.key === 'PageUp') {
          e.preventDefault();
          boardRef.current?.scrollSheetBy(-420);
        }
      } else if (
        (e.key === 'h' || e.key === 'H') &&
        !anyModalOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, chestOpen, sheetOpen, bookOpen, closeAllModals]);

  const handleOpenBook = useCallback(() => {
    clearPendingOpen();
    setSelectedRepo(null);
    setSheetOpen(false);
    setChestModalOpen(false);
    setChestOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setCameraPreset('book');
    setBookOpen(true);
  }, [clearPendingOpen]);

  const handleOpenSheet = useCallback(
    (_origin?: ScreenOrigin, fromDock = false) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setBookOpen(false);
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setSecretaryOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setCameraPreset('sheet');
      if (fromDock) {
        boardRef.current?.moveCameraTo('sheet');
      }
      setSheetOpen(true);
    },
    [clearPendingOpen]
  );

  const handleSelectPreset = useCallback(
    (preset: CameraPreset) => {
      clearPendingOpen();
      if (preset === 'sheet') {
        handleOpenSheet(undefined, true);
        return;
      }
      if (preset === 'book') {
        handleOpenBook();
        return;
      }
      setSheetOpen(false);
      setBookOpen(false);
      setCameraPreset(preset);
      setPresetTrigger((n) => n + 1);
      if (preset !== 'chest') {
        setChestOpen(false);
      }
    },
    [clearPendingOpen, handleOpenSheet, handleOpenBook]
  );

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      dndAudio.enabled = next;
      return next;
    });
  }, []);

  const performDiceRoll = useCallback(
    (dieOverride?: DieType) => {
      const targetDie = dieOverride ?? selectedDie;
      if (dieOverride) setSelectedDie(dieOverride);
      const nextId = rollIdRef.current++;
      const nextRoll = createRollResult(nextId, targetDie);
      setCurrentRoll(nextRoll);
      setRollHistory((prev) => [nextRoll, ...prev].slice(0, 12));
      boardRef.current?.triggerDiceRoll();
      dndAudio.playDiceRoll();
    },
    [selectedDie]
  );

  const handleSelectRepo = useCallback(
    (repo: ProjectRepo, archetype: PieceArchetype, origin: ScreenOrigin) => {
      clearPendingOpen();
      setSheetOpen(false);
      setBookOpen(false);
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setSecretaryOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setSelectedRepo({ repo, archetype, origin });
    },
    [clearPendingOpen]
  );

  const handleStepRepo = useCallback(
    (delta: number) => {
      if (!selectedRepo || projects.length === 0) return;
      const curIdx = projects.findIndex((p) => p.name === selectedRepo.repo.name);
      const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + projects.length) % projects.length;
      const nextRepo = projects[nextIdx];
      const nextArchetype = getArchetypeForRepo(nextRepo, nextIdx);
      const origin = boardRef.current?.focusPiece(nextRepo.name) ?? defaultOrigin();
      dndAudio.playInspect();
      setSelectedRepo({ repo: nextRepo, archetype: nextArchetype, origin });
    },
    [selectedRepo, projects]
  );

  const handleOpenChest = useCallback(
    (origin?: ScreenOrigin, fromDock = false) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
      setBookOpen(false);
      setDiceOpen(false);
      setSecretaryOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setCameraPreset('chest');
      setChestOpen(true);
      dndAudio.playChestOpen();
      const resolvedOrigin = origin ?? boardRef.current?.getChestOrigin() ?? defaultOrigin();
      setChestOrigin(resolvedOrigin);
      if (fromDock) {
        boardRef.current?.moveCameraTo('chest');
        openTimerRef.current = window.setTimeout(() => {
          setChestOrigin(boardRef.current?.getChestOrigin() ?? resolvedOrigin);
          setChestModalOpen(true);
        }, 160);
      } else {
        setChestModalOpen(true);
      }
    },
    [clearPendingOpen]
  );

  const handleOpenDice = useCallback(
    (origin?: ScreenOrigin, fromDock = false) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
      setBookOpen(false);
      setChestModalOpen(false);
      setChestOpen(false);
      setSecretaryOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setCameraPreset('dice');
      const resolvedOrigin = origin ?? boardRef.current?.getDiceOrigin() ?? defaultOrigin();
      setDiceOrigin(resolvedOrigin);
      performDiceRoll(selectedDie);
      if (fromDock) {
        boardRef.current?.moveCameraTo('dice');
        openTimerRef.current = window.setTimeout(() => {
          setDiceOrigin(boardRef.current?.getDiceOrigin() ?? resolvedOrigin);
          setDiceOpen(true);
        }, 160);
      } else {
        setDiceOpen(true);
      }
    },
    [clearPendingOpen, performDiceRoll, selectedDie]
  );

  const selectedRepoIndex = selectedRepo
    ? Math.max(
        0,
        projects.findIndex((p) => p.name === selectedRepo.repo.name)
      )
    : 0;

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
    if (!hoverInfo || heldPiece || anyModalOpen) return undefined;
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
        certifications={CERTIFICATIONS}
        chestOpen={chestOpen}
        sheetLocked={sheetOpen}
        bookOpen={bookOpen}
        cameraPreset={cameraPreset}
        presetTrigger={presetTrigger}
        resetLayoutTrigger={resetLayoutTrigger}
        handleRef={boardRef}
        onSelectRepo={handleSelectRepo}
        onOpenSheet={(origin) => handleOpenSheet(origin, false)}
        onExitSheet={() => closeAllModals(true)}
        onOpenBook={handleOpenBook}
        onExitBook={() => setBookOpen(false)}
        onBookStatus={setBookStatus}
        onDownloadCv={handleDownloadCv}
        onOpenChest={(origin) => handleOpenChest(origin, false)}
        onOpenDice={(origin) => handleOpenDice(origin, false)}
        onHoldUpdate={setHeldPiece}
        onHoverUpdate={setHoverInfo}
        onContextLost={setContextLost}
      />

      {/* Minimal Top-Left Guild Scroll Nameplate */}
      <header
        className={`pointer-events-none fixed top-5 left-5 sm:left-6 z-20 max-w-[calc(100vw-2.5rem)] transition-opacity duration-200 ${
          sheetOpen || bookOpen ? 'opacity-0' : 'opacity-100'
        }`}
      >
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

      {/* Top-Right Floating Secretary Search Bar Scroll Island */}
      <SecretaryIsland
        expanded={secretaryOpen}
        onExpandedChange={(open) => {
          if (open) {
            clearPendingOpen();
            setSelectedRepo(null);
            setSheetOpen(false);
            setBookOpen(false);
            setChestModalOpen(false);
            setChestOpen(false);
            setDiceOpen(false);
            setHoverInfo(null);
            setHeldPiece(null);
          }
          setSecretaryOpen(open);
        }}
        obscured={otherModalOpen}
      />

      {/* WebGL Context Lost Parchment Notice */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#140d09]/88 p-6 text-center">
          <PixelScroll variant="vertical" className="max-w-md w-full" innerClassName="px-2 py-2">
            <h2 className="dnd-pixel-text text-xl font-bold text-[#7c1f1a] mb-2">
              Tabletop Scroll Paused
            </h2>
            <p className="dnd-pixel-body text-sm text-[#3c1e0a] mb-5">
              Your browser paused the 3D scene. You can still inspect the character record, badges, or reload the tavern.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => handleOpenSheet(defaultOrigin(), false)}
                className="dnd-ink-btn dnd-pixel-text px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                Character Sheet
              </button>
              <button
                type="button"
                onClick={() => handleOpenChest(defaultOrigin(), false)}
                className="dnd-parch-btn dnd-pixel-text px-4 py-2 text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                Badges Chest
              </button>
            </div>
          </PixelScroll>
        </div>
      )}

      {/* Quiet Parchment Hover Note-Slip */}
      {hoverInfo && !heldPiece && !anyModalOpen && (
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
      {heldPiece && !anyModalOpen && (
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
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-max max-w-[94vw] transition-opacity duration-200 ${
          sheetOpen || bookOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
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
            style={{ padding: '20px 30px' }}
            innerClassName="flex flex-wrap lg:flex-nowrap items-center justify-center gap-1"
          >
            <div className="flex items-center gap-1 pr-2 border-r-2 border-dashed border-[#8f4c1e]">
              {(
                [
                  { id: 'board', label: 'Board' },
                  { id: 'sheet', label: 'Sheet' },
                ] as Array<{ id: CameraPreset; label: string }>
              ).map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => handleSelectPreset(view.id)}
                  className={`dnd-pixel-text px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    cameraPreset === view.id &&
                    !chestModalOpen &&
                    !diceOpen &&
                    !sheetOpen &&
                    !bookOpen &&
                    !secretaryOpen
                      ? 'dnd-tab-active'
                      : 'dnd-tab-idle'
                  }`}
                >
                  {view.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleOpenSheet(undefined, true)}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                sheetOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <ScrollText className={`w-3.5 h-3.5 ${sheetOpen ? 'text-[#f8da9c]' : 'text-[#7c1f1a]'}`} />
              <span>Profile</span>
            </button>

            <button
              type="button"
              onClick={handleOpenBook}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                bookOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <BookOpen className={`w-3.5 h-3.5 ${bookOpen ? 'text-[#f8da9c]' : 'text-[#6b211f]'}`} />
              <span>CV Book</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenChest(undefined, true)}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chestModalOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <Package className={`w-3.5 h-3.5 ${chestModalOpen ? 'text-[#f8da9c]' : 'text-[#8f4c1e]'}`} />
              <span>Badges</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenDice(undefined, true)}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                diceOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <Dices className={`w-3.5 h-3.5 ${diceOpen ? 'text-[#f8da9c]' : 'text-[#7c1f1a]'}`} />
              <span>Dice</span>
            </button>

            <button
              type="button"
              onClick={() => setResetLayoutTrigger((n) => n + 1)}
              className="dnd-tab-idle dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#5e2d0e]" />
              <span>Reset</span>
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

            <span className="hidden xl:inline-block pl-2 border-l-2 border-dashed border-[#8f4c1e] dnd-pixel-label text-[8px] text-[#5e2d0e] whitespace-nowrap">
              HOLD: LIFT · CLICK: INSPECT
            </span>
          </PixelScroll>
        )}
      </div>

      {/* Detailed Repository Preview Scroll Modal */}
      {selectedRepo && (
        <RepoPreviewModal
          repo={selectedRepo.repo}
          archetype={selectedRepo.archetype}
          origin={selectedRepo.origin}
          repoIndex={selectedRepoIndex}
          totalRepos={projects.length}
          onPrev={() => handleStepRepo(-1)}
          onNext={() => handleStepRepo(1)}
          onClose={() => closeAllModals(true)}
        />
      )}

      {/* Certifications & Badges Mini Treasure Chest Modal */}
      {chestModalOpen && (
        <CertChestModal
          certifications={CERTIFICATIONS}
          origin={chestOrigin}
          onClose={() => closeAllModals(true)}
        />
      )}

      {/* Tavern Dice Roller Modal */}
      {diceOpen && (
        <DiceRollerModal
          selectedDie={selectedDie}
          currentRoll={currentRoll}
          history={rollHistory}
          origin={diceOrigin}
          onSelectDie={setSelectedDie}
          onRoll={performDiceRoll}
          onClose={() => closeAllModals(true)}
        />
      )}

      {/* Minimal corner Put Back button when reading directly on the 3D easel paper (NO popup/overlay!) */}
      {sheetOpen && (
        <>
          <button
            type="button"
            onClick={() => closeAllModals(true)}
            className="dnd-paper-settle dnd-ink-btn dnd-pixel-label fixed top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] tracking-wider cursor-pointer whitespace-nowrap"
            aria-label="Put profile sheet back on easel"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PUT BACK</span>
          </button>
          <p className="pointer-events-none dnd-paper-settle fixed bottom-4 left-1/2 -translate-x-1/2 z-30 dnd-pixel-label text-[8px] tracking-wider text-[#f2ca83] bg-[#24140b]/88 border-2 border-[#633312] px-3 py-1 whitespace-nowrap">
            SCROLL ON PAPER · CLICK LINKS · ESC TO PUT BACK
          </p>
        </>
      )}

      {/* Minimal non-popup controls when holding & reading the real 3D CV Book */}
      {bookOpen && (
        <>
          <button
            type="button"
            onClick={() => setBookOpen(false)}
            className="dnd-paper-settle fixed top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#29211d] text-[#f6f1e6] border border-[#b99352]/75 font-mono text-[11px] font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap hover:bg-[#3d2e27] transition-colors"
            aria-label="Close book and place back on table"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close Book</span>
          </button>

          <div className="dnd-paper-settle fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-[#241d19]/92 border border-[#b99352]/65 px-2.5 py-1.5 max-w-[95vw]">
            <button
              type="button"
              onClick={() => boardRef.current?.bookPrevPage()}
              disabled={!bookStatus.canPrev}
              className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono text-[#f6f1e6] hover:bg-[#3a2f29] disabled:opacity-35 disabled:pointer-events-none cursor-pointer whitespace-nowrap transition-colors"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <span className="px-2 font-mono text-[11px] text-[#d6cfc2] tabular-nums whitespace-nowrap">
              {bookStatus.pageStart === bookStatus.pageEnd
                ? `${bookStatus.pageStart} / ${bookStatus.totalPages}`
                : `${bookStatus.pageStart}–${bookStatus.pageEnd} / ${bookStatus.totalPages}`}
            </span>

            <button
              type="button"
              onClick={() => boardRef.current?.bookNextPage()}
              disabled={!bookStatus.canNext}
              className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono text-[#f6f1e6] hover:bg-[#3a2f29] disabled:opacity-35 disabled:pointer-events-none cursor-pointer whitespace-nowrap transition-colors"
              aria-label="Next page"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <span className="w-px h-4 bg-[#b99352]/40 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={handleDownloadCv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#6b211f] text-[#f6f1e6] border border-[#b99352]/65 font-mono text-[11px] font-semibold tracking-wide cursor-pointer whitespace-nowrap hover:bg-[#822826] transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CV PDF</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};

