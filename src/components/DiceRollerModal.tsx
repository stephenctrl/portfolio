import React from 'react';
import { Dices } from 'lucide-react';
import { DIE_LIST, DIE_SIDES, formatRollFlavor } from '../lib/dice';
import type { DiceRollResult, DieType, ScreenOrigin } from '../types/portfolio';
import { PixelScroll } from './PixelScroll';

interface DiceRollerModalProps {
  selectedDie: DieType;
  currentRoll: DiceRollResult;
  history: DiceRollResult[];
  origin: ScreenOrigin;
  onSelectDie: (die: DieType) => void;
  onRoll: (die?: DieType) => void;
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

export const DiceRollerModal: React.FC<DiceRollerModalProps> = ({
  selectedDie,
  currentRoll,
  history,
  origin,
  onSelectDie,
  onRoll,
  onClose,
}) => {
  const isNat20 = currentRoll.critical === 'nat20';
  const isNat1 = currentRoll.critical === 'nat1';

  return (
    <div
      className="dnd-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/72 p-4 md:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dice-modal-title"
    >
      <div
        className="dnd-scroll-enter w-full max-w-md"
        style={computeOriginOffset(origin)}
        onClick={(e) => e.stopPropagation()}
      >
        <PixelScroll
          variant="vertical"
          className="w-full"
          innerClassName="px-2 md:px-3 py-1"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3">
            <div>
              <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-1 inline-flex items-center gap-1.5">
                <Dices className="w-3.5 h-3.5" />
                <span>TAVERN DICE TRAY</span>
              </p>
              <h2
                id="dice-modal-title"
                className="dnd-pixel-text text-2xl font-bold text-[#2c1507] leading-tight"
              >
                Roll for Fate
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="dnd-wax-seal cursor-pointer shrink-0"
              aria-label="Close dice roller"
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

          {/* Roll Readout Stage */}
          <div
            className="border-[3px] border-[#4f260c] p-5 text-center mb-4"
            style={{
              background: isNat20 ? '#3a2a0b' : isNat1 ? '#3b1110' : '#24160e',
              boxShadow: 'inset 0 0 0 2px #8f4c1e, 3px 3px 0 #633312',
            }}
          >
            <p className="dnd-pixel-label text-[9px] text-[#e8c682] mb-1">
              {currentRoll.die.toUpperCase()} · 1–{DIE_SIDES[currentRoll.die]}
            </p>
            <div
              key={currentRoll.id}
              className="dnd-dice-pop inline-flex flex-col items-center"
            >
              <span
                className="font-mono text-6xl font-bold leading-none tabular-nums tracking-tight"
                style={{
                  color: isNat20 ? '#ffd859' : isNat1 ? '#ff7c6e' : '#fae8be',
                  textShadow: '3px 3px 0 #140a04',
                }}
              >
                {currentRoll.value}
              </span>
              {(isNat20 || isNat1) && (
                <span
                  className="mt-2 px-2 py-0.5 dnd-pixel-label text-[9px] border-2"
                  style={{
                    background: isNat20 ? '#b88218' : '#8c231b',
                    color: '#fff6d6',
                    borderColor: isNat20 ? '#ffd859' : '#ff9a8e',
                  }}
                >
                  {isNat20 ? 'CRITICAL NAT 20!' : 'FUMBLE NAT 1!'}
                </span>
              )}
            </div>
            <p className="dnd-pixel-body text-xs text-[#e8cf9b] mt-3">
              {formatRollFlavor(currentRoll.die, currentRoll.value)}
            </p>
          </div>

          {/* Polyhedral Die Selector */}
          <div className="mb-4">
            <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-2">Choose Polyhedral Die</p>
            <div className="grid grid-cols-6 gap-1.5">
              {DIE_LIST.map((die) => (
                <button
                  key={die}
                  type="button"
                  onClick={() => {
                    onSelectDie(die);
                    onRoll(die);
                  }}
                  className={`font-mono py-1.5 text-xs font-bold uppercase cursor-pointer ${
                    selectedDie === die ? 'dnd-tab-active' : 'dnd-parch-btn'
                  }`}
                >
                  {die}
                </button>
              ))}
            </div>
          </div>

          {/* Roll Action */}
          <button
            type="button"
            onClick={() => onRoll(selectedDie)}
            className="dnd-ink-btn dnd-pixel-text w-full inline-flex items-center justify-center gap-2 py-2.5 text-base font-bold cursor-pointer mb-4"
          >
            <Dices className="w-4 h-4" />
            <span>
              Roll <span className="font-mono text-sm uppercase">{selectedDie}</span> Again
            </span>
          </button>

          {/* Compact Roll History */}
          {history.length > 0 && (
            <>
              <div className="dnd-pixel-rule mb-3" aria-hidden="true" />
              <div>
                <p className="dnd-pixel-label text-[8px] text-[#5e2d0e] mb-2">Recent Rolls</p>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {history.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs px-2 py-1 bg-[#dfaf63]/55 border-b border-dashed border-[#8f4c1e]"
                    >
                      <span className="font-mono text-[10px] font-semibold text-[#5e2d0e]">
                        {item.die.toUpperCase()} · {item.timestamp}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          item.critical === 'nat20'
                            ? 'text-[#7c4e00]'
                            : item.critical === 'nat1'
                              ? 'text-[#8c231b]'
                              : 'text-[#2c1507]'
                        }`}
                      >
                        {item.value}
                        {item.critical === 'nat20' ? ' ★' : item.critical === 'nat1' ? ' !' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </PixelScroll>
      </div>
    </div>
  );
};
