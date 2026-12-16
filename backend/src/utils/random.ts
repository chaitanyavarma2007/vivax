import crypto from 'crypto';

/**
 * Random number generator interface returning a float in [0, 1).
 * Injectable for deterministic unit testing, defaulting to CSPRNG in production.
 */
export interface RandomGenerator {
  next(): number;
}

export class CryptoRandomGenerator implements RandomGenerator {
  next(): number {
    // 32-bit unsigned integer divided by 2^32 for uniform [0, 1)
    return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
  }
}

export class SeededRandomGenerator implements RandomGenerator {
  private state: number;

  constructor(seed = 42) {
    this.state = seed >>> 0 || 1;
  }

  /** Mulberry32 deterministic PRNG for reproducible tests */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  }
}

/**
 * Unbiased Fisher-Yates shuffle.
 * Time complexity: O(n), Space complexity: O(1) in-place (or O(n) for copy).
 */
export function fisherYatesShuffle<T>(items: readonly T[], rng: RandomGenerator = new CryptoRandomGenerator()): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
