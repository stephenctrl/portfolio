import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Dices,
  MessageSquareText,
  Package,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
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
  type HeldPieceInfo,
  type HoverInfo,
} from './DnDBoardCanvas';
import { PixelScroll } from './PixelScroll';
import { RepoPreviewModal } from './RepoPreviewModal';
import { SecretaryModal } from './SecretaryModal';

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

function computeOriginOffset(origin: ScreenOrigin): React.CSSProperties {
  if (typeof window === 'undefined') return {};
  const dx = Math.round(origin.x - window.innerWidth / 2);
  const dy = Math.round(origin.y - window.innerHeight / 2);
  return {
    ['--dnd-dx' as string]: `${Math.max(-420, Math.min(420, dx))}px`,
    ['--dnd-dy' as string]: `${Math.max(-320, Math.min(320, dy))}px`,
  };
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
  const [sheetOrigin, setSheetOrigin] = useState<ScreenOrigin>(() => defaultOrigin());

  const [chestOpen, setChestOpen] = useState(false);
  const [chestModalOpen, setChestModalOpen] = useState(false);
  const [chestOrigin, setChestOrigin] = useState<ScreenOrigin>(() => defaultOrigin());

  const [diceOpen, setDiceOpen] = useState(false);
  const [diceOrigin, setDiceOrigin] = useState<ScreenOrigin>(() => defaultOrigin());
  const [secretaryOpen, setSecretaryOpen] = useState(false);
  const [secretaryOrigin, setSecretaryOrigin] = useState<ScreenOrigin>(() => defaultOrigin());
  const [selectedDie, setSelectedDie] = useState<DieType>('d20');
  const [currentRoll, setCurrentRoll] = useState<DiceRollResult>(() =>
    createRollResult(0, 'd20', 20)
  );
  const [rollHistory, setRollHistory] = useState<DiceRollResult[]>([]);

  const anyModalOpen = Boolean(
    selectedRepo || sheetOpen || chestModalOpen || diceOpen || secretaryOpen
  );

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

  const closeAllModals = useCallback(
    (returnToBoard = true) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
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

  // Keyboard shortcuts: H collapses dock, Escape closes active modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (anyModalOpen || chestOpen) {
          closeAllModals(true);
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
  }, [anyModalOpen, chestOpen, closeAllModals]);

  const handleSelectPreset = useCallback(
    (preset: CameraPreset) => {
      clearPendingOpen();
      setCameraPreset(preset);
      setPresetTrigger((n) => n + 1);
      if (preset !== 'chest') {
        setChestOpen(false);
      }
    },
    [clearPendingOpen]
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
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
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

  const handleOpenSheet = useCallback(
    (origin?: ScreenOrigin, fromDock = false) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setCameraPreset('sheet');
      const resolvedOrigin = origin ?? boardRef.current?.getSheetOrigin() ?? defaultOrigin();
      setSheetOrigin(resolvedOrigin);
      if (fromDock) {
        boardRef.current?.moveCameraTo('sheet');
        openTimerRef.current = window.setTimeout(() => {
          setSheetOrigin(boardRef.current?.getSheetOrigin() ?? resolvedOrigin);
          setSheetOpen(true);
        }, 260);
      } else {
        setSheetOpen(true);
      }
    },
    [clearPendingOpen]
  );

  const handleOpenChest = useCallback(
    (origin?: ScreenOrigin, fromDock = false) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
      setDiceOpen(false);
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
        }, 320);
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
      setChestModalOpen(false);
      setChestOpen(false);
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
        }, 320);
      } else {
        setDiceOpen(true);
      }
    },
    [clearPendingOpen, performDiceRoll, selectedDie]
  );

  const handleOpenSecretary = useCallback(
    (origin?: ScreenOrigin) => {
      clearPendingOpen();
      setSelectedRepo(null);
      setSheetOpen(false);
      setChestModalOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      setSecretaryOrigin(origin ?? defaultOrigin());
      dndAudio.playParchment();
      setSecretaryOpen(true);
    },
    [clearPendingOpen]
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
        cameraPreset={cameraPreset}
        presetTrigger={presetTrigger}
        resetLayoutTrigger={resetLayoutTrigger}
        handleRef={boardRef}
        onSelectRepo={handleSelectRepo}
        onOpenSheet={(origin) => handleOpenSheet(origin, false)}
        onOpenChest={(origin) => handleOpenChest(origin, false)}
        onOpenDice={(origin) => handleOpenDice(origin, false)}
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
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-max max-w-[94vw]">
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
                  { id: 'overview', label: 'Overview' },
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
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                handleOpenSecretary({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
              }}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                secretaryOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <MessageSquareText
                className={`w-3.5 h-3.5 ${secretaryOpen ? 'text-[#f8da9c]' : 'text-[#7c1f1a]'}`}
              />
              <span>Ask</span>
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

      {/* Personal Secretary Chatbot Scroll Modal */}
      {secretaryOpen && (
        <SecretaryModal
          origin={secretaryOrigin}
          onClose={() => closeAllModals(true)}
        />
      )}

      {/* Full Character Record Scroll Modal */}
      {sheetOpen && (
        <div
          className="dnd-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/80 p-5 md:p-7"
          onClick={() => closeAllModals(true)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheet-modal-title"
        >
          <div
            className="dnd-scroll-enter w-full max-w-3xl max-h-[88vh]"
            style={computeOriginOffset(sheetOrigin)}
            onClick={(e) => e.stopPropagation()}
          >
            <PixelScroll
              variant="vertical"
              className="w-full max-h-[88vh]"
              innerClassName="overflow-y-auto max-h-[calc(88vh-68px)] px-2 md:px-4 py-1 pr-2"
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
                  onClick={() => closeAllModals(true)}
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
        </div>
      )}
    </div>
  );
};

