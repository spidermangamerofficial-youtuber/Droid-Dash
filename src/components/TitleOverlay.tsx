import React from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';

interface TitleOverlayProps {
  highScore: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  highScore,
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 lg:p-14 pointer-events-none">
      {/* Top-right quiet sound toggle */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#111922] border border-slate-700/70 text-slate-200 hover:border-emerald-400/60 hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5 text-[#3DDC84]" />}
        </button>
      </div>

      {/* Left-aligned editorial lockup over calm negative space */}
      <div className="max-w-lg my-auto pointer-events-auto">
        {/* Bespoke SVG Title Lockup */}
        <div className="mb-5">
          <svg
            viewBox="0 0 420 112"
            className="w-full max-w-[380px] h-auto"
            role="img"
            aria-label="Droid Dash"
          >
            {/* Emblem mark */}
            <g transform="translate(4, 12)">
              <rect x="0" y="30" width="44" height="34" rx="6" fill="#3DDC84" />
              <path d="M2 27 A20 20 0 0 1 42 27 Z" fill="#3DDC84" />
              <line x1="12" y1="12" x2="7" y2="3" stroke="#3DDC84" strokeWidth="3" strokeLinecap="round" />
              <line x1="32" y1="12" x2="37" y2="3" stroke="#3DDC84" strokeWidth="3" strokeLinecap="round" />
              <circle cx="15" cy="19" r="2.6" fill="#0B1117" />
              <circle cx="29" cy="19" r="2.6" fill="#0B1117" />
              {/* Circuit speed lines */}
              <line x1="-2" y1="42" x2="-14" y2="42" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="-2" y1="52" x2="-9" y2="52" stroke="#3DDC84" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Wordmark */}
            <text
              x="64"
              y="56"
              fill="#F8FAFC"
              fontFamily="Outfit, system-ui, sans-serif"
              fontWeight="800"
              fontSize="44"
              letterSpacing="-0.02em"
            >
              DROID
            </text>
            <text
              x="64"
              y="98"
              fill="#3DDC84"
              fontFamily="Outfit, system-ui, sans-serif"
              fontWeight="800"
              fontSize="44"
              letterSpacing="0.04em"
            >
              DASH
            </text>
            {/* Subtle circuit accent trace */}
            <path
              d="M210 86 L285 86 L298 73 L355 73"
              fill="none"
              stroke="#3DDC84"
              strokeWidth="2.5"
              strokeOpacity="0.55"
            />
            <circle cx="358" cy="73" r="3.5" fill="#F59E0B" />
          </svg>
        </div>

        <p className="text-slate-300 text-base sm:text-lg leading-relaxed mb-6 max-w-md">
          Sprint across an overclocked circuit skyline. Stomp Glitch Beetles, volt-dash through laser barriers, and chain data chips across three surging sectors.
        </p>

        {/* Clean unboxed metadata / legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-400 mb-7">
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[#F59E0B]" fill="currentColor" aria-hidden="true">
              <polygon points="8,1 14,4.5 14,11.5 8,15 2,11.5 2,4.5" />
            </svg>
            Data Chips
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[#EF4444]" fill="currentColor" aria-hidden="true">
              <path d="M2 11 A6 6 0 0 1 14 11 Z" />
            </svg>
            Stomp or Dash Bugs
          </span>
          {highScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#3DDC84] font-semibold tabular-nums">
                Best Score: {highScore.toLocaleString()}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onStart}
          className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#3DDC84] hover:bg-[#34c977] active:translate-y-px text-[#091017] font-display font-bold text-base tracking-tight transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Play className="w-4 h-4 fill-current" />
          Start Game
        </button>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-xs sm:text-sm text-slate-400 tracking-normal">
        Space / W Jump (Hold to Glide) · Shift / Right-Click Volt Dash · S Slam · A / D Nudge · Esc Pause
      </div>
    </div>
  );
};
