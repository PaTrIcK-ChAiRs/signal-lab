/**
 * DFT 的教学助手：单个 bin 的几何、bin 与频率的换算、泄漏、零填充。
 *
 * ── 为什么这些放进 core 而不是塞进视图 ──
 * 第 5 课要展示的是「X[k] 到底是什么」，而这件事能被完全说清：
 * 它就是 N 个箭头首尾相接的终点。既然它是纯数学，就该能被断言检查，
 * 而不是「画出来看着像那么回事」。
 *
 * ── 符号约定（与 fft.ts 一致） ──
 * 正变换取 e^{-i2πkn/N}，即**顺时针**转。所以正频率在复平面上是顺时针走的。
 * 这与第 1 课「正频率逆时针」看似矛盾，其实是同一件事的两种视角：
 * 第 1 课画的是信号 e^{+iωt}（逆时针），DFT 是拿 e^{-iωt} 去和它比对（所以探针顺时针）。
 * 两者的内积只有在对齐时才大，符号差只是为了"对齐"，不影响幅度谱。
 */

import { fft } from './fft.ts';
import { makeWindow, type WindowKind } from './window.ts';
import type { Complex } from './complex.ts';

/**
 * 第 k 个 bin 对应的**带符号**频率。
 *
 * 超过 Nyquist（k > N/2）的 bin 折成负频率——这与第 4 课 `perceivedFreq`
 * 折叠到 [-fs/2, fs/2) 是同一条规则，不是巧合：DFT 的后半段就是负频率。
 *
 * @param fs 采样率。省略时按「每样本 1 个单位」计，返回归一化频率。
 */
export const binFreq = (k: number, n: number, fs = 1): number => {
  if (n <= 0) return 0;
  let kk = ((k % n) + n) % n;
  if (kk > n / 2) kk -= n;
  return (kk * fs) / n;
};

/** 频率 → 最近的 bin 下标（0..n-1，已回绕） */
export const binIndex = (f: number, n: number, fs = 1): number => {
  if (n <= 0 || fs === 0) return 0;
  const k = Math.round((f * n) / fs);
  return ((k % n) + n) % n;
};

/**
 * 第 k 个 bin 里，**每个样本各自贡献了多少**。
 *
 * 第 t 个样本贡献 x[t]·e^{-i2πkt/N}：一个长度 |x[t]| 的箭头，方向由 t 和 k 决定。
 * 把 N 个箭头首尾相接，终点就是 X[k]——这是整课最重要的一张图的数据源。
 *
 * `im` 省略时是实信号（虚部为零）。给了虚部就是复信号 —— 第 5 课的主视图
 * 用复指数 e^{i2πk₀t/N} 当信号，因为那才是"全部箭头对齐"的干净情形：
 * 实信号由两个反向旋转的复指数拼成，箭头链里总有一半在绕圈。
 */
export const binContributions = (
  x: ArrayLike<number>,
  k: number,
  im?: ArrayLike<number>
): Complex[] => {
  const n = x.length;
  const out = new Array<Complex>(n);
  for (let t = 0; t < n; t++) {
    const a = (-2 * Math.PI * k * t) / n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const re = x[t];
    const mi = im ? im[t] : 0;
    // (re + i·mi)(c + i·s) = (re·c − mi·s) + i·(re·s + mi·c)
    out[t] = { re: re * c - mi * s, im: re * s + mi * c };
  }
  return out;
};

/** 单个 bin 的 DFT 值（O(N)，不是 O(N²)——只看一个频率时不需要整套变换） */
export const dftBin = (x: ArrayLike<number>, k: number, im?: ArrayLike<number>): Complex => {
  const n = x.length;
  let sr = 0;
  let si = 0;
  for (let t = 0; t < n; t++) {
    const a = (-2 * Math.PI * k * t) / n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const re = x[t];
    const mi = im ? im[t] : 0;
    sr += re * c - mi * s;
    si += re * s + mi * c;
  }
  return { re: sr, im: si };
};

/** 幅度比 → dB，带地板（避免 -Infinity 在画图时变成断点） */
export const dbOf = (rel: number, floorDb = -140): number =>
  rel <= 1e-12 ? floorDb : Math.max(floorDb, 20 * Math.log10(rel));

/**
 * 单边幅度谱，dB，已归一化到峰值 0dB。返回长度 n/2+1。
 *
 * 归一化到峰值而不是某个固定 bin——这是 b26 里踩过的坑（n23）：
 * 拿一个"应该没有成分"的 bin 当基准，会让整张图放大到 1e16 倍。
 */
export const spectrumDb = (x: ArrayLike<number>, floorDb = -140): Float64Array => {
  const n = x.length;
  const re = Float64Array.from(x);
  const im = new Float64Array(n);
  fft(re, im);
  const half = n >> 1;
  const mag = new Float64Array(half + 1);
  let peak = 0;
  for (let k = 0; k <= half; k++) {
    const m = Math.hypot(re[k], im[k]);
    mag[k] = m;
    if (m > peak) peak = m;
  }
  const out = new Float64Array(half + 1);
  if (peak === 0) {
    out.fill(floorDb);
    return out;
  }
  for (let k = 0; k <= half; k++) out[k] = dbOf(mag[k] / peak, floorDb);
  return out;
};

/** 加窗后的单边 dB 谱（把 window.ts 的 windowedSpectrumDb 与本地 fft 接起来） */
export const windowSpectrumDb = (
  kind: WindowKind,
  n: number,
  cycles: number,
  floorDb = -140
): Float64Array => {
  const w = makeWindow(kind, n);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.cos((2 * Math.PI * cycles * i) / n) * w[i];
  return spectrumDb(x, floorDb);
};

/** 末尾补零到长度 n（n 小于原长时截断） */
export const zeroPad = (x: ArrayLike<number>, n: number): Float64Array => {
  const out = new Float64Array(n);
  const m = Math.min(n, x.length);
  for (let i = 0; i < m; i++) out[i] = x[i];
  return out;
};

/**
 * 窗函数**自身**的幅度谱（单边，dB，归一化到 0dB），密集采样版。
 *
 * ── 为什么要单独一个函数 ──
 * 教材上「矩形窗第一旁瓣 -13dB、Hann 窗 -31dB」这些数字，说的是窗的
 * **连续**频率响应 W(f)。如果直接对加窗后的信号做 N 点 DFT，谱线只落在
 * 整数 bin 上，而旁瓣的峰往往**正好落在两个 bin 之间**——量出来会偏得离谱
 * （实测 Hann 在 16.5 周期处直接量到 -89dB，因为那一整段是单调下降的）。
 *
 * 所以这里把窗补零到 padTo 再做 FFT，等于在 W(f) 上密采样，才能量到真峰。
 * 学生自己动手做频谱分析时踩的坑就是这个：**你看到的旁瓣高度取决于运气，
 * 除非你知道自己在看什么。**
 */
export const windowTransformDb = (
  kind: WindowKind,
  n: number,
  padTo = 8192,
  floorDb = -140
): Float64Array => {
  const w = makeWindow(kind, n);
  return spectrumDb(zeroPad(w, Math.max(padTo, n)), floorDb);
};

/** 生成整数或非整数个周期的余弦（非整数 = 截断不连续 = 泄漏的来源） */
export const tone = (n: number, cycles: number, amp = 1): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.cos((2 * Math.PI * cycles * i) / n);
  return out;
};

/**
 * 频率分辨率：两个频率至少要差多少才能被分开（单位与 fs 一致）。
 *
 * 关键：它只取决于**观测时长** T = n/fs，与采样率无关，与补零更无关。
 * 补零只是把同一条连续谱采样得更密，不会让两个挨着的峰分开。
 */
export const resolutionHz = (fs: number, n: number): number => (n > 0 ? fs / n : Infinity);

/** 观测时长（秒） */
export const observeSeconds = (fs: number, n: number): number => (fs > 0 ? n / fs : 0);
