export function randomInt(seed: string) {
  let state = 2166136261
  for (const c of seed) state = Math.imul(state ^ c.codePointAt(0)!, 16777619)
  return (lo: number, hi: number) => {
    state = (state + 0x6d2b79f5) | 0
    let z = Math.imul(state ^ state >>> 15, 1 | state)
    z ^= z + Math.imul(z ^ z >>> 7, 61 | z)
    return lo + Math.floor(((z ^ z >>> 14) >>> 0) / 4294967296 * (hi - lo + 1))
  }
}
