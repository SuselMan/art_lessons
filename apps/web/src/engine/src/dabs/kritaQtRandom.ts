/** QRandomGenerator initialized with one quint32, via std::seed_seq and MT19937. */
export function qtRandomDouble(seed: number) {
  const size = 624, p = 306, q = 317
  const state = new Uint32Array(size).fill(0x8b8b8b8b)
  state[p] += 1371501266
  state[q] += 1371501267
  state[0] = 1371501267
  for (let k = 1; k < size; k++) {
    const pi = (k+p)%size, qi = (k+q)%size
    const arg = state[k] ^ state[pi] ^ state[k-1]
    const first = Math.imul(1664525, arg ^ (arg >>> 27))
    const second = first + k + (k === 1 ? seed : 0)
    state[pi] += first
    state[qi] += second
    state[k] = second
  }
  for (let k = 0; k < size; k++) {
    const pi = (k+p)%size, qi = (k+q)%size
    const arg = state[k] + state[pi] + state[(k+size-1)%size]
    const third = Math.imul(1566083941, arg ^ (arg >>> 27))
    const fourth = third - k
    state[pi] ^= third
    state[qi] ^= fourth
    state[k] = fourth
  }
  if (!(state[0] & 0x80000000) && !state.subarray(1).some(Boolean)) state[0] = 0x80000000

  let index = size
  function next() {
    if (index === size) {
      for (let k = 0; k < size; k++) {
        const word = (state[k] & 0x80000000) | (state[(k+1)%size] & 0x7fffffff)
        state[k] = state[(k+397)%size] ^ (word >>> 1) ^ ((word & 1) ? 0x9908b0df : 0)
      }
      index = 0
    }
    let word = state[index++]
    word ^= word >>> 11
    word ^= (word << 7) & 0x9d2c5680
    word ^= (word << 15) & 0xefc60000
    return (word ^ (word >>> 18)) >>> 0
  }
  return () => {
    const low = next(), high = next()
    return (high*2097152 + (low >>> 11)) / 9007199254740992
  }
}
