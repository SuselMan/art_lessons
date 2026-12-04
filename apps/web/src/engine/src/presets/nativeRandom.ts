/** CPU compatibility primitives. Only explicit per-control source capabilities
 * select these; historical descriptors retain their original random policy.
 * Taus88 equations are defined by Boost.Random (BSL-1.0); see fixture provenance.
 * Explicit seeds only: choosing/transporting a native gesture seed is a separate policy.
 */
export interface KritaRandomSnapshot {
  readonly version: 1
  readonly state: readonly [number, number, number]
  readonly draws: number
}
const UINT32_MAX = 0xffffffff
function uint32(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= UINT32_MAX
}
function integerRange(min: number, max: number, exclusive = false): void {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < -0x80000000 || max > 0x7fffffff || (exclusive ? min >= max : min > max)) {
    throw new RangeError('Invalid native int32 range')
  }
}
const stepA = (a: number) => (((a & 0xfffffffe) << 12) ^ (((a << 13) ^ a) >>> 19)) >>> 0
const stepB = (b: number) => (((b & 0xfffffff8) << 4) ^ (((b << 2) ^ b) >>> 25)) >>> 0
const stepC = (c: number) => (((c & 0xfffffff0) << 17) ^ (((c << 3) ^ c) >>> 11)) >>> 0

function applyTransition(columns: Uint32Array, value: number): number {
  let result = 0
  while (value !== 0) {
    const bit = 31 - Math.clz32(value & -value)
    result ^= columns[bit]
    value = (value & (value - 1)) >>> 0
  }
  return result >>> 0
}

// Each generator component is linear over GF(2). Cache squared transitions
// so replay time is bounded even when the recorded count is very large.
function jumpTransition(step: (value: number) => number) {
  const powers = [Uint32Array.from({ length: 32 }, (_, bit) => step((1 << bit) >>> 0))]
  return (value: number, count: number): number => {
    for (let bit = 0; count > 0; bit++, count = Math.floor(count / 2)) {
      if (!powers[bit]) {
        const previous = powers[bit - 1]
        powers.push(previous.map(column => applyTransition(previous, column)))
      }
      if (count % 2 !== 0) value = applyTransition(powers[bit], value)
    }
    return value
  }
}
const jumpA = jumpTransition(stepA)
const jumpB = jumpTransition(stepB)
const jumpC = jumpTransition(stepC)

/** A mutable sequential source. A bounded draw also advances the source for [n,n]. */
export class KritaRandomSource {
  private state: [number, number, number]
  private draws = 0

  constructor(seed: number) {
    if (!uint32(seed)) throw new RangeError('Expected explicit uint32 seed bits')
    this.state = [seed < 2 ? seed + 2 : seed, seed < 8 ? seed + 8 : seed, seed < 16 ? seed + 16 : seed]
  }

  generate(): number
  generate(min: number, max: number): number
  generate(min?: number, max?: number): number {
    if (min !== undefined || max !== undefined) {
      if (min === undefined || max === undefined) throw new RangeError('Both bounds are required')
      integerRange(min, max)
    }
    if (this.draws >= Number.MAX_SAFE_INTEGER) throw new RangeError('Random draw cursor exhausted')
    const nextA = stepA(this.state[0])
    const nextB = stepB(this.state[1])
    const nextC = stepC(this.state[2])
    this.state = [nextA, nextB, nextC]
    this.draws++
    const raw = (nextA ^ nextB ^ nextC) >>> 0
    return min === undefined || max === undefined ? raw : min + raw % (max - min + 1)
  }

  generateNormalized(): number { return this.generate() / UINT32_MAX }

  advance(count: number): void {
    if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(this.draws + count)) {
      throw new RangeError('Invalid native random draw count')
    }
    const [a, b, c] = this.state
    this.state = [jumpA(a, count), jumpB(b, count), jumpC(c, count)]
    this.draws += count
  }

  snapshot(): KritaRandomSnapshot { return { version: 1, state: [...this.state], draws: this.draws } }

  static restore(snapshot: KritaRandomSnapshot): KritaRandomSource {
    if (!snapshot || snapshot.version !== 1 || !Array.isArray(snapshot.state) || snapshot.state.length !== 3 || !snapshot.state.every(uint32) || !Number.isSafeInteger(snapshot.draws) || snapshot.draws < 0) {
      throw new RangeError('Invalid native random snapshot')
    }
    const source = new KritaRandomSource(0)
    source.state = [snapshot.state[0], snapshot.state[1], snapshot.state[2]]
    source.draws = snapshot.draws
    return source
  }

  clone(): KritaRandomSource { return KritaRandomSource.restore(this.snapshot()) }
}

/** Qt5 QString qHash(key) with its default seed=0: DJB31XA over UTF-16 units.
 * Verified against Qt5.15.13 runtime and identical upstream 5.15.7/5.15.13 source.
 * This is intentionally not the seeded CRC32 variant or a general Qt6 hash.
 */
export function qt5QStringHash(key: string): number {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (Math.imul(hash, 31) + key.charCodeAt(i)) >>> 0
  return hash
}
/** Low uint32 of Qt 6's unseeded QString hash on 64-bit little-endian hosts.
 * Native FuzzyStroke keys always select the SipHash-1-2 path (>8 UTF-16 bytes).
 * Qt uses the UTF-16 byte length as the second SipHash key word.
 */
export function qt6FuzzyStrokeHash(key: string): number {
  const byteLength = key.length * 2
  const length = BigInt(byteLength)
  const word = (value: bigint): bigint => BigInt.asUintN(64, value)
  const rotate = (value: bigint, bits: bigint): bigint => word((value << bits) | (value >> (64n - bits)))
  let v0 = 0x736f6d6570736575n
  let v1 = 0x646f72616e646f6dn ^ length
  let v2 = 0x6c7967656e657261n
  let v3 = 0x7465646279746573n ^ length

  const round = () => {
    v0 = word(v0 + v1)
    v1 = rotate(v1, 13n) ^ v0
    v0 = rotate(v0, 32n)
    v2 = word(v2 + v3)
    v3 = rotate(v3, 16n) ^ v2
    v0 = word(v0 + v3)
    v3 = rotate(v3, 21n) ^ v0
    v2 = word(v2 + v1)
    v1 = rotate(v1, 17n) ^ v2
    v2 = rotate(v2, 32n)
  }
  const compress = (block: bigint) => {
    v3 ^= block
    round()
    v0 ^= block
  }

  let block = 0n
  for (let i = 0; i < key.length; i++) {
    block |= BigInt(key.charCodeAt(i)) << BigInt((i % 4) * 16)
    if (i % 4 === 3) {
      compress(block)
      block = 0n
    }
  }
  compress(block | ((length & 0xffn) << 56n))
  v2 ^= 0xffn
  round()
  round()
  return Number((v0 ^ v1 ^ v2 ^ v3) & 0xffffffffn)
}
export interface KritaPerStrokeRandomSnapshot {
  readonly version: 1
  readonly seed: number
  readonly cache: readonly (readonly [string, number])[]
}
/** Keyed one-time generators, independent from the mutable per-dab source.
 * Callers must supply the exact native key, including the FuzzyStroke suffix.
 */
export class KritaPerStrokeRandomSource {
  private readonly seed: number
  private cache = new Map<string, number>()

  constructor(seed: number) {
    if (!uint32(seed)) throw new RangeError('Expected explicit uint32 seed bits')
    this.seed = seed
  }

  private fetch(key: string): number {
    const cached = this.cache.get(key)
    if (cached !== undefined) return cached
    const value = new KritaRandomSource((this.seed + qt5QStringHash(key)) >>> 0).generate()
    this.cache.set(key, value)
    return value
  }

  generateNormalized(key: string): number { return this.fetch(key) / UINT32_MAX }

  /** Native keyed source has an exclusive upper bound, unlike generate(min,max). */
  generate(key: string, min: number, max: number): number {
    integerRange(min, max, true)
    return min + this.fetch(key) % (max - min)
  }

  snapshot(): KritaPerStrokeRandomSnapshot {
    return { version: 1, seed: this.seed, cache: [...this.cache].map(([key, value]) => [key, value]) }
  }

  static restore(snapshot: KritaPerStrokeRandomSnapshot): KritaPerStrokeRandomSource {
    if (!snapshot || snapshot.version !== 1 || !uint32(snapshot.seed) || !Array.isArray(snapshot.cache)) throw new RangeError('Invalid keyed random snapshot')
    const source = new KritaPerStrokeRandomSource(snapshot.seed)
    for (const entry of snapshot.cache) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || !uint32(entry[1]) || source.cache.has(entry[0])) throw new RangeError('Invalid keyed random cache')
      // A cache is an optimization, not an alternative source of arbitrary random values.
      if (source.fetch(entry[0]) !== entry[1]) throw new RangeError('Keyed random cache does not match its seed')
    }
    return source
  }

  clone(): KritaPerStrokeRandomSource { return KritaPerStrokeRandomSource.restore(this.snapshot()) }
}
