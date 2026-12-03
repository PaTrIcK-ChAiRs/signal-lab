/**
 * 卷积与相关。
 *
 * 教学要点（第 3 课）：滑动、翻转、重叠、求和。
 * `convWithSteps` 直接产出每一帧的重叠画面数据，
 * 让 UI 不必自己再推一遍数学——教错的风险集中在一处。
 */

import { fft } from './fft.ts';

/** 直接卷积，长度小的时候比 FFT 更快也更精确 */
export const conv = (x: ArrayLike<number>, h: ArrayLike<number>): Float64Array => {
  const nx = x.length;
  const nh = h.length;
  if (nx === 0 || nh === 0) return new Float64Array(0);
  const out = new Float64Array(nx + nh - 1);
  for (let i = 0; i < nx; i++) {
    const xi = x[i];
    if (xi === 0) continue;
    for (let j = 0; j < nh; j++) out[i + j] += xi * h[j];
  }
  return out;
};

/** FFT 卷积：用于长信号（第 3 课末尾演示「卷积定理」的等价性） */
export const convFFT = (x: ArrayLike<number>, h: ArrayLike<number>): Float64Array => {
  const nx = x.length;
  const nh = h.length;
  const outLen = nx + nh - 1;
  if (outLen <= 0) return new Float64Array(0);

  let n = 1;
  while (n < outLen) n <<= 1;

  const xr = new Float64Array(n);
  const xi = new Float64Array(n);
  const hr = new Float64Array(n);
  const hi = new Float64Array(n);
  xr.set(x as ArrayLike<number>);
  hr.set(h as ArrayLike<number>);

  fft(xr, xi);
  fft(hr, hi);

  for (let i = 0; i < n; i++) {
    const r = xr[i] * hr[i] - xi[i] * hi[i];
    const im = xr[i] * hi[i] + xi[i] * hr[i];
    xr[i] = r;
    xi[i] = im;
  }

  fft(xr, xi, true);
  return xr.slice(0, outLen);
};

/**
 * 卷积的可视化分帧。
 *
 * 第 k 帧表示 h 已滑到位置 k，输出 y[k] = Σ x[k-j]·h[j]。
 * 返回覆盖范围内每条乘积曲线的采样点，UI 直接画重叠面积。
 */
export interface ConvFrame {
  /** h 的翻转起点（相对 x 的时间轴，可为负） */
  shift: number;
  /** 已产生的输出值 y[shift]（shift >= 0 且 < outLen 时有效） */
  output: number;
  /** 逐点乘积 x[m]·h[shift-m]，用于画重叠 */
  products: Float64Array;
  /** 乘积的下标起点 */
  offset: number;
}

export const convFrames = (
  x: ArrayLike<number>,
  h: ArrayLike<number>
): { frames: ConvFrame[]; y: Float64Array } => {
  const nx = x.length;
  const nh = h.length;
  const outLen = nx + nh - 1;
  const y = conv(x, h);
  const frames: ConvFrame[] = [];

  for (let k = 0; k < outLen; k++) {
    // 只看 k - (nh-1) .. k 这一段
    const lo = Math.max(0, k - nh + 1);
    const hi = Math.min(nx - 1, k);
    const len = hi - lo + 1;
    const products = new Float64Array(Math.max(0, len));
    for (let m = lo; m <= hi; m++) {
      products[m - lo] = x[m] * h[k - m];
    }
    frames.push({
      shift: k,
      output: y[k],
      products,
      offset: lo,
    });
  }
  return { frames, y };
};

/** 简易回声：y[n] = x[n] + Σ gᵢ·x[n - dᵢ] */
export const echo = (
  x: ArrayLike<number>,
  taps: ReadonlyArray<{ delay: number; gain: number }>
): Float64Array => {
  let maxD = 0;
  for (const t of taps) maxD = Math.max(maxD, t.delay);
  const out = new Float64Array(x.length + maxD);
  for (let i = 0; i < x.length; i++) out[i] += x[i];
  for (const t of taps) {
    if (t.delay < 0) continue;
    for (let i = 0; i < x.length; i++) out[i + t.delay] += x[i] * t.gain;
  }
  return out;
};

/** 滑动求和窗口（第 4 课：矩形窗卷积 = 平均） */
export const movingAverage = (x: ArrayLike<number>, win: number): Float64Array => {
  const n = x.length;
  const out = new Float64Array(n);
  if (win <= 0) return out;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += x[i];
    if (i >= win) acc -= x[i - win];
    out[i] = acc / win;
  }
  return out;
};
