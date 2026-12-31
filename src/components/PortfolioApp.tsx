import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Dices,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Package,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import { downloadCvPdf } from '../lib/cvPdf';
import { createRollResult } from '../lib/dice';
import { ARCHETYPE_META, getArchetypeForRepo } from '../lib/miniatures';
import { dndAudio } from '../lib/dndAudio';
import { resolveLocalPreviewPath, shouldDisplayPreviewImage } from '../lib/repoPreviews';
import {
  filterDescribedProjects,
  haveReposChanged,
  mergeRepoSnapshots,
  normalizeGithubRepos,
} from '../lib/repos';
import type {
  CameraPreset,
  DiceRollResult,
  DieType,
  PieceArchetype,
  ProjectRepo,
  ScreenOrigin,
} from '../types/portfolio';
import {
  DnDBoardCanvas,
  type BoardCanvasHandle,
  type BookStatusInfo,
  type HeldPieceInfo,
  type HoverInfo,
} from './DnDBoardCanvas';
import { DesktopQuestDrawer } from './DesktopQuestDrawer';
import { MobileQuestCarousel } from './MobileQuestCarousel';
import { PixelScroll } from './PixelScroll';
import { QuickReadModal } from './QuickReadModal';
import { RepoHoverCard } from './RepoHoverCard';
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

const DIE_LIST: DieType[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

export const PortfolioApp: React.FC<PortfolioAppProps> = ({ initialProjects }) => {
  const boardRef = useRef<BoardCanvasHandle | null>(null);
  const rollIdRef = useRef(1);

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
  const hoverWrapperRef = useRef<HTMLDivElement | null>(null);
  const heldWrapperRef = useRef<HTMLDivElement | null>(null);
  const hoverKindRef = useRef<HoverInfo['kind'] | null>(null);
  hoverKindRef.current = hoverInfo?.kind ?? null;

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
  const [diceOpen, setDiceOpen] = useState(false);
  const [secretaryOpen, setSecretaryOpen] = useState(false);
  const [mobileQuestsOpen, setMobileQuestsOpen] = useState(false);
  const [desktopQuestsOpen, setDesktopQuestsOpen] = useState(false);
  const [quickReadOpen, setQuickReadOpen] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [showHotspotGuide, setShowHotspotGuide] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('dnd_portfolio_hotspots_seen_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [selectedDie, setSelectedDie] = useState<DieType>('d20');
  const [rollHistory, setRollHistory] = useState<DiceRollResult[]>([]);
  const copyTimerRef = useRef<number | null>(null);

  const otherModalOpen = Boolean(
    selectedRepo || sheetOpen || bookOpen || chestOpen || diceOpen || quickReadOpen
  );
  const chromeObscured = otherModalOpen || desktopQuestsOpen;
  const anyModalOpen = chromeObscured || secretaryOpen;

  const contactEmail =
    PROFILE.contact.find((c) => c.label.toLowerCase() === 'email')?.value ??
    'mstephenpangan@gmail.com';

  const dismissHotspotGuide = useCallback(() => {
    setShowHotspotGuide(false);
    try {
      window.localStorage.setItem('dnd_portfolio_hotspots_seen_v1', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCopyEmail = useCallback(() => {
    const finish = () => {
      setEmailCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setEmailCopied(false), 1800);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(contactEmail).then(finish).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = contactEmail;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {
          // ignore
        }
        document.body.removeChild(ta);
        finish();
      });
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = contactEmail;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore
    }
    document.body.removeChild(ta);
    finish();
  }, [contactEmail]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (anyModalOpen && showHotspotGuide) {
      dismissHotspotGuide();
    }
  }, [anyModalOpen, showHotspotGuide, dismissHotspotGuide]);

  // Opportunistically refresh public GitHub repositories while preserving local preview images and avoiding unnecessary 3D rebuilds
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
          setProjects((prev) => {
            const merged = mergeRepoSnapshots(prev, fresh);
            return haveReposChanged(prev, merged) ? merged : prev;
          });
        }
      })
      .catch(() => {
        // Keep bundled projects.json snapshot when offline or rate-limited
      });
    return () => controller.abort();
  }, []);

  // Preload only the local WebP thumbnails that are actually displayed (skip unused fallback-only images)
  useEffect(() => {
    const urls = projects
      .filter((p) => shouldDisplayPreviewImage(p))
      .map((p) => resolveLocalPreviewPath(p))
      .filter((u): u is string => Boolean(u));
    if (urls.length === 0) return;

    const preload = () => {
      for (const url of urls) {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
      }
    };

    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(preload, 450);
    return () => window.clearTimeout(timer);
  }, [projects]);

  const positionHoverElement = useCallback((x: number, y: number, isPiece: boolean) => {
    const el = hoverWrapperRef.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estW = isPiece ? 272 : 290;
    const estH = isPiece ? 214 : 48;
    const left =
      x + 18 + estW > vw - 12
        ? Math.max(12, x - estW - 18)
        : Math.max(12, x + 18);
    const top =
      y + 18 + estH > vh - 12
        ? Math.max(12, y - estH - 16)
        : Math.max(12, y + 18);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, []);

  const handleHoverMove = useCallback(
    (x: number, y: number) => {
      positionHoverElement(x, y, hoverKindRef.current === 'piece');
    },
    [positionHoverElement]
  );

  const handleHoldMove = useCallback((x: number, y: number) => {
    const el = heldWrapperRef.current;
    if (!el) return;
    const vw = window.innerWidth;
    const cardW = 328;
    const left = Math.min(Math.max(16, x - cardW / 2), vw - cardW - 16);
    const top = Math.max(18, y - 178);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, []);

  const handleDownloadCv = useCallback(() => {
    downloadCvPdf(PROFILE, projects, CERTIFICATIONS);
  }, [projects]);

  const closeAllModals = useCallback((returnToBoard = true) => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setSheetOpen(false);
    setBookOpen(false);
    setChestOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setQuickReadOpen(false);
    if (returnToBoard) {
      setCameraPreset('board');
      boardRef.current?.moveCameraTo('board');
    }
  }, []);

  const performDiceRoll = useCallback(
    (dieOverride?: DieType) => {
      const targetDie = dieOverride ?? selectedDie;
      if (dieOverride) setSelectedDie(dieOverride);
      const nextId = rollIdRef.current++;
      const nextRoll = createRollResult(nextId, targetDie);
      setRollHistory((prev) => [nextRoll, ...prev].slice(0, 6));
      boardRef.current?.triggerDiceRoll(targetDie, nextRoll.value);
    },
    [selectedDie]
  );

  // Keyboard shortcuts: Escape closes active view, Arrows step quest card/CV book/sheet, Space/R rerolls dice, H collapses dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (anyModalOpen || chestOpen) {
          closeAllModals(true);
        } else if (mobileQuestsOpen) {
          setMobileQuestsOpen(false);
        }
      } else if (selectedRepo) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const curIdx = projects.findIndex((p) => p.name === selectedRepo.repo.name);
          const nextIdx = ((curIdx < 0 ? 0 : curIdx) + 1) % projects.length;
          const nextRepo = projects[nextIdx];
          if (nextRepo) {
            const nextArchetype = getArchetypeForRepo(nextRepo, nextIdx);
            dndAudio.playInspect();
            boardRef.current?.openQuestCard(nextRepo, nextArchetype, nextIdx, projects.length);
            setSelectedRepo({ repo: nextRepo, archetype: nextArchetype, origin: defaultOrigin() });
          }
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const curIdx = projects.findIndex((p) => p.name === selectedRepo.repo.name);
          const nextIdx = ((curIdx < 0 ? 0 : curIdx) - 1 + projects.length) % projects.length;
          const nextRepo = projects[nextIdx];
          if (nextRepo) {
            const nextArchetype = getArchetypeForRepo(nextRepo, nextIdx);
            dndAudio.playInspect();
            boardRef.current?.openQuestCard(nextRepo, nextArchetype, nextIdx, projects.length);
            setSelectedRepo({ repo: nextRepo, archetype: nextArchetype, origin: defaultOrigin() });
          }
        }
      } else if (diceOpen) {
        if (e.key === ' ' || e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          performDiceRoll(selectedDie);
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
  }, [anyModalOpen, chestOpen, diceOpen, sheetOpen, bookOpen, selectedRepo, mobileQuestsOpen, projects, selectedDie, performDiceRoll, closeAllModals]);

  const handleOpenBook = useCallback(() => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setSheetOpen(false);
    setChestOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setQuickReadOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setCameraPreset('book');
    setBookOpen(true);
  }, []);

  const handleOpenSheet = useCallback((_origin?: ScreenOrigin, fromDock = false) => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setBookOpen(false);
    setChestOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setQuickReadOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setCameraPreset('sheet');
    if (fromDock) {
      boardRef.current?.moveCameraTo('sheet');
    }
    setSheetOpen(true);
  }, []);

  const handleOpenQuickRead = useCallback(() => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setSheetOpen(false);
    setBookOpen(false);
    setChestOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    dndAudio.playParchment();
    setQuickReadOpen(true);
  }, []);

  const handleToggleQuests = useCallback(() => {
    const isDesktop = window.innerWidth >= 768;
    setSecretaryOpen(false);
    setQuickReadOpen(false);
    if (isDesktop) {
      setDesktopQuestsOpen((v) => !v);
      setMobileQuestsOpen(false);
    } else {
      setMobileQuestsOpen((v) => !v);
      setDesktopQuestsOpen(false);
    }
  }, []);

  const handleSelectPreset = useCallback(
    (preset: CameraPreset) => {
      if (preset === 'sheet') {
        handleOpenSheet(undefined, true);
        return;
      }
      if (preset === 'book') {
        handleOpenBook();
        return;
      }
      boardRef.current?.closeQuestCard();
      setSelectedRepo(null);
      setSheetOpen(false);
      setBookOpen(false);
      setDiceOpen(false);
      setMobileQuestsOpen(false);
      setDesktopQuestsOpen(false);
      setQuickReadOpen(false);
      setCameraPreset(preset);
      setPresetTrigger((n) => n + 1);
      if (preset !== 'chest') {
        setChestOpen(false);
      }
    },
    [handleOpenSheet, handleOpenBook]
  );

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      dndAudio.enabled = next;
      return next;
    });
  }, []);

  const handleSelectRepo = useCallback(
    (repo: ProjectRepo, archetype: PieceArchetype, origin: ScreenOrigin) => {
      setSheetOpen(false);
      setBookOpen(false);
      setChestOpen(false);
      setDiceOpen(false);
      setSecretaryOpen(false);
      setMobileQuestsOpen(false);
      setDesktopQuestsOpen(false);
      setQuickReadOpen(false);
      setHoverInfo(null);
      setHeldPiece(null);
      const idx = Math.max(
        0,
        projects.findIndex((p) => p.name === repo.name)
      );
      boardRef.current?.openQuestCard(repo, archetype, idx, projects.length);
      setSelectedRepo({ repo, archetype, origin });
    },
    [projects]
  );

  const handleSelectFromCarousel = useCallback(
    (repo: ProjectRepo) => {
      const idx = Math.max(
        0,
        projects.findIndex((p) => p.name === repo.name)
      );
      const archetype = getArchetypeForRepo(repo, idx);
      dndAudio.playInspect();
      handleSelectRepo(repo, archetype, defaultOrigin());
    },
    [projects, handleSelectRepo]
  );

  const handleStepRepo = useCallback(
    (delta: number) => {
      if (!selectedRepo || projects.length === 0) return;
      const curIdx = projects.findIndex((p) => p.name === selectedRepo.repo.name);
      const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + projects.length) % projects.length;
      const nextRepo = projects[nextIdx];
      const nextArchetype = getArchetypeForRepo(nextRepo, nextIdx);
      dndAudio.playInspect();
      boardRef.current?.openQuestCard(nextRepo, nextArchetype, nextIdx, projects.length);
      setSelectedRepo({ repo: nextRepo, archetype: nextArchetype, origin: defaultOrigin() });
    },
    [selectedRepo, projects]
  );

  const handleOpenChest = useCallback(() => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setSheetOpen(false);
    setBookOpen(false);
    setDiceOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setQuickReadOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setCameraPreset('chest');
    setChestOpen(true);
  }, []);

  const handleOpenDice = useCallback(() => {
    boardRef.current?.closeQuestCard();
    setSelectedRepo(null);
    setSheetOpen(false);
    setBookOpen(false);
    setChestOpen(false);
    setSecretaryOpen(false);
    setMobileQuestsOpen(false);
    setDesktopQuestsOpen(false);
    setQuickReadOpen(false);
    setHoverInfo(null);
    setHeldPiece(null);
    setCameraPreset('dice');
    setDiceOpen(true);
    performDiceRoll(selectedDie);
  }, [performDiceRoll, selectedDie]);

  const selectedRepoIndex = selectedRepo
    ? Math.max(
        0,
        projects.findIndex((p) => p.name === selectedRepo.repo.name)
      )
    : 0;
  const selectedRepoLiveUrl =
    selectedRepo?.repo.homepage && /^https?:\/\//i.test(selectedRepo.repo.homepage)
      ? selectedRepo.repo.homepage
      : null;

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
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const isPiece = hoverInfo.kind === 'piece';
    const estW = isPiece ? 272 : 290;
    const estH = isPiece ? 214 : 48;
    const left =
      hoverInfo.screenX + 18 + estW > vw - 12
        ? Math.max(12, hoverInfo.screenX - estW - 18)
        : Math.max(12, hoverInfo.screenX + 18);
    const top =
      hoverInfo.screenY + 18 + estH > vh - 12
        ? Math.max(12, hoverInfo.screenY - estH - 16)
        : Math.max(12, hoverInfo.screenY + 18);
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
        diceOpen={diceOpen}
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
        onOpenChest={handleOpenChest}
        onExitChest={() => closeAllModals(true)}
        onOpenDice={handleOpenDice}
        onExitDice={() => closeAllModals(true)}
        onHoldUpdate={setHeldPiece}
        onHoldMove={handleHoldMove}
        onHoverUpdate={setHoverInfo}
        onHoverMove={handleHoverMove}
        onExitQuest={() => closeAllModals(false)}
        onContextLost={setContextLost}
      />

      {/* Minimal Top-Left Guild Scroll Nameplate (leaves clear room for pinned top-right Tinker Bell sprite on mobile!) */}
      <header
        className={`pointer-events-none fixed top-3.5 left-2.5 sm:top-5 sm:left-6 z-20 max-w-[calc(100vw-6.5rem)] sm:max-w-[calc(100vw-11rem)] transition-opacity duration-200 ${
          chromeObscured ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <PixelScroll
          variant="horizontal"
          style={{ padding: 'clamp(19px, 4vw, 24px) clamp(31px, 6vw, 36px)' }}
          innerClassName="flex flex-col gap-1 sm:gap-1.5"
        >
          <h1 className="dnd-pixel-text text-[17px] sm:text-2xl md:text-[26px] font-bold tracking-wide text-[#241004] whitespace-nowrap leading-none">
            {PROFILE.name}
          </h1>
          <p className="dnd-pixel-text text-[9.5px] sm:text-[13px] font-semibold tracking-[0.03em] uppercase text-[#5c280a] sm:whitespace-nowrap leading-tight sm:leading-snug">
            {PROFILE.classLabel} · {projects.length} {projects.length === 1 ? 'QUEST' : 'QUESTS'}
          </p>
        </PixelScroll>
      </header>

      {/* Top-Right Semi-3D Tinker Bell Fairy Guide & Conversation Dialogue */}
      <SecretaryIsland
        expanded={secretaryOpen}
        onExpandedChange={(open) => {
          if (open) {
            boardRef.current?.closeQuestCard();
            setSelectedRepo(null);
            setSheetOpen(false);
            setBookOpen(false);
            setChestOpen(false);
            setDiceOpen(false);
            setMobileQuestsOpen(false);
            setDesktopQuestsOpen(false);
            setQuickReadOpen(false);
            setHoverInfo(null);
            setHeldPiece(null);
          }
          setSecretaryOpen(open);
        }}
        hoveredProp={hoverInfo && !heldPiece && !anyModalOpen ? hoverInfo : null}
        obscured={otherModalOpen}
        projects={projects}
        onOpenProfile={() => handleOpenSheet(undefined, true)}
        onOpenBook={handleOpenBook}
        onOpenResume={handleOpenQuickRead}
      />

      {/* WebGL Context Lost Parchment Notice with instant static CV fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#140d09]/92 p-6 text-center">
          <PixelScroll variant="vertical" className="max-w-lg w-full text-left" innerClassName="px-2 py-2 space-y-4">
            <div>
              <h2 className="dnd-pixel-text text-xl font-bold text-[#7c1f1a] mb-1">
                {PROFILE.fullName}
              </h2>
              <p className="dnd-pixel-label text-[9px] text-[#5e2d0e]">
                {PROFILE.title} · {PROFILE.location}
              </p>
            </div>
            <p className="dnd-pixel-body text-xs leading-relaxed text-[#3c1e0a]">
              {PROFILE.bio} Your browser paused the 3D tabletop view, so here is a direct snapshot of the portfolio.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadCv}
                className="dnd-ink-btn dnd-pixel-text inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download CV PDF</span>
              </button>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {emailCopied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{emailCopied ? 'Email Copied' : contactEmail}</span>
              </button>
            </div>
          </PixelScroll>
        </div>
      )}

      {/* Hover Preview Card (repo miniature: name + local preview thumbnail) or Quiet Note-Slip (table props) */}
      {hoverInfo && !heldPiece && !anyModalOpen && (
        <div
          ref={hoverWrapperRef}
          className="pointer-events-none fixed top-0 left-0 z-20 will-change-transform"
          style={hoverStyle}
        >
          {hoverInfo.kind === 'piece' && hoverInfo.repo && hoverInfo.archetype ? (
            <RepoHoverCard repo={hoverInfo.repo} archetype={hoverInfo.archetype} />
          ) : (
            <div
              className="max-w-[300px] px-3 py-2 bg-[#f0cf91] border-2 border-[#6e451e] dnd-pixel-label text-[9px] leading-snug text-[#2c1507] flex items-center gap-2"
              style={{
                boxShadow: 'inset 0 0 0 1px rgba(248,218,156,0.6), 3px 4px 0 rgba(14,8,4,0.72)',
              }}
            >
              <span
                className="inline-block w-2 h-2 bg-[#8c231b] border border-[#4a140c] shrink-0"
                aria-hidden="true"
              />
              <span>{hoverInfo.label}</span>
            </div>
          )}
        </div>
      )}

      {/* Lifted Miniature Unrolled Field Scroll (shown while holding/dragging a piece) */}
      {heldPiece && !anyModalOpen && (
        <div
          ref={heldWrapperRef}
          className="pointer-events-none fixed top-0 left-0 z-30 will-change-transform"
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

      {/* Collapsible Bottom Horizontal Scroll Banner Dock (with stacked Mobile Quests Carousel above it) */}
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-max max-w-[94vw] transition-opacity duration-200 ${
          chromeObscured ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {mobileQuestsOpen && !anyModalOpen && (
          <MobileQuestCarousel
            projects={projects}
            onSelectRepo={handleSelectFromCarousel}
            onClose={() => setMobileQuestsOpen(false)}
          />
        )}

        {/* Subtle dismissible first-visit guide highlighting clickable 3D props */}
        {showHotspotGuide && !mobileQuestsOpen && !anyModalOpen && !dockCollapsed && (
          <div
            role="status"
            aria-label="Interactive tabletop guide"
            className="dnd-paper-settle mb-2 flex flex-wrap items-center justify-center gap-1.5 bg-[#24160e]/92 border border-[#b99352]/75 px-3 py-1.5 max-w-[92vw] text-[#f2e2c4]"
          >
            <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#f2ca83] mr-0.5">
              Click props:
            </span>
            <button
              type="button"
              onClick={() => {
                dismissHotspotGuide();
                handleOpenSheet(undefined, true);
              }}
              className="font-mono text-[10px] underline decoration-[#b99352]/70 underline-offset-2 hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Easel Sheet
            </button>
            <span className="text-[#8f6a37]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                dismissHotspotGuide();
                handleOpenChest();
              }}
              className="font-mono text-[10px] underline decoration-[#b99352]/70 underline-offset-2 hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Chest
            </button>
            <span className="text-[#8f6a37]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                dismissHotspotGuide();
                handleOpenBook();
              }}
              className="font-mono text-[10px] underline decoration-[#b99352]/70 underline-offset-2 hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              CV Book
            </button>
            <span className="text-[#8f6a37]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                dismissHotspotGuide();
                handleOpenDice();
              }}
              className="font-mono text-[10px] underline decoration-[#b99352]/70 underline-offset-2 hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Dice
            </button>
            <span className="text-[#8f6a37]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                dismissHotspotGuide();
                setSecretaryOpen(true);
              }}
              className="font-mono text-[10px] underline decoration-[#b99352]/70 underline-offset-2 hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Fairy
            </button>
            <span className="hidden sm:inline text-[#8f6a37]" aria-hidden="true">·</span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#e6d6ba] whitespace-nowrap">
              Miniatures
            </span>
            <button
              type="button"
              onClick={dismissHotspotGuide}
              aria-label="Dismiss guide"
              className="ml-1 inline-flex items-center justify-center text-[#d8c4a2] hover:text-[#ffffff] cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}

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
            <button
              type="button"
              onClick={() => handleSelectPreset('board')}
              className={`dnd-pixel-text px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors mr-1 ${
                cameraPreset === 'board' &&
                !chestOpen &&
                !diceOpen &&
                !sheetOpen &&
                !bookOpen &&
                !secretaryOpen
                  ? 'dnd-tab-active'
                  : 'dnd-tab-idle'
              }`}
            >
              Board
            </button>

            <span className="hidden sm:inline-block w-px h-4 border-r-2 border-dashed border-[#8f4c1e] mr-1" aria-hidden="true" />

            <button
              type="button"
              onClick={handleToggleQuests}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                mobileQuestsOpen || desktopQuestsOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
              aria-expanded={mobileQuestsOpen || desktopQuestsOpen}
            >
              <Layers
                className={`w-3.5 h-3.5 ${
                  mobileQuestsOpen || desktopQuestsOpen ? 'text-[#f8da9c]' : 'text-[#8f4c1e]'
                }`}
              />
              <span>Quests</span>
            </button>

            <button
              type="button"
              onClick={handleOpenQuickRead}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                quickReadOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
              aria-expanded={quickReadOpen}
              title="Open fast skimmer-friendly resume view"
            >
              <FileText
                className={`w-3.5 h-3.5 ${quickReadOpen ? 'text-[#f8da9c]' : 'text-[#2b6b36]'}`}
              />
              <span>Resume</span>
            </button>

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
              onClick={handleOpenChest}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chestOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <Package className={`w-3.5 h-3.5 ${chestOpen ? 'text-[#f8da9c]' : 'text-[#8f4c1e]'}`} />
              <span>Badges</span>
            </button>

            <button
              type="button"
              onClick={handleOpenDice}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                diceOpen ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
            >
              <Dices className={`w-3.5 h-3.5 ${diceOpen ? 'text-[#f8da9c]' : 'text-[#7c1f1a]'}`} />
              <span>Dice</span>
            </button>

            <button
              type="button"
              onClick={handleCopyEmail}
              className={`dnd-pixel-text inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                emailCopied ? 'dnd-tab-active' : 'dnd-tab-idle'
              }`}
              title={`Copy ${contactEmail}`}
              aria-label={emailCopied ? 'Email copied to clipboard' : `Copy email address ${contactEmail}`}
            >
              {emailCopied ? (
                <Check className="w-3.5 h-3.5 text-[#f8da9c]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#6b211f]" aria-hidden="true" />
              )}
              <span>{emailCopied ? 'Copied!' : 'Email'}</span>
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

      {/* Minimal non-popup controls when viewing the physical 3D Quest Card */}
      {selectedRepo && (
        <>
          <button
            type="button"
            onClick={() => closeAllModals(false)}
            className="dnd-paper-settle fixed top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#29211d] text-[#f6f1e6] border border-[#b99352]/75 font-mono text-[11px] font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap hover:bg-[#3d2e27] transition-colors"
            aria-label="Put quest card back on board"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Put Back</span>
          </button>

          <div className="dnd-paper-settle fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-1 bg-[#241d19]/92 border border-[#b99352]/65 px-2.5 py-2 sm:py-1.5 max-w-[95vw]">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleStepRepo(-1)}
                className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono text-[#f6f1e6] hover:bg-[#3a2f29] cursor-pointer whitespace-nowrap transition-colors"
                aria-label="Previous project"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>

              <span className="px-2 font-mono text-[11px] text-[#d6cfc2] tabular-nums whitespace-nowrap">
                {selectedRepoIndex + 1} / {projects.length}
              </span>

              <button
                type="button"
                onClick={() => handleStepRepo(1)}
                className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono text-[#f6f1e6] hover:bg-[#3a2f29] cursor-pointer whitespace-nowrap transition-colors"
                aria-label="Next project"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <span className="hidden sm:inline-block w-px h-4 bg-[#b99352]/40 mx-1" aria-hidden="true" />

            <div className="flex items-center gap-1.5">
              <a
                href={selectedRepo.repo.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#362b24] text-[#f6f1e6] border border-[#b99352]/55 font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap hover:bg-[#4a3a30] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>GitHub</span>
              </a>

              {selectedRepoLiveUrl && (
                <a
                  href={selectedRepoLiveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#6b211f] text-[#f6f1e6] border border-[#b99352]/65 font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap hover:bg-[#822826] transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Live Site</span>
                </a>
              )}
            </div>
          </div>
        </>
      )}

      {/* Minimal non-popup controls when inside the 3D Treasure Chest */}
      {chestOpen && (
        <>
          <button
            type="button"
            onClick={() => closeAllModals(true)}
            className="dnd-paper-settle fixed top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#29211d] text-[#f6f1e6] border border-[#b99352]/75 font-mono text-[11px] font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap hover:bg-[#3d2e27] transition-colors"
            aria-label="Close treasure chest and return to board"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close Chest</span>
          </button>
          <p className="pointer-events-none dnd-paper-settle fixed bottom-4 left-1/2 -translate-x-1/2 z-30 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-[#f2ca83] bg-[#24140b]/88 border border-[#b99352]/55 px-3.5 py-1.5 whitespace-nowrap">
            Click a badge to inspect · Esc to close
          </p>
        </>
      )}

      {/* Minimal non-popup controls for the live 3D Dice Tray Roll */}
      {diceOpen && (
        <>
          <button
            type="button"
            onClick={() => closeAllModals(true)}
            className="dnd-paper-settle fixed top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#29211d] text-[#f6f1e6] border border-[#b99352]/75 font-mono text-[11px] font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap hover:bg-[#3d2e27] transition-colors"
            aria-label="Leave dice tray and return to board"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Put Back</span>
          </button>

          <div className="dnd-paper-settle fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-wrap sm:flex-nowrap items-center justify-center gap-1 bg-[#241d19]/92 border border-[#b99352]/65 px-2.5 py-1.5 max-w-[95vw]">
            <div className="flex items-center gap-0.5">
              {DIE_LIST.map((die) => (
                <button
                  key={die}
                  type="button"
                  onClick={() => performDiceRoll(die)}
                  className={`px-2 py-1 font-mono text-[11px] font-semibold uppercase cursor-pointer whitespace-nowrap transition-colors ${
                    selectedDie === die
                      ? 'bg-[#b99352] text-[#1c130e]'
                      : 'text-[#e8decb] hover:bg-[#3a2f29]'
                  }`}
                >
                  {die}
                </button>
              ))}
            </div>

            <span className="hidden sm:inline-block w-px h-4 bg-[#b99352]/40 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => performDiceRoll(selectedDie)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#6b211f] text-[#f6f1e6] border border-[#b99352]/65 font-mono text-[11px] font-semibold tracking-wide uppercase cursor-pointer whitespace-nowrap hover:bg-[#822826] transition-colors"
            >
              <Dices className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Roll Again</span>
            </button>

            {rollHistory.length > 0 && (
              <span
                className="hidden md:inline-block pl-2 ml-0.5 border-l border-[#b99352]/35 font-mono text-[11px] text-[#d6cfc2] tabular-nums whitespace-nowrap"
                title="Recent rolls"
              >
                {rollHistory
                  .slice(0, 4)
                  .map((r) => r.value)
                  .join(' · ')}
              </span>
            )}
          </div>
        </>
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

      {/* Desktop Quest Board Drawer (browse all 6 repos visually alongside the 3D tabletop) */}
      {desktopQuestsOpen && !otherModalOpen && (
        <DesktopQuestDrawer
          projects={projects}
          onInspectRepo={handleSelectFromCarousel}
          onClose={() => setDesktopQuestsOpen(false)}
        />
      )}

      {/* One-Click Skimmer-Friendly Quick Read Resume View */}
      {quickReadOpen && (
        <QuickReadModal
          profile={PROFILE}
          projects={projects}
          certifications={CERTIFICATIONS}
          contactEmail={contactEmail}
          emailCopied={emailCopied}
          onCopyEmail={handleCopyEmail}
          onDownloadCv={handleDownloadCv}
          onInspectProject={handleSelectFromCarousel}
          onClose={() => setQuickReadOpen(false)}
        />
      )}
    </div>
  );
};

