// Game rules data shared by the game and the headless level test.

export type WorldId = 'meadow' | 'desert' | 'snow';
export type Material = 'glass' | 'ice' | 'wood' | 'stone';
export type Shape = 'square' | 'plank' | 'triangle' | 'circle' | 'crate';
export type BirdType = 'sparrow' | 'chicks' | 'hummingbird' | 'owl' | 'goose';
export type CatType = 'small' | 'medium' | 'helmet' | 'large' | 'boss';

export interface BlockDef { m: Material; s: Shape; x: number; y: number; w?: number; h?: number; r?: number }
export interface CatDef { t: CatType; x: number; y: number }
export interface EggDef { x: number; y: number }
export interface LevelDef {
  id: number;            // 1..30
  world: WorldId;
  width: number;         // level width in px (the camera clamps to it)
  birds: BirdType[];
  stars: [number, number, number]; // score needed for 1, 2, 3 stars (1 star = any win)
  blocks: BlockDef[];    // x = centre, y = centre height above the ground line
  cats: CatDef[];
  eggs: EggDef[];
  hint?: string;
}

export const MATERIALS: Record<Material, { hp: number; density: number; friction: number; score: number }> = {
  glass: { hp: 24, density: 0.0016, friction: 0.45, score: 200 },
  ice: { hp: 42, density: 0.0016, friction: 0.3, score: 300 },
  wood: { hp: 70, density: 0.0018, friction: 0.8, score: 500 },
  stone: { hp: 150, density: 0.0042, friction: 0.9, score: 800 },
};

export const SHAPE_SIZE: Record<Shape, { w: number; h: number }> = {
  square: { w: 48, h: 48 },
  crate: { w: 50, h: 50 },
  plank: { w: 150, h: 24 },
  triangle: { w: 96, h: 50 },
  circle: { w: 44, h: 44 },
};

export const CATS: Record<CatType, { hp: number; w: number; h: number; score: number; draw: number }> = {
  small: { hp: 16, w: 50, h: 44, score: 3000, draw: 76 },
  medium: { hp: 30, w: 56, h: 50, score: 4000, draw: 84 },
  helmet: { hp: 50, w: 58, h: 54, score: 5000, draw: 88 },
  large: { hp: 80, w: 72, h: 64, score: 7000, draw: 108 },
  boss: { hp: 170, w: 96, h: 88, score: 15000, draw: 146 },
};

export const BIRDS: Record<BirdType, { r: number; density: number; power: number; draw: number; name: string; ability: string }> = {
  sparrow: { r: 23, density: 0.004, power: 1, draw: 76, name: 'דרור', ability: 'ציפור מאוזנת, בלי יכולת מיוחדת' },
  chicks: { r: 26, density: 0.0035, power: 0.8, draw: 84, name: 'אפרוחים', ability: 'הקשה באוויר: מתפצלים לשלושה' },
  hummingbird: { r: 20, density: 0.004, power: 0.9, draw: 84, name: 'יונק דבש', ability: 'הקשה באוויר: האצה חדה' },
  owl: { r: 26, density: 0.0045, power: 1, draw: 84, name: 'ינשוף', ability: 'הקשה באוויר: פיצוץ' },
  goose: { r: 32, density: 0.008, power: 1.5, draw: 106, name: 'אווז', ability: 'כבד מאוד, נזק כפול לאבן' },
};

export const CHICK = { r: 14, density: 0.004, power: 0.55, draw: 42 };

export const SCORE = { egg: 2000, birdLeft: 10000 };

// physics / sling
export const STEP_MS = 1000 / 60;
export const GRAVITY_STEP = 0.001 * STEP_MS * STEP_MS; // velocity gained per step (px/step)
export const MAX_PULL = 110;
export const MAX_SPEED = 18.5;
export const SLING_X = 330;
export const POUCH_RISE = 150; // pouch rest point height above the plateau surface

export const EXPLOSION_R = 175;
