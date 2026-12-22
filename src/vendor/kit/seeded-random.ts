// vendored from code-kit@0.131.0, src/ts/pure/seeded-random.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// New in code-kit (Welle 48, F41/E28): kuro-gamification `core/utils/seededRandom.ts` and local-image-generator
// `core/pipeline/prng.ts` (obsidian-kit `src/apps/`). The outputs are stored or shown again (loot options, a picture for a seed),
// so both generators stay bit for bit as they were. Two generators because of that, not by taste: for new code take `mulberry32`
// (integer arithmetic, the same on every engine; `seededRandom` rests on `Math.sin`). Not for secrets.

/** A number in [0, 1) for a seed (sine based). The same seed gives the same number. */
export function seededRandom(seed: number): number {
  const x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
}

/** A shuffled copy (Fisher-Yates over {@link seededRandom}); the input is not touched. */
export function seededShuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(seededRandom(seed + i) * (i + 1));
    // Swap by `splice`: it keeps `undefined` entries and needs no assertion under noUncheckedIndexedAccess.
    const head = out.slice(i, i + 1);
    out.splice(i, 1, ...out.slice(j, j + 1));
    out.splice(j, 1, ...head);
  }
  return out;
}

/** A generator of numbers in [0, 1). The seed is read as an unsigned 32-bit number. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` normally distributed numbers (mean 0, deviation 1) for a seed, by Box-Muller over {@link mulberry32}. */
export function gaussianArray(seed: number, n: number): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u1 = Math.max(rand(), 1e-12);
    const u2 = rand();
    const r = Math.sqrt(-2 * Math.log(u1));
    out[i] = r * Math.cos(2 * Math.PI * u2);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}
