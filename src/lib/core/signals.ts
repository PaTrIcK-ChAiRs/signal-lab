/**
 * 信号发生器。
 *
 * 全部是纯函数：(参数) → 采样数组。
 * 不碰 DOM、不碰音频上下文——音频播放单独在 audio/ 里做。
 */

/** 时间轴：从 t0 开始，共 n 点，间隔 dt */
export const timeAxis = (n: number, dt: number, t0 = 0): Float64Array => {
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = t0 + i * dt;
  return t;
};

export const sine = (n: number, cycles: number, phase = 0, amp = 1): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.sin((2 * Math.PI * cycles * i) / n + phase);
  }
  return out;
};

export const cosine = (n: number, cycles: number, phase = 0, amp = 1): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.cos((2 * Math.PI * cycles * i) / n + phase);
  }
  return out;
};

/** 理想方波，值域 {-1, +1}（无过冲，作为叠加的目标形状） */
export const square = (n: number, dutyCycle = 0.5): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const ph = (i / n) % 1;
    out[i] = ph < dutyCycle ? 1 : -1;
  }
  return out;
};

/**
 * 方波的傅里叶部分和：只取前 N 个奇次谐波。
 *
 * x(t) = Σ_{n odd, n≤N} (4/(nπ))·sin(n·ω₀·t)
 *
 * 注意：这是第 2 课的主角。过冲约 9%（Gibbs），画图时要留余量。
 */
export const squarePartialSum = (n: number, harmonics: number, periodCycles = 1): Float64Array => {
  const out = new Float64Array(n);
  const maxN = Math.max(1, Math.floor(harmonics));
  for (let i = 0; i < n; i++) {
    const t = i / n;
    let s = 0;
    for (let k = 1; k <= maxN; k += 2) {
      s += (4 / (k * Math.PI)) * Math.sin(2 * Math.PI * k * periodCycles * t);
    }
    out[i] = s;
  }
  return out;
};

/** 方波第 k 次谐波的系数（k 为奇数时 4/(kπ)，偶数为 0） */
export const squareCoefficient = (k: number): number =>
  k % 2 === 1 ? 4 / (k * Math.PI) : 0;

/**
 * Gibbs 现象的常数。这里有两个容易混淆的数字，第 2 课必须说清楚：
 *
 *  - 教材常说「过冲约 8.949%」——这是**相对跳变幅度**的比例。
 *    方波从 -1 跳到 +1，跳变量是 2，所以过冲量 = 0.08949 × 2 ≈ 0.17898。
 *  - 因此 ±1 方波的部分和峰值趋近 **1.1789797444…**，而不是 1.08949。
 *
 * 记忆法：峰值 = 1 + 0.08949 × 2。
 */
export const GIBBS_FRACTION_OF_JUMP = 0.0894898722;
export const GIBBS_PEAK = 1 + 2 * GIBBS_FRACTION_OF_JUMP; // ≈ 1.1789797444

/** 计算部分和的实际峰值，用于验证 Gibbs */
export const peakOf = (x: ArrayLike<number>): number => {
  let m = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > m) m = a;
  }
  return m;
};

/** 指数衰减包络 */
export const expDecay = (n: number, tau: number): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.exp(-i / tau);
  return out;
};

/** 高斯脉冲 */
export const gaussian = (n: number, sigma: number, center = n / 2): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const d = (i - center) / sigma;
    out[i] = Math.exp(-0.5 * d * d);
  }
  return out;
};

/** 单位冲激 δ[n] */
export const impulse = (n: number, at = 0, amp = 1): Float64Array => {
  const out = new Float64Array(n);
  if (at >= 0 && at < n) out[at] = amp;
  return out;
};

/** 单位阶跃 u[n] */
export const step = (n: number): Float64Array => {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = 1;
  return out;
};

/**
 * 采样与混叠（第 4 课）。
 *
 * 给定真实频率 f 与采样率 fs，返回观测到的频率 f_obs = |f − k·fs|，
 * 并给出折叠到 [0, fs/2] 的结果。这是全项目最容易讲错的一处，
 * 所以单独成函数并有测试兜底。
 */
export const aliasedFrequency = (f: number, fs: number): number => {
  const nyq = fs / 2;
  // 先折叠到 [-nyq, nyq]
  let x = f % fs;
  if (x < 0) x += fs;
  if (x > nyq) x = fs - x;
  return x;
};

/** 是否存在混叠（真实频率超过 Nyquist） */
export const isAliased = (f: number, fs: number): boolean => {
  const nyq = fs / 2;
  const folded = ((f % fs) + fs) % fs;
  return Math.abs(f) > nyq || folded > nyq;
};

/** 多正弦叠加 */
export const sumOf = (components: ReadonlyArray<Float64Array>, n: number): Float64Array => {
  const out = new Float64Array(n);
  for (const c of components) {
    for (let i = 0; i < n && i < c.length; i++) out[i] += c[i];
  }
  return out;
};

/** 归一化到 [-1, 1]，保留形状 */
export const normalize = (x: ArrayLike<number>): Float64Array => {
  let m = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > m) m = a;
  }
  const out = new Float64Array(x.length);
  if (m === 0) return out;
  for (let i = 0; i < x.length; i++) out[i] = x[i] / m;
  return out;
};
