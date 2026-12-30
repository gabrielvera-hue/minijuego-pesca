import {
  MIN_FISH_ANGLE_SEPARATION_DEG,
  getAngularDistanceDeg,
  getFishLifetimeMs,
  normalizeAngle,
} from './constants.ts';

export type FishSpecies = 'salmon_mar' | 'langostino';

export interface FishSpawnSpec {
  index: number;
  angle: number;
  species: FishSpecies;
  spawnDelayMs: number;
  lifetimeMs: number;
  sizeScale: number;
}

const SPECIES_LIST: FishSpecies[] = ['salmon_mar', 'langostino'];

/**
 * FNV-1a 32-bit string hash for deterministic daily seed.
 */
export function hashSeedString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the deterministic sequence of fish targets for a given seed string
 * (e.g., `daily-2026-12-29` for official challenges).
 * Generates up to 90 targets so a 30-second match never runs out.
 */
export function generateFishSequence(seedKey: string, count = 90): FishSpawnSpec[] {
  const rand = createSeededRandom(hashSeedString(`DAILY_FISHING_V1:${seedKey}`));
  const sequence: FishSpawnSpec[] = [];
  let prevAngle = 0; // Indicator always starts at 0 deg

  for (let i = 0; i < count; i++) {
    // Ensure fair separation from previous target & start angle
    let angle = 0;
    let attempts = 0;
    do {
      angle = normalizeAngle(Math.floor(rand() * 360));
      attempts++;
    } while (
      attempts < 20 &&
      getAngularDistanceDeg(angle, prevAngle) <
        (i === 0 ? 85 : MIN_FISH_ANGLE_SEPARATION_DEG)
    );

    const species = SPECIES_LIST[Math.floor(rand() * SPECIES_LIST.length)];
    const estimatedElapsed = i * 950;
    const spawnDelayMs = i === 0 ? 120 : 280 + Math.floor(rand() * 240);
    const lifetimeMs = getFishLifetimeMs(estimatedElapsed);
    const sizeScale = 0.94 + rand() * 0.16;

    sequence.push({
      index: i,
      angle,
      species,
      spawnDelayMs,
      lifetimeMs,
      sizeScale,
    });
    prevAngle = angle;
  }

  return sequence;
}
