/**
 * FFT —— 手写 radix-2 迭代版 + Bluestein 兜底。
 *
 * 为什么不用现成库：
 *  1. 这是本项目的护城河之一，必须完全可控（索引约定、缩放约定要能被教学页面解释）；
 *  2. N=4096 是毫秒级，WASM 是过度设计；
 *  3. 第 5 课要演示蝶形运算单步，需要能拿到中间层。
 *
 * 约定（写死，全项目统一）：
 *  - 正变换不做 N 归一化；逆变换除以 N。
 *  - 原地修改传入的数组。
 */

import type { Complex } from './complex.ts';

/** 是否为 2 的整数幂 */
export const isPowerOfTwo = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;

/** 向上取到最近的 2 的幂 */
export const nextPow2 = (n: number): number => {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
};

/** 二进制位反转排列，就地重排（生成索引表，供反复使用） */
export const bitReverseTable = (n: number): Uint32Array => {
  const bits = Math.log2(n) | 0;
  if (1 << bits !== n) throw new Error(`bitReverseTable: ${n} 不是 2 的幂`);
  const table = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    table[i] = r;
  }
  return table;
};

/**
 * 预计算旋转因子表，长度 n/2。
 * 每次变换重算 Math.cos 会慢 3~5 倍，所以按长度缓存。
 */
const twiddleCache = new Map<number, { cos: Float64Array; sin: Float64Array }>();

const getTwiddles = (n: number) => {
  const hit = twiddleCache.get(n);
  if (hit) return hit;
  const half = n >> 1;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    const a = (-2 * Math.PI * k) / n;
    cos[k] = Math.cos(a);
    sin[k] = Math.sin(a);
  }
  const entry = { cos, sin };
  // 缓存上限：教学页面只会用到少数几个长度
  if (twiddleCache.size > 16) twiddleCache.clear();
  twiddleCache.set(n, entry);
  return entry;
};

/**
 * 原地 radix-2 FFT。n 必须是 2 的幂。
 * sign = -1 正变换，+1 逆变换（逆变换已含 1/n）。
 */
const fftRadix2 = (re: Float64Array, im: Float64Array, inverse: boolean): void => {
  const n = re.length;
  if (n <= 1) return;

  // 位反转置换
  const half = n >> 1;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = half;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const { cos: twCos, sin: twSin } = getTwiddles(n);
  const sign = inverse ? -1 : 1;

  for (let len = 2; len <= n; len <<= 1) {
    const step = n / len;
    const halfLen = len >> 1;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < halfLen; k++) {
        const idx = k * step;
        // 逆变换取共轭旋转因子
        const wr = twCos[idx];
        const wi = sign * twSin[idx];
        const a = i + k;
        const b = a + halfLen;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }

  if (inverse) {
    const inv = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= inv;
      im[i] *= inv;
    }
  }
};

/**
 * Bluestein（chirp-z）变换：把任意长度 DFT 转成 2 的幂的卷积。
 * 用于 N 不是 2 的幂时（第 5 课会让学生把 N 设成 1000 或 100 看泄漏）。
 */
const bluestein = (re: Float64Array, im: Float64Array, inverse: boolean): void => {
  const n = re.length;
  const m = nextPow2(2 * n - 1);

  const cosT = new Float64Array(n);
  const sinT = new Float64Array(n);
  const sign = inverse ? 1 : -1;
  for (let k = 0; k < n; k++) {
    // k^2 可能很大，先对 2n 取模避免精度损失
    const kk = (k * k) % (2 * n);
    const a = (sign * Math.PI * kk) / n;
    cosT[k] = Math.cos(a);
    sinT[k] = Math.sin(a);
  }

  const ar = new Float64Array(m);
  const ai = new Float64Array(m);
  const br = new Float64Array(m);
  const bi = new Float64Array(m);

  for (let k = 0; k < n; k++) {
    ar[k] = re[k] * cosT[k] - im[k] * sinT[k];
    ai[k] = re[k] * sinT[k] + im[k] * cosT[k];
  }

  // b[k] = conj(chirp)，b[0] 只出现一次；b[m-k] = b[k]
  br[0] = cosT[0];
  bi[0] = -sinT[0];
  for (let k = 1; k < n; k++) {
    br[k] = br[m - k] = cosT[k];
    bi[k] = bi[m - k] = -sinT[k];
  }

  fftRadix2(ar, ai, false);
  fftRadix2(br, bi, false);

  for (let k = 0; k < m; k++) {
    const r = ar[k] * br[k] - ai[k] * bi[k];
    const i = ar[k] * bi[k] + ai[k] * br[k];
    ar[k] = r;
    ai[k] = i;
  }

  fftRadix2(ar, ai, true);

  for (let k = 0; k < n; k++) {
    re[k] = ar[k] * cosT[k] - ai[k] * sinT[k];
    im[k] = ar[k] * sinT[k] + ai[k] * cosT[k];
  }

  if (inverse) {
    const inv = 1 / n;
    for (let k = 0; k < n; k++) {
      re[k] *= inv;
      im[k] *= inv;
    }
  }
};

/**
 * 原地 FFT。任意长度都能处理（2 的幂走 radix-2，否则 Bluestein）。
 * @param inverse true 表示逆变换（已含 1/N 归一化）
 */
export const fft = (re: Float64Array, im: Float64Array, inverse = false): void => {
  const n = re.length;
  if (n !== im.length) throw new Error('fft: re 与 im 长度必须一致');
  if (n === 0) return;
  if (isPowerOfTwo(n)) fftRadix2(re, im, inverse);
  else bluestein(re, im, inverse);
};

/** 便捷包装：返回新数组，不改入参 */
export const fftOf = (
  re: ArrayLike<number>,
  im?: ArrayLike<number>,
  inverse = false
): { re: Float64Array; im: Float64Array } => {
  const n = re.length;
  const outRe = Float64Array.from(re);
  const outIm = im ? Float64Array.from(im) : new Float64Array(n);
  fft(outRe, outIm, inverse);
  return { re: outRe, im: outIm };
};

/** 幅度谱（未归一化，正变换约定下就是「各频率分量的 NR 倍」） */
export const magnitude = (re: Float64Array, im: Float64Array): Float64Array => {
  const n = re.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.hypot(re[i], im[i]);
  return out;
};

/** 单边幅度谱，返回长度 n/2+1 */
export const magnitudeOneSided = (re: Float64Array, im: Float64Array): Float64Array => {
  const n = re.length;
  const half = n >> 1;
  const out = new Float64Array(half + 1);
  for (let i = 0; i <= half; i++) out[i] = Math.hypot(re[i], im[i]);
  return out;
};

/**
 * 朴素 DFT，O(n²)。只用于测试金标准与小尺寸教学演示。
 * 学生看得懂的版本——正确性优先，不做任何优化。
 */
export const dftNaive = (
  re: ArrayLike<number>,
  im: ArrayLike<number>
): { re: Float64Array; im: Float64Array } => {
  const n = re.length;
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let sr = 0;
    let si = 0;
    for (let t = 0; t < n; t++) {
      const a = (-2 * Math.PI * k * t) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      sr += re[t] * c - im[t] * s;
      si += re[t] * s + im[t] * c;
    }
    outRe[k] = sr;
    outIm[k] = si;
  }
  return { re: outRe, im: outIm };
};

/**
 * 蝶形运算的中间层快照，供第 5 课「单步演示」使用。
 * 返回每一层的数组副本，第 0 层是位反转后的输入。
 */
export interface ButterflyStage {
  /** 该层结束后每个元素的索引（位反转顺序或已重排） */
  re: Float64Array;
  im: Float64Array;
  /** 本层合并的块长度 */
  span: number;
}

export const fftStages = (re: ArrayLike<number>, im: ArrayLike<number>): ButterflyStage[] => {
  const n = re.length;
  if (!isPowerOfTwo(n)) throw new Error('fftStages: 仅支持 2 的幂');
  const r = Float64Array.from(re);
  const i = Float64Array.from(im);

  // 位反转
  const half = n >> 1;
  for (let a = 1, b = 0; a < n; a++) {
    let bit = half;
    for (; b & bit; bit >>= 1) b ^= bit;
    b ^= bit;
    if (a < b) {
      [r[a], r[b]] = [r[b], r[a]];
      [i[a], i[b]] = [i[b], i[a]];
    }
  }

  const stages: ButterflyStage[] = [
    { re: Float64Array.from(r), im: Float64Array.from(i), span: 1 },
  ];

  const { cos: twCos, sin: twSin } = getTwiddles(n);
  for (let len = 2; len <= n; len <<= 1) {
    const step = n / len;
    const halfLen = len >> 1;
    for (let s = 0; s < n; s += len) {
      for (let k = 0; k < halfLen; k++) {
        const idx = k * step;
        const wr = twCos[idx];
        // twSin 存的就是 sin(-2πk/n)，正是正变换要的符号；再取反会算成逆变换
        const wi = twSin[idx];
        const a = s + k;
        const b = a + halfLen;
        const xr = r[b] * wr - i[b] * wi;
        const xi = r[b] * wi + i[b] * wr;
        r[b] = r[a] - xr;
        i[b] = i[a] - xi;
        r[a] += xr;
        i[a] += xi;
      }
    }
    stages.push({ re: Float64Array.from(r), im: Float64Array.from(i), span: len });
  }
  return stages;
};

/** 把复数数组打包成 Complex[]，仅给 UI 用 */
export const toComplexArray = (re: Float64Array, im: Float64Array): Complex[] => {
  const n = re.length;
  const out = new Array<Complex>(n);
  for (let i = 0; i < n; i++) out[i] = { re: re[i], im: im[i] };
  return out;
};
