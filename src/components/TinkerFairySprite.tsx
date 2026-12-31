import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTinkerLayers,
  buildTinkerPortraitData,
  evaluateTinkerFlightPath,
  type PixelRect,
  type TinkerFlightMood,
  type TinkerSpriteData,
} from '../lib/tinkerFairySprite';

export type TinkerMood = TinkerFlightMood;

interface TinkerFairySpriteProps {
  mood: TinkerMood;
  /** Optional wrapper element (e.g., the trigger button) that glides smoothly across the top-right corner */
  flightTargetRef?: React.RefObject<HTMLElement | null>;
  className?: string;
}

function LayerSvg({
  rects,
  w,
  h,
  className = '',
  style,
}: {
  rects: PixelRect[];
  w: number;
  h: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`pointer-events-none absolute inset-0 w-full h-full pixelated ${className}`}
      style={style}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {rects.map((r, idx) => (
        <rect key={idx} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
      ))}
    </svg>
  );
}

/**
 * Semi-3D extruded layered Tinker Bell pixel sprite rendered with CSS preserve-3d
 * (zero WebGL overhead, crisp Retina pixel art, independently hinged 3D flapping wings,
 * voxel side thickness, forward-floating glowing wand star, orbiting 3D pixie-dust,
 * and organic flight across the top-right corner of the screen).
 */
export const TinkerFairySprite: React.FC<TinkerFairySpriteProps> = ({
  mood,
  flightTargetRef,
  className = '',
}) => {
  const [blink, setBlink] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const actorRef = useRef<HTMLDivElement | null>(null);
  const leftWingRef = useRef<HTMLDivElement | null>(null);
  const rightWingRef = useRef<HTMLDivElement | null>(null);
  const sparkleRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const moodRef = useRef<TinkerMood>(mood);
  moodRef.current = mood;

  // Single-source-of-truth 3D layers (only rebuilds when eyes blink!)
  const layers = useMemo(() => buildTinkerLayers({ blink }), [blink]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Occasional gentle natural blink
  useEffect(() => {
    if (reducedMotion) return;
    let blinkTimeout: number | null = null;
    const interval = window.setInterval(() => {
      setBlink(true);
      blinkTimeout = window.setTimeout(() => setBlink(false), 140);
    }, 4200);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout !== null) window.clearTimeout(blinkTimeout);
    };
  }, [reducedMotion]);

  // Smooth 60fps compositor-only flight path, face-the-user turn damping & 3D wing kinematics (zero React re-renders!)
  useEffect(() => {
    const applySample = (tSec: number, isMobile: boolean, isReduced: boolean) => {
      const sample = evaluateTinkerFlightPath(tSec, moodRef.current, isMobile, isReduced);

      const targetEl = flightTargetRef?.current;
      if (targetEl) {
        targetEl.style.transform = `translate3d(${sample.x.toFixed(1)}px, ${sample.y.toFixed(1)}px, 0)`;
      }

      if (actorRef.current) {
        actorRef.current.style.transform =
          `scale(${sample.scale.toFixed(3)}) ` +
          `rotateX(${sample.rotateX.toFixed(1)}deg) ` +
          `rotateY(${sample.rotateY.toFixed(1)}deg) ` +
          `rotateZ(${sample.rotateZ.toFixed(1)}deg)`;
      }

      if (leftWingRef.current) {
        leftWingRef.current.style.transform = `translateZ(-10px) rotateY(${(-sample.wingAngleDeg).toFixed(1)}deg)`;
      }
      if (rightWingRef.current) {
        rightWingRef.current.style.transform = `translateZ(-10px) rotateY(${sample.wingAngleDeg.toFixed(1)}deg)`;
      }

      for (let i = 0; i < sample.sparkles.length; i++) {
        const el = sparkleRefs.current[i];
        if (!el) continue;
        const sp = sample.sparkles[i];
        el.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, ${sp.z.toFixed(1)}px) scale(${sp.scale.toFixed(2)})`;
        el.style.backgroundColor = sp.color;
      }
    };

    const checkMobile = () => window.innerWidth < 640;

    if (reducedMotion) {
      applySample(0, checkMobile(), true);
      return;
    }

    let rafId = 0;
    let lastMs = performance.now();
    let elapsedSec = 0.6;
    const initial = evaluateTinkerFlightPath(elapsedSec, moodRef.current, checkMobile(), false);
    let curX = initial.x;
    let curY = initial.y;
    let curRotX = initial.rotateX;
    let curRotY = initial.rotateY;
    let curRotZ = initial.rotateZ;
    let curScale = initial.scale;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      elapsedSec += dt;

      const isMobile = checkMobile();
      const sample = evaluateTinkerFlightPath(elapsedSec, moodRef.current, isMobile, false);

      // Smoothly damp X/Y position: glide freely when idle, stay settled under pointer when hovered,
      // and fly cleanly back home above the dialogue box tail when open!
      if (moodRef.current !== 'hover') {
        const followRate = 1 - Math.exp(-5.5 * dt);
        curX += (sample.x - curX) * followRate;
        curY += (sample.y - curY) * followRate;
      }

      // Smoothly turn Tinker Bell's 3D body to face the user when hovered, clicked, or chatting!
      const turnRate = 1 - Math.exp(-(moodRef.current === 'idle' ? 5.5 : 9.5) * dt);
      curRotX += (sample.rotateX - curRotX) * turnRate;
      curRotY += (sample.rotateY - curRotY) * turnRate;
      curRotZ += (sample.rotateZ - curRotZ) * turnRate;
      curScale += (sample.scale - curScale) * turnRate;

      const targetEl = flightTargetRef?.current;
      if (targetEl) {
        targetEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0)`;
      }

      if (actorRef.current) {
        actorRef.current.style.transform =
          `scale(${curScale.toFixed(3)}) ` +
          `rotateX(${curRotX.toFixed(1)}deg) ` +
          `rotateY(${curRotY.toFixed(1)}deg) ` +
          `rotateZ(${curRotZ.toFixed(1)}deg)`;
      }

      if (leftWingRef.current) {
        leftWingRef.current.style.transform = `translateZ(-10px) rotateY(${(-sample.wingAngleDeg).toFixed(1)}deg)`;
      }
      if (rightWingRef.current) {
        rightWingRef.current.style.transform = `translateZ(-10px) rotateY(${sample.wingAngleDeg.toFixed(1)}deg)`;
      }

      for (let i = 0; i < sample.sparkles.length; i++) {
        const el = sparkleRefs.current[i];
        if (!el) continue;
        const sp = sample.sparkles[i];
        el.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, ${sp.z.toFixed(1)}px) scale(${sp.scale.toFixed(2)})`;
        el.style.backgroundColor = sp.color;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    // Immediately render initial angled semi-3D pose before first rAF tick
    applySample(elapsedSec, checkMobile(), false);
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [flightTargetRef, reducedMotion]);

  // In reduced-motion mode, still turn Tinker Bell forward immediately when hovered/opened
  useEffect(() => {
    if (!reducedMotion) return;
    const sample = evaluateTinkerFlightPath(0, mood, window.innerWidth < 640, true);
    if (flightTargetRef?.current) {
      flightTargetRef.current.style.transform = `translate3d(${sample.x.toFixed(1)}px, ${sample.y.toFixed(1)}px, 0)`;
    }
    if (actorRef.current) {
      actorRef.current.style.transform =
        `scale(${sample.scale.toFixed(3)}) ` +
        `rotateX(${sample.rotateX.toFixed(1)}deg) ` +
        `rotateY(${sample.rotateY.toFixed(1)}deg) ` +
        `rotateZ(${sample.rotateZ.toFixed(1)}deg)`;
    }
  }, [mood, reducedMotion, flightTargetRef]);

  const auraOpacity =
    mood === 'thinking' ? 0.92 : mood === 'hover' ? 0.86 : mood === 'open' ? 0.72 : 0.62;

  return (
    <div
      className={`relative select-none ${className}`}
      style={{ perspective: '420px', perspectiveOrigin: '50% 45%' }}
    >
      {/* Soft warm pixie-dust aura behind sprite (pure CSS radial gradient, zero box edges) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-full transition-opacity duration-200"
        style={{
          opacity: auraOpacity,
          background:
            mood === 'thinking'
              ? 'radial-gradient(circle, rgba(255,232,122,0.58) 0%, rgba(125,226,255,0.28) 42%, rgba(255,214,92,0) 74%)'
              : 'radial-gradient(circle, rgba(255,224,112,0.46) 0%, rgba(125,218,255,0.18) 44%, rgba(255,204,80,0) 74%)',
        }}
      />

      {/* Sculpted Semi-3D preserved-depth Tinker Bell figurine */}
      <div
        ref={actorRef}
        className="relative z-10 w-full h-full will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: 'rotateX(6deg) rotateY(-18deg) rotateZ(-2deg)',
        }}
      >
        {/* 4 real 3D orbiting pixie-dust voxel specks passing behind & in front */}
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            ref={(el) => {
              sparkleRefs.current[i] = el;
            }}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 w-[4px] h-[4px] sm:w-[5px] sm:h-[5px] -ml-[2px] -mt-[2px] will-change-transform"
            style={{
              backgroundColor: i === 2 ? '#b8f4ff' : '#ffe47a',
              boxShadow: '0 0 6px rgba(255, 240, 160, 0.9)',
            }}
          />
        ))}

        {/* Hinged 3D left gossamer cyan wing */}
        <div
          ref={leftWingRef}
          className="pointer-events-none absolute inset-0 will-change-transform"
          style={{
            transformOrigin: '47.7% 39.6%',
            transform: 'translateZ(-10px) rotateY(-32deg)',
          }}
        >
          <LayerSvg rects={layers.leftWing} w={layers.width} h={layers.height} />
        </div>

        {/* Hinged 3D right gossamer cyan wing */}
        <div
          ref={rightWingRef}
          className="pointer-events-none absolute inset-0 will-change-transform"
          style={{
            transformOrigin: '52.2% 39.6%',
            transform: 'translateZ(-10px) rotateY(32deg)',
          }}
        >
          <LayerSvg rects={layers.rightWing} w={layers.width} h={layers.height} />
        </div>

        {/* Sculpted semantic 3D depth shells (part-matched hair, dress, skin & slipper shading!) */}
        <LayerSvg
          rects={layers.bodyBackDepth}
          w={layers.width}
          h={layers.height}
          style={{ transform: 'translateZ(-9px)', opacity: 0.99 }}
        />
        <LayerSvg
          rects={layers.bodyBackDepth}
          w={layers.width}
          h={layers.height}
          style={{ transform: 'translateZ(-6.75px)', opacity: 0.99 }}
        />
        <LayerSvg
          rects={layers.bodyDepth}
          w={layers.width}
          h={layers.height}
          style={{ transform: 'translateZ(-4.5px)', opacity: 0.99 }}
        />
        <LayerSvg
          rects={layers.bodyDepth}
          w={layers.width}
          h={layers.height}
          style={{ transform: 'translateZ(-2.25px)', opacity: 0.99 }}
        />

        {/* Crisp high-definition front Tinker Bell pixel face, hair, emerald leaf dress & pom-poms */}
        <LayerSvg
          rects={layers.bodyFront}
          w={layers.width}
          h={layers.height}
          className="drop-shadow-[0_3px_0_rgba(20,10,4,0.6)]"
          style={{ transform: 'translateZ(0px)' }}
        />

        {/* Subtle raised front relief (bun crown, bangs, face center, skirt ridge, front pom-pom) */}
        <LayerSvg
          rects={layers.bodyReliefFront}
          w={layers.width}
          h={layers.height}
          style={{ transform: 'translateZ(2.2px)' }}
        />

        {/* Forward-popped glowing star wand tip for crisp 3D depth parallax */}
        <LayerSvg
          rects={layers.wandStarFront}
          w={layers.width}
          h={layers.height}
          style={{
            transform: 'translateZ(5.5px)',
            filter: 'drop-shadow(0 0 5px rgba(255, 232, 128, 0.85))',
          }}
        />
      </div>
    </div>
  );
};

/**
 * Compact pixel Tinker Bell head portrait reused inside every fairy dialogue bubble.
 */
export const TinkerPortraitBadge: React.FC<{ className?: string }> = ({ className = '' }) => {
  const portrait: TinkerSpriteData = useMemo(() => buildTinkerPortraitData(), []);
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-[#1a2b20] border-2 border-[#c8a14c] ${className}`}
      style={{ boxShadow: 'inset 0 0 0 1px rgba(255,244,196,0.28)' }}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 0 ${portrait.width} ${portrait.height}`}
        className="w-full h-full pixelated"
        shapeRendering="crispEdges"
        aria-hidden="true"
        focusable="false"
      >
        {portrait.rects.map((r, idx) => (
          <rect key={idx} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
        ))}
      </svg>
    </span>
  );
};
