import React from 'react';
import { Play, RotateCcw, Home, Volume2, VolumeX } from 'lucide-react';
import { GameState, HudSnapshot } from '../game/types';

interface GameModalsProps {
  gameState: GameState;
  hud: HudSnapshot;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onToggleMute: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  gameState,
  hud,
  muted,
  onResume,
  onRestart,
  onTitle,
  onToggleMute,
}) => {
  if (gameState !== 'PAUSED' && gameState !== 'GAME_OVER') {
    return null;
  }

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#091017]/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-heading"
        className="w-full max-w-md rounded-xl bg-[#111922] border border-slate-700/80 p-6 sm:p-8 shadow-2xl"
      >
        {gameState === 'PAUSED' ? (
          <>
            <h2
              id="modal-heading"
              className="font-display font-bold text-2xl text-white tracking-tight mb-1"
            >
              Game Paused
            </h2>
            <p className="text-sm text-slate-400 mb-6">
              Sector {hud.sectorId} · {hud.sectorName} · {hud.distanceMeters.toLocaleString()}m
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#3DDC84] hover:bg-[#34c977] text-[#091017] font-display font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Game
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#3DDC84]" />}
                  {muted ? 'Unmute' : 'Sound On'}
                </button>
              </div>

              <button
                type="button"
                onClick={onTitle}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
              >
                <Home className="w-4 h-4" />
                Title Menu
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4 mb-1">
              <h2
                id="modal-heading"
                className="font-display font-bold text-2xl text-white tracking-tight"
              >
                Run Complete
              </h2>
              {hud.isNewBest && (
                <span className="text-xs font-bold text-[#F59E0B] tracking-wide">
                  NEW BEST
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400 mb-6">
              Reached Sector {hud.sectorId} · {hud.sectorName}
            </p>

            {/* Clean stats grid */}
            <div className="grid grid-cols-2 gap-y-4 gap-x-6 py-4 border-y border-slate-800 mb-6">
              <div>
                <div className="text-xs text-slate-400 mb-0.5">Final Score</div>
                <div className="font-display font-extrabold text-2xl text-[#3DDC84] tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-0.5">Best Score</div>
                <div className="font-display font-bold text-2xl text-slate-100 tabular-nums">
                  {hud.highScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-0.5">Distance</div>
                <div className="font-semibold text-base text-slate-200 tabular-nums">
                  {hud.distanceMeters.toLocaleString()}m
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-0.5">Bugs Smashed · Chips</div>
                <div className="font-semibold text-base text-slate-200 tabular-nums">
                  {hud.bugsSmashed} · {hud.chipsCollected}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#3DDC84] hover:bg-[#34c977] text-[#091017] font-display font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
              >
                <Home className="w-4 h-4" />
                Title Menu
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
