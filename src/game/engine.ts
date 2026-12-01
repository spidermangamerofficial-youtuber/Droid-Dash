import { SoundEngine } from './audio';
import {
  Afterimage,
  DataChip,
  Enemy,
  FloatingText,
  GameState,
  HudSnapshot,
  Particle,
  Platform,
  PlatformKind,
  PowerUp,
  SectorId,
  SectorTheme,
  Shockwave,
} from './types';

const LOGICAL_H = 720;
const HIGH_SCORE_KEY = 'droid_dash_high_score';

const SECTORS: Record<SectorId, SectorTheme> = {
  1: {
    id: 1,
    name: 'Boot Sequence',
    skyTop: '#091017',
    skyBottom: '#111D29',
    circuitAccent: '#3DDC84',
    circuitDim: 'rgba(61, 220, 132, 0.16)',
    platformTop: '#3DDC84',
    platformBody: '#1B2836',
  },
  2: {
    id: 2,
    name: 'Clock Boost',
    skyTop: '#0B111C',
    skyBottom: '#172334',
    circuitAccent: '#F59E0B',
    circuitDim: 'rgba(245, 158, 11, 0.16)',
    platformTop: '#F59E0B',
    platformBody: '#1F2937',
  },
  3: {
    id: 3,
    name: 'Kernel Surge',
    skyTop: '#100C16',
    skyBottom: '#1F1726',
    circuitAccent: '#FB7185',
    circuitDim: 'rgba(251, 113, 133, 0.17)',
    platformTop: '#38BDF8',
    platformBody: '#1C1F2B',
  },
};

interface SkylineTower {
  x: number;
  w: number;
  h: number;
  layer: 0 | 1;
  hasBeacon: boolean;
  traceOffset: number;
}

export interface InputActions {
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  slamPressed: boolean;
  moveLeftHeld: boolean;
  moveRightHeld: boolean;
}

export class DroidDashEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private onHudChange: (hud: HudSnapshot) => void;
  private onStateChange: (state: GameState) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private gameState: GameState = 'TITLE_MENU';

  private logicalW = 1280;
  private dpr = 1;

  // World & progression
  private worldSpeed = 350;
  private distancePx = 0;
  private score = 0;
  private highScore = 0;
  private isNewBest = false;
  private combo = 1;
  private comboTimer = 0;
  private chipsCollected = 0;
  private bugsSmashed = 0;
  private sectorId: SectorId = 1;
  private sectorBannerTimer = 0;
  private sectorBannerName = '';

  // Camera & Juice
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private shakeX = 0;
  private shakeY = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#FFFFFF';

  // Player
  private player = {
    x: 280,
    y: 440,
    w: 44,
    h: 52,
    vx: 0,
    vy: 0,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    doubleJumpAvailable: true,
    fromBoostPad: false,
    dashTimer: 0,
    dashCooldown: 0,
    dashMaxCooldown: 1.5,
    slamming: false,
    hp: 3,
    maxHp: 3,
    hasShield: false,
    overclockTimer: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
    scaleX: 1,
    scaleY: 1,
    runCycle: 0,
    blinkTimer: 2.5,
    antennaSpring: 0,
  };

  // Input state
  private held = {
    jump: false,
    left: false,
    right: false,
    down: false,
  };
  private justPressed = {
    jump: false,
    dash: false,
    slam: false,
  };

  // Entities
  private platforms: Platform[] = [];
  private chips: DataChip[] = [];
  private powerUps: PowerUp[] = [];
  private enemies: Enemy[] = [];
  private afterimages: Afterimage[] = [];
  private towers: SkylineTower[] = [];
  private nextSpawnX = 0;
  private nextEnemyId = 1;
  private lastPlatformY = 540;

  // Object pools
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];

  // HUD throttling (only emit when values change)
  private lastHudKey = '';
  private hudSyncAccum = 0;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    onHudChange: (hud: HudSnapshot) => void,
    onStateChange: (state: GameState) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.sound = sound;
    this.onHudChange = onHudChange;
    this.onStateChange = onStateChange;

    try {
      const stored = window.localStorage.getItem(HIGH_SCORE_KEY);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!Number.isNaN(parsed)) this.highScore = parsed;
      }
    } catch {
      this.highScore = 0;
    }

    // Initialize pools
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        life: 0,
        maxLife: 1,
        color: '#3DDC84',
        gravity: 0,
        shape: 'SQUARE',
      });
    }
    for (let i = 0; i < 18; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 90,
        life: 0,
        maxLife: 0.3,
        color: '#3DDC84',
      });
    }
    for (let i = 0; i < 24; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -50,
        text: '',
        color: '#F59E0B',
        life: 0,
        maxLife: 0.7,
      });
    }

    this.initSkyline();
    this.resetWorldForTitle();
    this.resize();
  }

  private initSkyline(): void {
    this.towers = [];
    for (let layer = 0 as 0 | 1; layer <= 1; layer = (layer + 1) as 0 | 1) {
      let x = -120;
      while (x < 2400) {
        const w = layer === 0 ? 70 + Math.random() * 90 : 55 + Math.random() * 75;
        const h = layer === 0 ? 180 + Math.random() * 240 : 120 + Math.random() * 190;
        this.towers.push({
          x,
          w,
          h,
          layer,
          hasBeacon: Math.random() > 0.55,
          traceOffset: Math.random() * 40,
        });
        x += w + 18 + Math.random() * 45;
      }
    }
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const viewW = rect ? Math.max(320, rect.width) : window.innerWidth;
    const viewH = rect ? Math.max(320, rect.height) : window.innerHeight;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(viewW * this.dpr);
    this.canvas.height = Math.round(viewH * this.dpr);

    const aspect = viewW / viewH;
    this.logicalW = Math.max(560, Math.min(1480, Math.round(LOGICAL_H * aspect)));
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public getState(): GameState {
    return this.gameState;
  }

  public startGame(): void {
    this.sound.unlock();
    this.resetWorldForRun();
    this.gameState = 'PLAYING';
    this.onStateChange('PLAYING');
    this.emitHud(true);
    this.sound.playSectorUp();
  }

  public pauseGame(): void {
    if (this.gameState !== 'PLAYING') return;
    this.clearHeldInputs();
    this.gameState = 'PAUSED';
    this.onStateChange('PAUSED');
  }

  public resumeGame(): void {
    if (this.gameState !== 'PAUSED') return;
    this.sound.unlock();
    this.lastTime = performance.now();
    this.gameState = 'PLAYING';
    this.onStateChange('PLAYING');
  }

  public returnToTitle(): void {
    this.clearHeldInputs();
    this.resetWorldForTitle();
    this.gameState = 'TITLE_MENU';
    this.onStateChange('TITLE_MENU');
    this.emitHud(true);
  }

  public clearHeldInputs(): void {
    this.held.jump = false;
    this.held.left = false;
    this.held.right = false;
    this.held.down = false;
    this.justPressed.jump = false;
    this.justPressed.dash = false;
    this.justPressed.slam = false;
  }

  public triggerInput(action: 'jump' | 'dash' | 'slam' | 'left' | 'right', pressed: boolean): void {
    if (action === 'jump') {
      if (pressed && !this.held.jump) {
        this.justPressed.jump = true;
      }
      this.held.jump = pressed;
    } else if (action === 'dash') {
      if (pressed) {
        this.justPressed.dash = true;
      }
    } else if (action === 'slam') {
      if (pressed && !this.held.down) {
        this.justPressed.slam = true;
      }
      this.held.down = pressed;
    } else if (action === 'left') {
      this.held.left = pressed;
    } else if (action === 'right') {
      this.held.right = pressed;
    }
  }

  private resetWorldForTitle(): void {
    this.score = 0;
    this.isNewBest = false;
    this.combo = 1;
    this.comboTimer = 0;
    this.distancePx = 0;
    this.chipsCollected = 0;
    this.bugsSmashed = 0;
    this.sectorId = 1;
    this.worldSpeed = 280;
    this.platforms = [
      {
        x: -100,
        y: 560,
        w: 2200,
        h: 180,
        kind: 'SOLID',
        crumbleTimer: 0,
        crumbling: false,
        dropOffset: 0,
      },
    ];
    this.chips = [];
    this.powerUps = [];
    this.enemies = [];
    this.afterimages = [];
    this.clearPools();

    this.player.x = Math.round(this.logicalW * 0.68);
    this.player.y = 560 - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.hp = 3;
    this.player.hasShield = false;
    this.player.overclockTimer = 0;
    this.player.invulnTimer = 0;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.scaleX = 1;
    this.player.scaleY = 1;
  }

  private resetWorldForRun(): void {
    this.score = 0;
    this.isNewBest = false;
    this.combo = 1;
    this.comboTimer = 0;
    this.distancePx = 0;
    this.chipsCollected = 0;
    this.bugsSmashed = 0;
    this.sectorId = 1;
    this.worldSpeed = 345;
    this.sectorBannerTimer = 2.0;
    this.sectorBannerName = SECTORS[1].name;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.screenFlashAlpha = 0;

    this.platforms = [];
    this.chips = [];
    this.powerUps = [];
    this.enemies = [];
    this.afterimages = [];
    this.clearPools();

    // Safe opening runway
    this.platforms.push({
      x: -80,
      y: 540,
      w: 1120,
      h: 220,
      kind: 'SOLID',
      crumbleTimer: 0,
      crumbling: false,
      dropOffset: 0,
    });
    this.lastPlatformY = 540;
    this.nextSpawnX = 1040;

    // Tutorial arc of chips on opening runway
    for (let i = 0; i < 5; i++) {
      this.chips.push({
        x: 540 + i * 56,
        y: 472 - Math.sin((i / 4) * Math.PI) * 58,
        radius: 13,
        collected: false,
        bobPhase: i * 0.6,
      });
    }

    this.player.x = Math.round(this.logicalW * 0.24);
    this.player.y = 540 - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.coyoteTimer = 0;
    this.player.jumpBufferTimer = 0;
    this.player.doubleJumpAvailable = true;
    this.player.fromBoostPad = false;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.slamming = false;
    this.player.hp = 3;
    this.player.hasShield = false;
    this.player.overclockTimer = 0;
    this.player.invulnTimer = 0;
    this.player.hitFlashTimer = 0;
    this.player.scaleX = 1;
    this.player.scaleY = 1;

    this.ensurePlatformsAhead();
  }

  private clearPools(): void {
    for (const p of this.particles) p.active = false;
    for (const s of this.shockwaves) s.active = false;
    for (const t of this.floatingTexts) t.active = false;
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.gameState === 'TITLE_MENU') {
      // Ambient idle jog on Title screen
      this.player.x = Math.round(this.logicalW * 0.68);
      this.player.y = 560 - this.player.h;
      this.player.runCycle += dt * 9.5;
      this.player.blinkTimer -= dt;
      if (this.player.blinkTimer <= -0.12) {
        this.player.blinkTimer = 2.4 + Math.random() * 2.2;
      }
      this.updateSkyline(dt, 140);
      if (Math.random() < dt * 16) {
        this.spawnParticle(
          this.player.x + 8,
          this.player.y + this.player.h - 3,
          -90 - Math.random() * 60,
          -20 - Math.random() * 40,
          3.5,
          0.35,
          '#3DDC84',
          120,
          'SQUARE'
        );
      }
      this.updateParticles(dt);
      return;
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    // Screen flash & shake decay even during hitstop
    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 3.5);
    }
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 36);
      this.shakeX = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeIntensity;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.25);
      this.updateShockwaves(dt * 0.45);
      return;
    }

    // Distance & Difficulty Ramp
    const distMeters = Math.floor(this.distancePx / 28);
    const targetSector: SectorId = distMeters >= 1500 ? 3 : distMeters >= 620 ? 2 : 1;
    if (targetSector !== this.sectorId) {
      this.sectorId = targetSector;
      this.sectorBannerName = SECTORS[targetSector].name;
      this.sectorBannerTimer = 2.4;
      this.sound.playSectorUp();
      this.spawnShockwave(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 160, SECTORS[targetSector].circuitAccent);
      this.emitHud(true);
    }

    if (this.sectorBannerTimer > 0) {
      this.sectorBannerTimer = Math.max(0, this.sectorBannerTimer - dt);
    }

    const baseSpeed = Math.min(585, 345 + distMeters * 0.13);
    const dashBoost = this.player.dashTimer > 0 ? 440 : 0;
    const overclockBoost = this.player.overclockTimer > 0 ? 55 : 0;
    this.worldSpeed = baseSpeed + dashBoost + overclockBoost;

    this.distancePx += this.worldSpeed * dt;
    this.score += (this.worldSpeed * dt * 0.045) * this.getScoreMultiplier();

    if (this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
      this.isNewBest = true;
    }

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Overclock & Invuln timers
    if (this.player.overclockTimer > 0) {
      this.player.overclockTimer = Math.max(0, this.player.overclockTimer - dt);
    }
    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    }
    if (this.player.hitFlashTimer > 0) {
      this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    }

    this.updateSkyline(dt, this.worldSpeed);
    this.updatePlayer(dt);
    this.updatePlatforms(dt);
    this.updateCollectibles(dt);
    this.updateEnemies(dt);
    this.ensurePlatformsAhead();
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);

    // Clear edge triggers
    this.justPressed.jump = false;
    this.justPressed.dash = false;
    this.justPressed.slam = false;

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this.emitHud(false);
    }
  }

  private getScoreMultiplier(): number {
    return this.combo * (this.player.overclockTimer > 0 ? 2 : 1);
  }

  private updateSkyline(dt: number, speed: number): void {
    for (const tower of this.towers) {
      const parallax = tower.layer === 0 ? 0.14 : 0.3;
      tower.x -= speed * parallax * dt;
      if (tower.x + tower.w < -160) {
        let maxX = 0;
        for (const t of this.towers) {
          if (t.layer === tower.layer && t.x + t.w > maxX) {
            maxX = t.x + t.w;
          }
        }
        tower.x = Math.max(this.logicalW + 80, maxX) + 20 + Math.random() * 48;
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    // Blinking eyes
    p.blinkTimer -= dt;
    if (p.blinkTimer <= -0.11) {
      p.blinkTimer = 2.2 + Math.random() * 2.5;
    }

    // Cooldowns
    if (p.dashCooldown > 0) {
      const rechargeRate = p.overclockTimer > 0 ? 2.1 : 1.0;
      p.dashCooldown = Math.max(0, p.dashCooldown - dt * rechargeRate);
    }

    // Horizontal micro-positioning
    const moveDir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    const minX = this.logicalW * 0.1;
    const maxX = this.logicalW * 0.54;
    if (p.dashTimer <= 0) {
      p.x += moveDir * 290 * dt;
      if (moveDir === 0) {
        // Gently recenter toward comfortable pocket
        const homeX = this.logicalW * 0.24;
        p.x += (homeX - p.x) * Math.min(1, dt * 1.4);
      }
    }
    p.x = Math.max(minX, Math.min(maxX, p.x));

    // Jump buffering & Coyote time
    if (this.justPressed.jump) {
      p.jumpBufferTimer = 0.13;
    } else if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.grounded) {
      p.coyoteTimer = 0.11;
      p.doubleJumpAvailable = true;
      p.slamming = false;
      p.fromBoostPad = false;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Trigger Volt Dash
    if (this.justPressed.dash && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = 0.21;
      p.dashCooldown = p.dashMaxCooldown;
      p.vy = 0;
      p.slamming = false;
      p.doubleJumpAvailable = true;
      p.scaleX = 1.38;
      p.scaleY = 0.68;
      this.shakeIntensity = Math.max(this.shakeIntensity, 4.5);
      this.sound.playDash();
      this.spawnBurst(p.x + p.w * 0.2, p.y + p.h * 0.5, 14, '#3DDC84', 240);
      this.spawnShockwave(p.x + p.w / 2, p.y + p.h / 2, 72, '#3DDC84');
    }

    // Trigger Fast-Fall Slam
    if (this.justPressed.slam && !p.grounded && p.dashTimer <= 0 && !p.slamming) {
      p.slamming = true;
      p.vy = Math.max(p.vy, 980);
      p.scaleX = 0.72;
      p.scaleY = 1.34;
      this.sound.playSlam();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.2, 8, '#38BDF8', 160);
    }

    // Execute Jump (Ground/Coyote or Double Jump)
    if (p.jumpBufferTimer > 0) {
      if (p.coyoteTimer > 0) {
        p.vy = -765;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.dashTimer = 0;
        p.scaleX = 0.76;
        p.scaleY = 1.28;
        this.sound.playJump(false);
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 9, '#3DDC84', 150);
      } else if (p.doubleJumpAvailable) {
        p.vy = -685;
        p.doubleJumpAvailable = false;
        p.jumpBufferTimer = 0;
        p.slamming = false;
        p.dashTimer = 0;
        p.scaleX = 0.78;
        p.scaleY = 1.26;
        this.sound.playJump(true);
        this.spawnShockwave(p.x + p.w * 0.5, p.y + p.h, 52, '#3DDC84');
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 12, '#3DDC84', 190);
      }
    }

    // Variable jump height cut
    if (!this.held.jump && p.vy < -240 && !p.fromBoostPad && p.dashTimer <= 0) {
      p.vy *= Math.pow(0.06, dt * 8);
    }

    // Dash active vs Gravity
    const prevY = p.y;
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vy = 0;
      if (Math.random() < dt * 42) {
        this.afterimages.push({
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          alpha: 0.55,
          scaleX: p.scaleX,
          scaleY: p.scaleY,
        });
      }
    } else {
      const gravity = p.slamming ? 3200 : 1960;
      p.vy += gravity * dt;
      // Subtle jetpack glide when holding jump while falling
      if (this.held.jump && p.vy > 190 && !p.slamming) {
        p.vy = Math.min(p.vy, 240);
        if (Math.random() < dt * 24) {
          this.spawnParticle(
            p.x + p.w * 0.25,
            p.y + p.h * 0.85,
            -90,
            140 + Math.random() * 80,
            3.5,
            0.22,
            '#3DDC84',
            0,
            'CIRCLE'
          );
        }
      }
      p.y += p.vy * dt;
    }

    // Platform collision resolution (sweep from prevY)
    const wasGrounded = p.grounded;
    p.grounded = false;

    if (p.vy >= 0) {
      const prevBottom = prevY + p.h;
      const newBottom = p.y + p.h;
      for (const plat of this.platforms) {
        if (plat.dropOffset > 90) continue;
        const platTop = plat.y + plat.dropOffset;
        const overlapX = p.x + p.w - 8 > plat.x && p.x + 8 < plat.x + plat.w;
        if (overlapX && prevBottom <= platTop + 14 && newBottom >= platTop) {
          p.y = platTop - p.h;
          const impactVy = p.vy;
          p.vy = 0;
          p.grounded = true;

          if (plat.kind === 'BOOST') {
            p.vy = -1020;
            p.grounded = false;
            p.fromBoostPad = true;
            p.doubleJumpAvailable = true;
            p.slamming = false;
            p.scaleX = 0.7;
            p.scaleY = 1.38;
            this.sound.playBoostPad();
            this.spawnShockwave(p.x + p.w * 0.5, platTop, 74, '#3DDC84');
            this.spawnBurst(p.x + p.w * 0.5, platTop, 16, '#3DDC84', 240);
          } else {
            if (plat.kind === 'CRUMBLE' && !plat.crumbling) {
              plat.crumbling = true;
              plat.crumbleTimer = 0.48;
            }
            if (!wasGrounded) {
              const squash = Math.min(0.35, impactVy / 2200);
              p.scaleX = 1 + squash;
              p.scaleY = 1 - squash * 0.85;
              this.spawnBurst(p.x + p.w * 0.5, platTop, p.slamming ? 18 : 7, '#94A3B8', p.slamming ? 260 : 120);
              if (p.slamming) {
                this.shakeIntensity = Math.max(this.shakeIntensity, 7);
                this.spawnShockwave(p.x + p.w * 0.5, platTop, 95, '#38BDF8');
              }
            }
          }
          break;
        }
      }
    }

    // Running animation & dust
    if (p.grounded) {
      p.runCycle += dt * (this.worldSpeed / 32);
      if (Math.random() < dt * 15) {
        this.spawnParticle(
          p.x + 8,
          p.y + p.h - 2,
          -this.worldSpeed * 0.35,
          -20 - Math.random() * 45,
          3,
          0.26,
          '#64748B',
          140,
          'SQUARE'
        );
      }
    }

    // Spring squash & stretch back to (1, 1)
    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 15);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 15);
    const targetAntenna = Math.max(-0.5, Math.min(0.5, -p.vy * 0.00055));
    p.antennaSpring += (targetAntenna - p.antennaSpring) * Math.min(1, dt * 14);

    // Chasm rescue / pitfall damage
    if (p.y > LOGICAL_H + 55) {
      this.handlePitfall();
    }
  }

  private handlePitfall(): void {
    const p = this.player;
    p.hp -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.sound.playHit();
    this.shakeIntensity = 12;
    this.screenFlashAlpha = 0.35;
    this.screenFlashColor = '#EF4444';

    if (p.hp <= 0) {
      this.triggerGameOver();
      return;
    }

    // Rescue onto nearest upcoming or current platform
    let rescuePlat = this.platforms.find((pl) => pl.x + pl.w > p.x + 40 && pl.dropOffset < 20);
    if (!rescuePlat) {
      rescuePlat = {
        x: p.x - 40,
        y: 520,
        w: 360,
        h: 200,
        kind: 'SOLID',
        crumbleTimer: 0,
        crumbling: false,
        dropOffset: 0,
      };
      this.platforms.push(rescuePlat);
    }
    p.x = Math.max(this.logicalW * 0.18, Math.min(rescuePlat.x + rescuePlat.w * 0.5, this.logicalW * 0.4));
    p.y = rescuePlat.y - p.h - 140;
    p.vy = -120;
    p.invulnTimer = 1.6;
    p.doubleJumpAvailable = true;
    this.spawnShockwave(p.x + p.w / 2, p.y + p.h / 2, 85, '#F59E0B');
    this.emitHud(true);
  }

  private updatePlatforms(dt: number): void {
    for (const plat of this.platforms) {
      plat.x -= this.worldSpeed * dt;
      if (plat.crumbling) {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.dropOffset += 680 * dt;
        }
      }
    }
    this.nextSpawnX -= this.worldSpeed * dt;
    this.platforms = this.platforms.filter((p) => p.x + p.w > -220 && p.dropOffset < 420);
  }

  private ensurePlatformsAhead(): void {
    const spawnThreshold = this.logicalW + 520;
    while (this.nextSpawnX < spawnThreshold) {
      const distMeters = Math.floor(this.distancePx / 28);
      const maxJumpGap = Math.min(250, 115 + distMeters * 0.08);
      const gap = 85 + Math.random() * maxJumpGap;
      const startX = this.nextSpawnX + gap;

      const deltaY = (Math.random() - 0.48) * 140;
      const y = Math.max(310, Math.min(590, this.lastPlatformY + deltaY));
      const w = 230 + Math.random() * 340;

      let kind: PlatformKind = 'SOLID';
      const roll = Math.random();
      if (this.sectorId >= 2 && roll > 0.84) {
        kind = 'BOOST';
      } else if (this.sectorId >= 2 && roll < 0.22 && w < 380) {
        kind = 'CRUMBLE';
      }

      this.platforms.push({
        x: startX,
        y,
        w,
        h: LOGICAL_H - y + 60,
        kind,
        crumbleTimer: 0,
        crumbling: false,
        dropOffset: 0,
      });

      // Chips arc over the gap
      const arcSteps = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < arcSteps; i++) {
        const t = (i + 1) / (arcSteps + 1);
        const cx = this.nextSpawnX + gap * t;
        const cy = Math.min(this.lastPlatformY, y) - 70 - Math.sin(t * Math.PI) * 58;
        this.chips.push({
          x: cx,
          y: cy,
          radius: 13,
          collected: false,
          bobPhase: Math.random() * Math.PI * 2,
        });
      }

      // Occasional elevated skybridge above wide gaps/decks
      if (Math.random() > 0.62 && y > 400) {
        const skyW = 160 + Math.random() * 140;
        const skyY = y - 145;
        const skyX = startX + 40;
        this.platforms.push({
          x: skyX,
          y: skyY,
          w: skyW,
          h: 22,
          kind: 'SOLID',
          crumbleTimer: 0,
          crumbling: false,
          dropOffset: 0,
        });
        for (let i = 0; i < 3; i++) {
          this.chips.push({
            x: skyX + 35 + i * 44,
            y: skyY - 38,
            radius: 13,
            collected: false,
            bobPhase: i * 0.7,
          });
        }
      }

      // PowerUp spawn (rare & rewarding)
      if (Math.random() > 0.86) {
        const kindPower = !this.player.hasShield && Math.random() > 0.42 ? 'SHIELD' : 'OVERCLOCK';
        this.powerUps.push({
          x: startX + w * 0.5,
          y: y - 110,
          radius: 18,
          kind: kindPower,
          collected: false,
          bobPhase: Math.random() * Math.PI * 2,
        });
      }

      // Enemy / Hazard Encounters
      if (kind === 'SOLID' && w > 260) {
        const hazardRoll = Math.random();
        if (hazardRoll < 0.48) {
          // Glitch Beetle patrolling the deck
          this.enemies.push({
            id: this.nextEnemyId++,
            kind: 'BEETLE',
            x: startX + w * 0.55,
            y: y - 34,
            w: 44,
            h: 34,
            vx: -75 - this.sectorId * 15,
            vy: 0,
            baseY: y - 34,
            patrolMinX: startX + 24,
            patrolMaxX: startX + w - 68,
            phase: Math.random() * Math.PI * 2,
            state: 'ACTIVE',
            stateTimer: 0,
            alive: true,
            flashTimer: 0,
          });
        } else if (hazardRoll < 0.74 && this.sectorId >= 1) {
          // Volt Pylon with clear charge telegraph
          this.enemies.push({
            id: this.nextEnemyId++,
            kind: 'PYLON',
            x: startX + w * 0.5,
            y: y - 132,
            w: 26,
            h: 132,
            vx: 0,
            vy: 0,
            baseY: y - 132,
            patrolMinX: 0,
            patrolMaxX: 0,
            phase: Math.random() * 1.2,
            state: 'IDLE',
            stateTimer: 0.7 + Math.random() * 0.6,
            alive: true,
            flashTimer: 0,
          });
        }
      }

      // Seeker Wasp aerial enemy from Sector 2+ (or occasional late Sector 1)
      if ((this.sectorId >= 2 || distMeters > 320) && Math.random() < 0.34 + this.sectorId * 0.08) {
        const waspY = Math.max(200, Math.min(460, y - 130 - Math.random() * 70));
        this.enemies.push({
          id: this.nextEnemyId++,
          kind: 'WASP',
          x: startX + w + 160,
          y: waspY,
          w: 42,
          h: 34,
          vx: 0,
          vy: 0,
          baseY: waspY,
          patrolMinX: 0,
          patrolMaxX: 0,
          phase: Math.random() * Math.PI * 2,
          state: 'IDLE',
          stateTimer: 0,
          alive: true,
          flashTimer: 0,
        });
      }

      this.lastPlatformY = y;
      this.nextSpawnX = startX + w;
    }
  }

  private updateCollectibles(dt: number): void {
    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;
    const magnetRadius = this.player.overclockTimer > 0 ? 185 : 58;

    for (const chip of this.chips) {
      chip.x -= this.worldSpeed * dt;
      chip.bobPhase += dt * 4.5;
      if (chip.collected) continue;

      const dx = px - chip.x;
      const dy = py - chip.y;
      const dist = Math.hypot(dx, dy);

      if (dist < magnetRadius) {
        chip.x += (dx / Math.max(1, dist)) * 520 * dt;
        chip.y += (dy / Math.max(1, dist)) * 520 * dt;
      }

      if (dist < chip.radius + 26) {
        chip.collected = true;
        this.chipsCollected += 1;
        this.combo = Math.min(12, this.combo + 1);
        this.comboTimer = 3.1;
        const pts = 50 * this.getScoreMultiplier();
        this.score += pts;
        this.sound.playChip(this.combo);
        this.spawnBurst(chip.x, chip.y, 7, '#F59E0B', 150);
        this.spawnFloatingText(chip.x, chip.y - 12, `+${pts}`, '#FBBF24');
      }
    }
    this.chips = this.chips.filter((c) => !c.collected && c.x > -80);

    for (const pu of this.powerUps) {
      pu.x -= this.worldSpeed * dt;
      pu.bobPhase += dt * 3.8;
      if (pu.collected) continue;

      const dist = Math.hypot(px - pu.x, py - pu.y);
      if (dist < pu.radius + 28) {
        pu.collected = true;
        this.sound.playPowerup();
        if (pu.kind === 'SHIELD') {
          this.player.hasShield = true;
          this.spawnShockwave(px, py, 95, '#3DDC84');
          this.spawnFloatingText(pu.x, pu.y - 16, 'SHIELD READY', '#3DDC84');
        } else {
          this.player.overclockTimer = 6.5;
          this.player.dashCooldown = 0;
          this.spawnShockwave(px, py, 110, '#F59E0B');
          this.spawnFloatingText(pu.x, pu.y - 16, 'OVERCLOCK 2X', '#FBBF24');
        }
        this.emitHud(true);
      }
    }
    this.powerUps = this.powerUps.filter((pu) => !pu.collected && pu.x > -80);
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const pCenterX = p.x + p.w * 0.5;
    const pCenterY = p.y + p.h * 0.5;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.x -= this.worldSpeed * dt;
      enemy.patrolMinX -= this.worldSpeed * dt;
      enemy.patrolMaxX -= this.worldSpeed * dt;
      enemy.phase += dt * 6;

      if (enemy.kind === 'BEETLE') {
        enemy.x += enemy.vx * dt;
        if (enemy.x < enemy.patrolMinX) {
          enemy.x = enemy.patrolMinX;
          enemy.vx = Math.abs(enemy.vx);
        } else if (enemy.x > enemy.patrolMaxX) {
          enemy.x = enemy.patrolMaxX;
          enemy.vx = -Math.abs(enemy.vx);
        }
      } else if (enemy.kind === 'WASP') {
        if (enemy.state === 'IDLE') {
          enemy.y = enemy.baseY + Math.sin(enemy.phase) * 14;
          if (enemy.x < this.logicalW * 0.92 && enemy.x > p.x + 180) {
            enemy.state = 'WINDUP';
            enemy.stateTimer = 0.95;
          }
        } else if (enemy.state === 'WINDUP') {
          // Hover & track player Y gently during lock-on telegraph
          enemy.x += this.worldSpeed * 0.72 * dt;
          enemy.y += (pCenterY - enemy.h * 0.5 - enemy.y) * Math.min(1, dt * 3.5);
          enemy.stateTimer -= dt;
          if (enemy.stateTimer <= 0) {
            enemy.state = 'ACTIVE';
            enemy.vx = -580 - this.sectorId * 55;
          }
        } else if (enemy.state === 'ACTIVE') {
          enemy.x += enemy.vx * dt;
        }
      } else if (enemy.kind === 'PYLON') {
        enemy.stateTimer -= dt;
        if (enemy.state === 'IDLE' && enemy.stateTimer <= 0) {
          enemy.state = 'WINDUP';
          enemy.stateTimer = 0.85;
        } else if (enemy.state === 'WINDUP' && enemy.stateTimer <= 0) {
          enemy.state = 'ACTIVE';
          enemy.stateTimer = 0.72;
        } else if (enemy.state === 'ACTIVE' && enemy.stateTimer <= 0) {
          enemy.state = 'IDLE';
          enemy.stateTimer = 1.05;
        }
      }

      // Collision check with player
      const pad = 6;
      const overlap =
        p.x + p.w - pad > enemy.x &&
        p.x + pad < enemy.x + enemy.w &&
        p.y + p.h - pad > enemy.y &&
        p.y + pad < enemy.y + enemy.h;

      if (!overlap) continue;

      // Dashing smashes Beetles & Wasps, and passes safely through Pylons!
      if (p.dashTimer > 0) {
        if (enemy.kind !== 'PYLON') {
          this.smashEnemy(enemy, true);
        }
        continue;
      }

      // Stomp check for Beetles & Wasps
      const isStomp =
        enemy.kind !== 'PYLON' &&
        (p.slamming || (p.vy > 30 && p.y + p.h - p.vy * dt <= enemy.y + enemy.h * 0.58));

      if (isStomp) {
        this.smashEnemy(enemy, false);
        continue;
      }

      // Pylon only hurts when ACTIVE
      if (enemy.kind === 'PYLON' && enemy.state !== 'ACTIVE') {
        continue;
      }

      // Player takes hit if not invulnerable
      if (p.invulnTimer <= 0) {
        this.damagePlayer(enemy);
      }
    }

    this.enemies = this.enemies.filter((e) => e.alive && e.x + e.w > -140);
  }

  private smashEnemy(enemy: Enemy, viaDash: boolean): void {
    enemy.alive = false;
    this.bugsSmashed += 1;
    this.combo = Math.min(12, this.combo + 1);
    this.comboTimer = 3.2;

    const pts = (viaDash ? 180 : 150) * this.getScoreMultiplier();
    this.score += pts;

    this.hitstopTimer = 0.052;
    this.shakeIntensity = Math.max(this.shakeIntensity, viaDash ? 8 : 9);
    this.sound.playSmash();

    const cx = enemy.x + enemy.w * 0.5;
    const cy = enemy.y + enemy.h * 0.5;
    this.spawnBurst(cx, cy, 18, '#EF4444', 320);
    this.spawnBurst(cx, cy, 10, '#F59E0B', 240);
    this.spawnShockwave(cx, cy, 85, '#3DDC84');
    this.spawnFloatingText(cx, cy - 16, `+${pts}`, '#3DDC84');

    if (!viaDash) {
      this.player.vy = this.player.slamming ? -790 : -640;
      this.player.slamming = false;
      this.player.doubleJumpAvailable = true;
      this.player.dashCooldown = Math.max(0, this.player.dashCooldown - this.player.dashMaxCooldown * 0.55);
      this.player.scaleX = 0.74;
      this.player.scaleY = 1.3;
    }
    this.emitHud(true);
  }

  private damagePlayer(source: Enemy): void {
    const p = this.player;

    if (p.hasShield) {
      p.hasShield = false;
      p.invulnTimer = 1.25;
      p.hitFlashTimer = 0.2;
      this.hitstopTimer = 0.055;
      this.shakeIntensity = 10;
      this.screenFlashAlpha = 0.25;
      this.screenFlashColor = '#3DDC84';
      this.sound.playShieldBreak();
      this.spawnShockwave(p.x + p.w / 2, p.y + p.h / 2, 120, '#3DDC84');
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, 22, '#3DDC84', 300);
      this.spawnFloatingText(p.x + p.w / 2, p.y - 12, 'SHIELD BROKEN', '#3DDC84');
      if (source.kind !== 'PYLON') source.alive = false;
      this.emitHud(true);
      return;
    }

    p.hp -= 1;
    p.invulnTimer = 1.45;
    p.hitFlashTimer = 0.25;
    p.vy = -440;
    p.slamming = false;
    this.combo = 1;
    this.comboTimer = 0;

    this.hitstopTimer = 0.068;
    this.shakeIntensity = 13;
    this.screenFlashAlpha = 0.36;
    this.screenFlashColor = '#EF4444';
    this.sound.playHit();
    this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, 20, '#EF4444', 310);

    if (p.hp <= 0) {
      this.triggerGameOver();
    } else {
      this.emitHud(true);
    }
  }

  private triggerGameOver(): void {
    this.clearHeldInputs();
    this.gameState = 'GAME_OVER';
    this.sound.playGameOver();

    const finalScore = Math.floor(this.score);
    if (finalScore >= this.highScore) {
      this.highScore = finalScore;
      try {
        window.localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // Ignore storage errors
      }
    }
    this.emitHud(true);
    this.onStateChange('GAME_OVER');
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravity: number,
    shape: Particle['shape']
  ): void {
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.color = color;
        p.gravity = gravity;
        p.shape = shape;
        return;
      }
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        3 + Math.random() * 4,
        0.24 + Math.random() * 0.25,
        color,
        420,
        i % 2 === 0 ? 'SQUARE' : 'SPARK'
      );
    }
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    for (const s of this.shockwaves) {
      if (!s.active) {
        s.active = true;
        s.x = x;
        s.y = y;
        s.radius = 12;
        s.maxRadius = maxRadius;
        s.life = 0.28;
        s.maxLife = 0.28;
        s.color = color;
        return;
      }
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -68;
        ft.text = text;
        ft.color = color;
        ft.life = 0.65;
        ft.maxLife = 0.65;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateShockwaves(dt: number): void {
    for (const s of this.shockwaves) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      s.radius = 12 + (s.maxRadius - 12) * progress;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private updateAfterimages(dt: number): void {
    for (const a of this.afterimages) {
      a.x -= this.worldSpeed * dt;
      a.alpha -= dt * 2.8;
    }
    this.afterimages = this.afterimages.filter((a) => a.alpha > 0.02);
  }

  private emitHud(force: boolean): void {
    const dashReadyPct = Math.max(0, Math.min(1, 1 - this.player.dashCooldown / this.player.dashMaxCooldown));
    const comboTimerPct = this.combo > 1 ? Math.max(0, Math.min(1, this.comboTimer / 3.2)) : 0;
    const distanceMeters = Math.floor(this.distancePx / 28);
    const scoreInt = Math.floor(this.score);
    const key = `${scoreInt}|${this.highScore}|${this.combo}|${Math.round(comboTimerPct * 20)}|${this.player.hp}|${this.player.hasShield}|${Math.ceil(this.player.overclockTimer)}|${Math.round(dashReadyPct * 25)}|${this.sectorId}|${distanceMeters}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.onHudChange({
      score: scoreInt,
      highScore: this.highScore,
      isNewBest: this.isNewBest,
      combo: this.combo,
      comboTimerPct,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      hasShield: this.player.hasShield,
      overclockTimer: Math.ceil(this.player.overclockTimer),
      dashReadyPct,
      sectorId: this.sectorId,
      sectorName: SECTORS[this.sectorId].name,
      distanceMeters,
      chipsCollected: this.chipsCollected,
      bugsSmashed: this.bugsSmashed,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = ch / LOGICAL_H;

    ctx.save();
    ctx.clearRect(0, 0, cw, ch);

    if (this.gameState === 'TITLE_MENU') {
      // Transparent background so the key-art backdrop image shows behind,
      // while drawing a sleek foreground deck + live animated Droid on the right
      ctx.scale(scale, scale);
      this.renderTitleDeckAndBot(ctx);
      this.renderParticles(ctx);
      ctx.restore();
      return;
    }

    ctx.scale(scale, scale);
    ctx.translate(this.shakeX, this.shakeY);

    const theme = SECTORS[this.sectorId];

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-20, -20, this.logicalW + 40, LOGICAL_H + 40);

    // Subtle horizon grid & parallax skyline
    this.renderSkyline(ctx, theme);

    // Platforms
    this.renderPlatforms(ctx, theme);

    // Collectibles & PowerUps
    this.renderCollectibles(ctx);

    // Enemies & Telegraphs
    this.renderEnemies(ctx);

    // Dash afterimages
    for (const a of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.translate(a.x + a.w / 2, a.y + a.h);
      ctx.scale(a.scaleX, a.scaleY);
      this.drawAndroidBody(ctx, -a.w / 2, -a.h, a.w, a.h, true, theme.circuitAccent);
      ctx.restore();
    }

    // Player Bot
    this.renderPlayer(ctx);

    // VFX
    this.renderShockwaves(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    // Sector transition banner inside world (quiet top-center toast)
    if (this.sectorBannerTimer > 0) {
      const alpha = Math.min(1, this.sectorBannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = theme.circuitAccent;
      ctx.font = '700 14px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`SECTOR ${this.sectorId}`, this.logicalW / 2, 136);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 32px "Outfit", sans-serif';
      ctx.fillText(this.sectorBannerName, this.logicalW / 2, 172);
      ctx.restore();
    }

    // Impact screen flash
    if (this.screenFlashAlpha > 0) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillRect(-20, -20, this.logicalW + 40, LOGICAL_H + 40);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private renderTitleDeckAndBot(ctx: CanvasRenderingContext2D): void {
    const deckY = 560;
    const theme = SECTORS[1];
    // Subtle dark platform edge for the jogging mascot on the right
    const grad = ctx.createLinearGradient(0, deckY, 0, LOGICAL_H);
    grad.addColorStop(0, 'rgba(17, 25, 34, 0.92)');
    grad.addColorStop(1, 'rgba(9, 16, 23, 0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, deckY, this.logicalW, LOGICAL_H - deckY);

    ctx.fillStyle = theme.circuitAccent;
    ctx.fillRect(0, deckY, this.logicalW, 3);

    // Animated circuit nodes scrolling left along the foreground deck
    const spacing = 140;
    const offset = (this.elapsed * 140) % spacing;
    ctx.strokeStyle = 'rgba(61, 220, 132, 0.22)';
    ctx.lineWidth = 2;
    for (let x = this.logicalW + spacing - offset; x > -spacing; x -= spacing) {
      ctx.beginPath();
      ctx.moveTo(x, deckY + 18);
      ctx.lineTo(x - 42, deckY + 18);
      ctx.lineTo(x - 58, deckY + 34);
      ctx.stroke();
      ctx.fillStyle = 'rgba(61, 220, 132, 0.38)';
      ctx.beginPath();
      ctx.arc(x - 58, deckY + 34, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    this.renderPlayer(ctx);
  }

  private renderSkyline(ctx: CanvasRenderingContext2D, theme: SectorTheme): void {
    // Distant stars / circuit nodes
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 197 + 43) % this.logicalW);
      const sy = ((i * 89 + 29) % 320);
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Back & Mid Parallax Towers
    for (let layer = 0; layer <= 1; layer++) {
      for (const t of this.towers) {
        if (t.layer !== layer) continue;
        const baseY = LOGICAL_H;
        const topY = baseY - t.h - (layer === 0 ? 110 : 40);
        ctx.fillStyle = layer === 0 ? 'rgba(15, 23, 34, 0.72)' : 'rgba(22, 33, 47, 0.88)';
        ctx.fillRect(t.x, topY, t.w, baseY - topY);

        // Circuit trace line on tower
        ctx.strokeStyle = theme.circuitDim;
        ctx.lineWidth = layer === 0 ? 1.5 : 2;
        ctx.beginPath();
        const traceX = t.x + t.w * 0.35 + (t.traceOffset % 16);
        ctx.moveTo(traceX, baseY);
        ctx.lineTo(traceX, topY + 34);
        ctx.lineTo(traceX + 12, topY + 22);
        ctx.stroke();

        if (t.hasBeacon) {
          ctx.fillStyle = theme.circuitAccent;
          ctx.beginPath();
          ctx.arc(traceX + 12, topY + 22, layer === 0 ? 2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private renderPlatforms(ctx: CanvasRenderingContext2D, theme: SectorTheme): void {
    for (const plat of this.platforms) {
      const py = plat.y + plat.dropOffset;
      const isBoost = plat.kind === 'BOOST';
      const isCrumble = plat.kind === 'CRUMBLE';

      // Body
      ctx.fillStyle = isCrumble ? '#2B2523' : theme.platformBody;
      ctx.fillRect(plat.x, py, plat.w, plat.h);

      // Subtle inner trim
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(plat.x + 0.5, py + 0.5, plat.w - 1, plat.h - 1);

      // Top rail
      let railColor = theme.platformTop;
      if (isBoost) railColor = '#3DDC84';
      if (isCrumble) {
        const flash = plat.crumbling && Math.floor(this.elapsed * 18) % 2 === 0;
        railColor = flash ? '#EF4444' : '#F59E0B';
      }
      ctx.fillStyle = railColor;
      ctx.fillRect(plat.x, py, plat.w, 5);

      // Circuit ribs on solid deck
      if (plat.kind === 'SOLID' && plat.h > 40) {
        ctx.strokeStyle = theme.circuitDim;
        ctx.lineWidth = 2;
        for (let rx = plat.x + 36; rx < plat.x + plat.w - 28; rx += 92) {
          ctx.beginPath();
          ctx.moveTo(rx, py + 16);
          ctx.lineTo(rx + 28, py + 16);
          ctx.lineTo(rx + 40, py + 28);
          ctx.stroke();
        }
      }

      // Boost chevrons
      if (isBoost) {
        ctx.strokeStyle = '#3DDC84';
        ctx.lineWidth = 3;
        const bounce = Math.sin(this.elapsed * 8) * 3;
        for (let bx = plat.x + 28; bx < plat.x + plat.w - 24; bx += 42) {
          ctx.beginPath();
          ctx.moveTo(bx - 8, py - 8 + bounce);
          ctx.lineTo(bx, py - 16 + bounce);
          ctx.lineTo(bx + 8, py - 8 + bounce);
          ctx.stroke();
        }
      }
    }
  }

  private renderCollectibles(ctx: CanvasRenderingContext2D): void {
    // Data Chips (Amber Hexagons)
    for (const chip of this.chips) {
      if (chip.collected) continue;
      const cy = chip.y + Math.sin(chip.bobPhase) * 5;
      ctx.save();
      ctx.translate(chip.x, cy);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const r = chip.radius;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // PowerUps
    for (const pu of this.powerUps) {
      if (pu.collected) continue;
      const cy = pu.y + Math.sin(pu.bobPhase) * 6;
      const color = pu.kind === 'SHIELD' ? '#3DDC84' : '#F59E0B';
      ctx.save();
      ctx.translate(pu.x, cy);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color === '#3DDC84' ? 'rgba(61,220,132,0.18)' : 'rgba(245,158,11,0.18)';
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 14px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pu.kind === 'SHIELD' ? 'S' : '2X', 0, 1);
      ctx.restore();
    }
  }

  private renderEnemies(ctx: CanvasRenderingContext2D): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      if (enemy.kind === 'BEETLE') {
        const cx = enemy.x + enemy.w / 2;
        const cy = enemy.y + enemy.h / 2;
        const facing = enemy.vx >= 0 ? 1 : -1;
        const legBob = Math.sin(enemy.phase * 2.2) * 3;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(facing, 1);

        // Legs
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2.5;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 11, 8);
          ctx.lineTo(i * 13 - 2, 16 + (i % 2 === 0 ? legBob : -legBob));
          ctx.stroke();
        }

        // Shell
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(0, 4, 19, Math.PI, 0);
        ctx.lineTo(19, 10);
        ctx.lineTo(-19, 10);
        ctx.closePath();
        ctx.fill();

        // Armored stripe + angry visor eye
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-16, 2, 32, 6);
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(9, -3, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (enemy.kind === 'WASP') {
        const cx = enemy.x + enemy.w / 2;
        const cy = enemy.y + enemy.h / 2;

        // Windup telegraph laser lock line
        if (enemy.state === 'WINDUP') {
          const pulse = 0.4 + 0.5 * Math.sin(this.elapsed * 26);
          ctx.save();
          ctx.strokeStyle = `rgba(245, 158, 11, ${pulse})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(cx - 22, cy);
          ctx.lineTo(0, cy);
          ctx.stroke();

          ctx.strokeStyle = '#F59E0B';
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(cx, cy, 26 + Math.sin(this.elapsed * 20) * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(cx, cy);
        // Wings
        const wingY = Math.sin(this.elapsed * 32) * 5;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.beginPath();
        ctx.ellipse(2, -13 + wingY * 0.4, 12, 6, -0.3, 0, Math.PI * 2);
        ctx.fill();

        // Drone body
        ctx.fillStyle = enemy.state === 'ACTIVE' ? '#FB7185' : '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(-21, 0);
        ctx.lineTo(0, -14);
        ctx.lineTo(18, -6);
        ctx.lineTo(18, 8);
        ctx.lineTo(0, 14);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-10, -4, 14, 7);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(-8, -2, 6, 3);
        ctx.restore();
      } else if (enemy.kind === 'PYLON') {
        const cx = enemy.x + enemy.w / 2;
        // Base & Cap emitter
        ctx.fillStyle = '#334155';
        ctx.fillRect(enemy.x, enemy.y + enemy.h - 14, enemy.w, 14);
        ctx.fillRect(enemy.x + 3, enemy.y, enemy.w - 6, 12);

        if (enemy.state === 'WINDUP') {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(cx, enemy.y + 12);
          ctx.lineTo(cx, enemy.y + enemy.h - 14);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (enemy.state === 'ACTIVE') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.fillRect(cx - 10, enemy.y + 12, 20, enemy.h - 26);
          ctx.fillStyle = '#FCA5A5';
          ctx.fillRect(cx - 4, enemy.y + 12, 8, enemy.h - 26);
        }
      }
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    if (p.invulnTimer > 0 && Math.floor(this.elapsed * 18) % 2 === 0 && p.hitFlashTimer <= 0) {
      return;
    }

    const cx = p.x + p.w / 2;
    const bottomY = p.y + p.h;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(p.scaleX, p.scaleY);

    // Shield Aura
    if (p.hasShield) {
      ctx.strokeStyle = 'rgba(61, 220, 132, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -p.h * 0.5, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(61, 220, 132, 0.09)';
      ctx.fill();
    }

    // Overclock Ring
    if (p.overclockTimer > 0) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, -p.h * 0.5, 39, this.elapsed * 5, this.elapsed * 5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const bodyColor = p.hitFlashTimer > 0 ? '#FFFFFF' : '#3DDC84';
    this.drawAndroidBody(ctx, -p.w / 2, -p.h, p.w, p.h, false, bodyColor);
    ctx.restore();
  }

  private drawAndroidBody(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    silhouetteOnly: boolean,
    color: string
  ): void {
    const p = this.player;
    const cx = x + w / 2;
    const headR = w * 0.44;
    const headY = y + headR + 5;

    // Legs (animated run cycle when grounded)
    const legSwing = p.grounded ? Math.sin(p.runCycle) * 6 : 4;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - 11, y + h - 12 + (p.grounded ? legSwing * 0.35 : -2), 7, 12, 3.5);
    ctx.roundRect(cx + 4, y + h - 12 - (p.grounded ? legSwing * 0.35 : 2), 7, 12, 3.5);
    ctx.fill();

    // Jetpack pod on back
    ctx.fillStyle = silhouetteOnly ? color : '#334155';
    ctx.beginPath();
    ctx.roundRect(x - 4, y + 20, 9, 18, 3);
    ctx.fill();

    // Torso
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - headR, headY + 2, headR * 2, h - headR - 15, [2, 2, 7, 7]);
    ctx.fill();

    // Arms
    const armSwing = p.grounded ? -legSwing * 0.6 : -6;
    ctx.beginPath();
    ctx.roundRect(cx + headR - 1, headY + 4 + armSwing * 0.3, 6, 15, 3);
    ctx.fill();

    // Antennae
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const lean = p.antennaSpring * 8;
    ctx.beginPath();
    ctx.moveTo(cx - 8, headY - headR + 4);
    ctx.lineTo(cx - 13 - lean, headY - headR - 6);
    ctx.moveTo(cx + 8, headY - headR + 4);
    ctx.lineTo(cx + 13 - lean, headY - headR - 6);
    ctx.stroke();

    // Dome Head
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    if (silhouetteOnly) return;

    // Visor Eyes
    const blinking = p.blinkTimer < 0;
    const squinting = p.dashTimer > 0;
    ctx.fillStyle = '#0B1117';
    if (blinking) {
      ctx.fillRect(cx - 10, headY - 7, 5, 1.8);
      ctx.fillRect(cx + 5, headY - 7, 5, 1.8);
    } else if (squinting) {
      ctx.fillRect(cx - 10, headY - 8, 6, 2.5);
      ctx.fillRect(cx + 4, headY - 8, 6, 2.5);
    } else {
      ctx.beginPath();
      ctx.arc(cx - 7, headY - 7, 2.5, 0, Math.PI * 2);
      ctx.arc(cx + 7, headY - 7, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'CIRCLE') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'SPARK') {
        ctx.fillRect(p.x, p.y, p.size * 1.8, p.size * 0.65);
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shockwaves) {
      if (!s.active) continue;
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = '700 16px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}
