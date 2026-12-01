import React from 'react';
import { Pause, Volume2, VolumeX, Zap, ArrowDown, ArrowUp } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onTouchAction: (action: 'jump' | 'dash' | 'slam', pressed: boolean) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onPause,
  onToggleMute,
  onTouchAction,
}) => {
  const dashReady = hud.dashReadyPct >= 0.99;

  return (
    <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Perimeter Status Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Integrity + Volt Dash */}
        <div className="flex flex-col gap-2 min-w-[150px]">
          <div className="flex items-center gap-2.5">
            {/* Battery HP cells */}
            <div className="flex items-center gap-1" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
              {Array.from({ length: hud.maxHp }).map((_, i) => {
                const active = i < hud.hp;
                return (
                  <span
                    key={i}
                    className={`inline-block w-5 h-3 rounded-[3px] border transition-colors duration-150 ${
                      active
                        ? 'bg-[#3DDC84] border-[#3DDC84]'
                        : 'bg-[#111922] border-slate-700'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold text-slate-200 tabular-nums whitespace-nowrap">
              HP {hud.hp}/{hud.maxHp}
            </span>
            {hud.hasShield && (
              <span className="text-xs font-semibold text-[#3DDC84] whitespace-nowrap">
                · SHIELD
              </span>
            )}
            {hud.overclockTimer > 0 && (
              <span className="text-xs font-semibold text-[#F59E0B] tabular-nums whitespace-nowrap">
                · 2X ({hud.overclockTimer}s)
              </span>
            )}
          </div>

          {/* Dash Meter */}
          <div className="flex items-center gap-2">
            <div className="w-28 h-2 rounded-sm bg-[#111922] border border-slate-700/80 overflow-hidden">
              <div
                className={`h-full transition-transform duration-75 origin-left ${
                  dashReady ? 'bg-[#3DDC84]' : 'bg-amber-400'
                }`}
                style={{ transform: `scaleX(${hud.dashReadyPct})` }}
              />
            </div>
            <span
              className={`text-[11px] font-semibold tracking-wide whitespace-nowrap ${
                dashReady ? 'text-[#3DDC84]' : 'text-slate-400'
              }`}
            >
              {dashReady ? 'DASH READY' : 'CHARGING'}
            </span>
          </div>
        </div>

        {/* Top-Center: Sector & Distance */}
        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-300 pt-0.5 whitespace-nowrap">
          <span className="text-slate-100 font-semibold">Sector {hud.sectorId}</span>
          <span aria-hidden="true">·</span>
          <span>{hud.sectorName}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-slate-200">{hud.distanceMeters.toLocaleString()}m</span>
        </div>

        {/* Top-Right: Score, Combo & Controls */}
        <div className="flex items-start gap-3">
          <div className="text-right">
            <div className="font-display font-extrabold text-2xl sm:text-3xl leading-none text-white tabular-nums tracking-tight">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs text-slate-400 tabular-nums">
              {hud.combo > 1 ? (
                <span className="text-[#F59E0B] font-bold">
                  Combo x{hud.combo * (hud.overclockTimer > 0 ? 2 : 1)}
                </span>
              ) : (
                <span>Best {hud.highScore.toLocaleString()}</span>
              )}
              <span className="sm:hidden" aria-hidden="true">·</span>
              <span className="sm:hidden">{hud.distanceMeters}m</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#111922]/90 border border-slate-700/70 text-slate-200 hover:border-slate-500 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#3DDC84]" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#111922]/90 border border-slate-700/70 text-slate-200 hover:border-slate-500 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Touch Controls for Mobile / Android Devices (hidden on large desktop mouse setups unless touch) */}
      <div className="flex items-end justify-between md:hidden pb-1">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onTouchAction('jump', true);
          }}
          onPointerUp={() => onTouchAction('jump', false)}
          onPointerCancel={() => onTouchAction('jump', false)}
          onPointerLeave={() => onTouchAction('jump', false)}
          aria-label="Jump"
          className="pointer-events-auto flex items-center justify-center w-16 h-16 rounded-full bg-[#111922]/85 border-2 border-[#3DDC84]/70 text-[#3DDC84] active:scale-95 transition-transform"
        >
          <ArrowUp className="w-7 h-7" />
        </button>

        <div className="flex items-center gap-3 pointer-events-auto">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onTouchAction('slam', true);
            }}
            onPointerUp={() => onTouchAction('slam', false)}
            onPointerCancel={() => onTouchAction('slam', false)}
            aria-label="Slam down"
            className="flex items-center justify-center w-14 h-14 rounded-full bg-[#111922]/85 border-2 border-slate-500/70 text-slate-200 active:scale-95 transition-transform"
          >
            <ArrowDown className="w-6 h-6" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onTouchAction('dash', true);
            }}
            aria-label="Volt Dash"
            className={`flex items-center justify-center w-16 h-16 rounded-full bg-[#111922]/85 border-2 active:scale-95 transition-transform ${
              dashReady ? 'border-[#F59E0B] text-[#F59E0B]' : 'border-slate-700 text-slate-500'
            }`}
          >
            <Zap className="w-7 h-7" />
          </button>
        </div>
      </div>
    </div>
  );
};
