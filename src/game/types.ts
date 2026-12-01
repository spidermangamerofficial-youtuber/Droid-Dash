export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type SectorId = 1 | 2 | 3;

export interface SectorTheme {
  id: SectorId;
  name: string;
  skyTop: string;
  skyBottom: string;
  circuitAccent: string;
  circuitDim: string;
  platformTop: string;
  platformBody: string;
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  isNewBest: boolean;
  combo: number;
  comboTimerPct: number;
  hp: number;
  maxHp: number;
  hasShield: boolean;
  overclockTimer: number;
  dashReadyPct: number;
  sectorId: SectorId;
  sectorName: string;
  distanceMeters: number;
  chipsCollected: number;
  bugsSmashed: number;
}

export type PlatformKind = 'SOLID' | 'BOOST' | 'CRUMBLE';

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  crumbleTimer: number;
  crumbling: boolean;
  dropOffset: number;
}

export interface DataChip {
  x: number;
  y: number;
  radius: number;
  collected: boolean;
  bobPhase: number;
}

export type PowerUpKind = 'SHIELD' | 'OVERCLOCK';

export interface PowerUp {
  x: number;
  y: number;
  radius: number;
  kind: PowerUpKind;
  collected: boolean;
  bobPhase: number;
}

export type EnemyKind = 'BEETLE' | 'WASP' | 'PYLON';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  baseY: number;
  patrolMinX: number;
  patrolMaxX: number;
  phase: number;
  state: 'IDLE' | 'WINDUP' | 'ACTIVE';
  stateTimer: number;
  alive: boolean;
  flashTimer: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  shape: 'SQUARE' | 'CIRCLE' | 'SPARK';
}

export interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Afterimage {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
}
