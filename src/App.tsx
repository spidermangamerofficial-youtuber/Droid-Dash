/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import { DroidDashEngine } from './game/engine';
import { GameState, HudSnapshot } from './game/types';

const TITLE_BACKDROP_SRC = '/src/assets/images/droid_dash_title_backdrop_1796107675960.jpg';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  highScore: 0,
  isNewBest: false,
  combo: 1,
  comboTimerPct: 0,
  hp: 3,
  maxHp: 3,
  hasShield: false,
  overclockTimer: 0,
  dashReadyPct: 1,
  sectorId: 1,
  sectorName: 'Boot Sequence',
  distanceMeters: 0,
  chipsCollected: 0,
  bugsSmashed: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DroidDashEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(false);
  const [backdropFailed, setBackdropFailed] = useState<boolean>(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sound = new SoundEngine();
    soundRef.current = sound;
    setMuted(sound.isMuted());

    const engine = new DroidDashEngine(
      canvas,
      sound,
      (snapshot) => setHud(snapshot),
      (nextState) => setGameState(nextState)
    );
    engineRef.current = engine;
    engine.startLoop();

    // Sync initial high score if stored
    try {
      const savedBest = parseInt(window.localStorage.getItem('droid_dash_high_score') || '0', 10);
      if (!Number.isNaN(savedBest) && savedBest > 0) {
        setHud((prev) => ({ ...prev, highScore: savedBest }));
      }
    } catch {
      // Ignore storage access errors
    }

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);

    const handleBlur = () => {
      engine.clearHeldInputs();
    };
    const handleVisibility = () => {
      engine.clearHeldInputs();
      if (document.hidden && engine.getState() === 'PLAYING') {
        engine.pauseGame();
      }
    };

    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const state = engine.getState();

      if (e.repeat) {
        // Keep held state alive without re-triggering edge actions
        return;
      }

      if (state === 'TITLE_MENU') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }

      if (state === 'GAME_OVER') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }

      if (state === 'PAUSED') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          engine.resumeGame();
        }
        return;
      }

      if (state === 'PLAYING') {
        switch (e.code) {
          case 'Space':
          case 'KeyW':
          case 'ArrowUp':
            e.preventDefault();
            engine.triggerInput('jump', true);
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
          case 'KeyE':
          case 'KeyK':
            e.preventDefault();
            engine.triggerInput('dash', true);
            break;
          case 'KeyS':
          case 'ArrowDown':
            e.preventDefault();
            engine.triggerInput('slam', true);
            break;
          case 'KeyA':
          case 'ArrowLeft':
            e.preventDefault();
            engine.triggerInput('left', true);
            break;
          case 'KeyD':
          case 'ArrowRight':
            e.preventDefault();
            engine.triggerInput('right', true);
            break;
          case 'Escape':
          case 'KeyP':
            e.preventDefault();
            engine.pauseGame();
            break;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      switch (e.code) {
        case 'Space':
        case 'KeyW':
        case 'ArrowUp':
          engine.triggerInput('jump', false);
          break;
        case 'KeyS':
        case 'ArrowDown':
          engine.triggerInput('slam', false);
          break;
        case 'KeyA':
        case 'ArrowLeft':
          engine.triggerInput('left', false);
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.triggerInput('right', false);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!soundRef.current) return;
    const nextMuted = soundRef.current.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleTouchAction = useCallback((action: 'jump' | 'dash' | 'slam', pressed: boolean) => {
    soundRef.current?.unlock();
    engineRef.current?.triggerInput(action, pressed);
  }, []);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || engine.getState() !== 'PLAYING') return;
    soundRef.current?.unlock();
    if (e.button === 2) {
      engine.triggerInput('dash', true);
    } else if (e.pointerType === 'mouse' && e.button === 0) {
      engine.triggerInput('jump', true);
    }
  }, []);

  const handleCanvasPointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || engine.getState() !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.button === 0) {
      engine.triggerInput('jump', false);
    }
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0B1117]">
      {/* Title Screen Key-Art Backdrop with CSS fallback */}
      {gameState === 'TITLE_MENU' && (
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(circle at 72% 45%, rgba(61, 220, 132, 0.14), transparent 55%), linear-gradient(180deg, #091017 0%, #111D29 100%)',
          }}
        >
          {!backdropFailed && (
            <img
              src={TITLE_BACKDROP_SRC}
              alt="Droid Dash circuit-board skyline"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="w-full h-full object-cover object-right opacity-95"
            />
          )}
          {/* Subtle contrast scrim on left 45% for clean legibility */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#091017]/90 via-[#091017]/45 to-transparent" />
        </div>
      )}

      {/* Isolated 60fps Game Canvas Container */}
      <div className="relative z-10 w-full h-full">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerUp={handleCanvasPointerUp}
          onContextMenu={(e) => e.preventDefault()}
          className="block w-full h-full touch-none"
        />
      </div>

      {/* State-driven Game Shell Overlays */}
      {gameState === 'TITLE_MENU' && (
        <TitleOverlay
          highScore={hud.highScore}
          muted={muted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {gameState === 'PLAYING' && (
        <GameHud
          hud={hud}
          muted={muted}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onTouchAction={handleTouchAction}
        />
      )}

      {(gameState === 'PAUSED' || gameState === 'GAME_OVER') && (
        <GameModals
          gameState={gameState}
          hud={hud}
          muted={muted}
          onResume={handleResume}
          onRestart={handleStart}
          onTitle={handleTitle}
          onToggleMute={handleToggleMute}
        />
      )}
    </main>
  );
}
