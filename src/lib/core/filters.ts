/**
 * 滤波器：biquad（双二阶）与频响计算。
 *
 * 系数公式来自 RBJ Audio EQ Cookbook —— 这是业界标准，
 * 学生课后能在任何一本滤波器书里对上，比我自己推更可信。
 */

export type BiquadKind = 'lowpass' | 'highpass' | 'bandpass' | 'notch' | 'peak';
export type FilterKind = BiquadKind | 'moving-average' | 'one-pole';

export interface Biquad {
  b: [number, number, number];
  a: [number, number, number];
}

/** tan(π·f/fs) 的预畸变，保证数字截止频率与模拟一致 */
const prewarp = (f0: number, fs: number): number => {
  const w0 = (2 * Math.PI * f0) / fs;
  return Math.tan(w0 / 2);
};

/**
 * RBJ biquad 系数。
 * @param gainDb 仅 peak 型使用
 */
export const biquad = (
  kind: BiquadKind,
  fs: number,
  f0: number,
  Q: number,
  gainDb = 0
): Biquad => {
  // 截止频率钳到 (0, fs/2)，否则 tan 发散
  const f = Math.min(Math.max(f0, 1e-6), fs * 0.4999);
  const q = Math.max(Q, 1e-4);
  const w0 = (2 * Math.PI * f) / fs;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const alpha = sinw / (2 * q);
  const A = Math.pow(10, gainDb / 40);

  let b0 = 1,
    b1 = 0,
    b2 = 0,
    a0 = 1,
    a1 = 0,
    a2 = 0;

  switch (kind) {
    case 'lowpass':
      b0 = (1 - cosw) / 2;
      b1 = 1 - cosw;
      b2 = (1 - cosw) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosw;
      a2 = 1 - alpha;
      break;
    case 'highpass':
      b0 = (1 + cosw) / 2;
      b1 = -(1 + cosw);
      b2 = (1 + cosw) / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosw;
      a2 = 1 - alpha;
      break;
    case 'bandpass':
      // 恒定峰值增益版本
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
      a0 = 1 + alpha;
      a1 = -2 * cosw;
      a2 = 1 - alpha;
      break;
    case 'notch':
      b0 = 1;
      b1 = -2 * cosw;
      b2 = 1;
      a0 = 1 + alpha;
      a1 = -2 * cosw;
      a2 = 1 - alpha;
      break;
    case 'peak':
      b0 = 1 + alpha * A;
      b1 = -2 * cosw;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cosw;
      a2 = 1 - alpha / A;
      break;
  }

  const inv = 1 / a0;
  return {
    b: [b0 * inv, b1 * inv, b2 * inv],
    a: [1, a1 * inv, a2 * inv],
  };
};

/**
 * 一阶低通，极点在 z = 1-a。
 * 用来对比「一阶 vs 二阶」的滚降速度（-6dB/oct vs -12dB/oct）。
 */
export const onePole = (fs: number, fc: number): Biquad => {
  const a = Math.exp((-2 * Math.PI * fc) / fs);
  const b0 = 1 - a;
  return { b: [b0, 0, 0], a: [1, -a, 0] };
};

/**
 * 频率响应 H(e^{jω})，ω ∈ [0, π]。
 * 返回幅度与相位；相位未展开（由 complex.unwrapPhase 处理）。
 */
export const freqz = (
  b: ReadonlyArray<number>,
  a: ReadonlyArray<number>,
  points: number
): { w: Float64Array; mag: Float64Array; phase: Float64Array; groupDelay: Float64Array } => {
  const w = new Float64Array(points);
  const mag = new Float64Array(points);
  const phase = new Float64Array(points);
  const groupDelay = new Float64Array(points);

  const evalAt = (omega: number): { re: number; im: number } => {
    // 分子
    let nr = 0,
      ni = 0;
    for (let k = 0; k < b.length; k++) {
      nr += b[k] * Math.cos(-omega * k);
      ni += b[k] * Math.sin(-omega * k);
    }
    // 分母
    let dr = 0,
      di = 0;
    for (let k = 0; k < a.length; k++) {
      dr += a[k] * Math.cos(-omega * k);
      di += a[k] * Math.sin(-omega * k);
    }
    const d = dr * dr + di * di;
    if (d === 0) return { re: NaN, im: NaN };
    return { re: (nr * dr + ni * di) / d, im: (ni * dr - nr * di) / d };
  };

  // 先把每个频率点的复数值算出来（幅度与相位都从这里来）
  for (let i = 0; i < points; i++) {
    const omega = (Math.PI * i) / (points - 1);
    w[i] = omega;
    const h = evalAt(omega);
    mag[i] = Math.hypot(h.re, h.im);
    phase[i] = Math.atan2(h.im, h.re);
  }

  // 群延迟 τ = −dφ/dω。
  //
  // 两个坑都在这里：
  // 1) atan2 的结果在 ±π 处会跳一圈，单点差分看见那一跳就会算出一个巨大尖峰
  //    （实测末尾 −511，纯属翻页）→ 先把相位卷回成连续曲线再求导。
  // 2) 零点正好落在单位圆上时（低通在 Nyquist、陷波在中心频率），
  //    幅度是 0，相位在那一点没有定义，差分全是数值噪声。
  //    这些点的群延迟标成 NaN，让画图的人把线断开，而不是画一根乱跳的尖刺。
  let magMax = 0;
  for (let i = 0; i < points; i++) magMax = Math.max(magMax, mag[i]);

  const unwrapped = new Float64Array(points);
  let acc = phase[0];
  unwrapped[0] = acc;
  for (let i = 1; i < points; i++) {
    let d = phase[i] - phase[i - 1];
    if (d > Math.PI) d -= 2 * Math.PI;
    else if (d < -Math.PI) d += 2 * Math.PI;
    acc += d;
    unwrapped[i] = acc;
  }

  for (let i = 0; i < points; i++) {
    if (magMax > 0 && mag[i] < magMax * 1e-6) {
      groupDelay[i] = NaN;
      continue;
    }
    const lo = Math.max(0, i - 2);
    const hi = Math.min(points - 1, i + 2);
    const dOmega = w[hi] - w[lo];
    if (dOmega === 0) {
      groupDelay[i] = 0;
      continue;
    }
    groupDelay[i] = -(unwrapped[hi] - unwrapped[lo]) / dOmega;
  }

  return { w, mag, phase, groupDelay };
};

/**
 * biquad 的极零点（供第 6/7 课的极零点图）。
 * 二阶系统的根用求根公式直接解。
 */
export const polesZeros = (
  b: ReadonlyArray<number>,
  a: ReadonlyArray<number>
): { poles: { re: number; im: number }[]; zeros: { re: number; im: number }[] } => {
  const solve2 = (c2: number, c1: number, c0: number) => {
    const out: { re: number; im: number }[] = [];
    if (Math.abs(c2) < 1e-15) {
      if (Math.abs(c1) > 1e-15) out.push({ re: -c0 / c1, im: 0 });
      return out;
    }
    const disc = c1 * c1 - 4 * c2 * c0;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      out.push({ re: (-c1 + sq) / (2 * c2), im: 0 });
      out.push({ re: (-c1 - sq) / (2 * c2), im: 0 });
    } else {
      const sq = Math.sqrt(-disc);
      out.push({ re: -c1 / (2 * c2), im: sq / (2 * c2) });
      out.push({ re: -c1 / (2 * c2), im: -sq / (2 * c2) });
    }
    return out;
  };

  return {
    // 分子 b0 + b1 z^-1 + b2 z^-2 = 0 → 同乘 z²：b0 z² + b1 z + b2
    zeros: solve2(b[0], b[1], b[2]),
    // 分母同理
    poles: solve2(a[0], a[1], a[2]),
  };
};

/** 时域滤波（直接 I 型），返回与输入等长的输出 */
export const applyFilter = (x: ArrayLike<number>, { b, a }: Biquad): Float64Array => {
  const n = x.length;
  const out = new Float64Array(n);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < n; i++) {
    const x0 = x[i];
    const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
};

/** 把 Hz 映射成 0..1 的归一化频率，方便画横轴 */
export const hzToNorm = (f: number, fs: number): number => (2 * f) / fs;

/* ────────────────────────────────────────────────────────────
 * 第 6 课新增：把「极零点的位置」和「频响的形状」直接连起来
 * ──────────────────────────────────────────────────────────── */

export interface PZ {
  re: number;
  im: number;
}

/**
 * 直接由极零点算 H(e^{jω})，不经过 b、a 系数。
 *
 * 为什么需要它：第 6 课要让人「拖着极点看频响变」。拖动时极点在复平面上自由移动，
 * 它未必对应任何一个标准 biquad 的系数（RBJ 公式只管低通/高通那几个形状）。
 * 而 H(z) = Π(z − zₖ) / Π(z − pₖ) 对任意位置都成立——这是第 7 课的伏笔，
 * 这里先用它把「极点靠近单位圆 → 峰变高」这件事画出来。
 *
 * 约定：z = e^{jω}，所以「频率」就是沿单位圆走的角度，与第 1 课的转向一致。
 *
 * **关于增益**：极点只说明「峰在哪、多尖」，零点只说明「坑在哪」，
 * 两者都不含整体放大倍数——那个倍数就是分子多项式的首项系数 b0。
 * 所以 H(z) = b0 · Π(z − zₖ) / Π(z − pₖ)，`gain` 参数就是补这个 b0。
 * 不传 gain 时得到的是「形状」，画图归一化后完全够用；
 * 要跟 b/a 通路逐个点对上，就得把 b0 传进来（测试里就是这么验的）。
 */
export const freqzFromPZ = (
  poles: ReadonlyArray<PZ>,
  zeros: ReadonlyArray<PZ>,
  points: number,
  gain = 1
): { w: Float64Array; mag: Float64Array; phase: Float64Array; groupDelay: Float64Array } => {
  const w = new Float64Array(points);
  const mag = new Float64Array(points);
  const phase = new Float64Array(points);
  const groupDelay = new Float64Array(points);

  const evalAt = (omega: number): { re: number; im: number } => {
    const cr = Math.cos(omega);
    const ci = Math.sin(omega);
    let nr = 1;
    let ni = 0;
    for (const z of zeros) {
      const dr = cr - z.re;
      const di = ci - z.im;
      const t = nr * dr - ni * di;
      ni = nr * di + ni * dr;
      nr = t;
    }
    let dr2 = 1;
    let di2 = 0;
    for (const p of poles) {
      const qr = cr - p.re;
      const qi = ci - p.im;
      const t = dr2 * qr - di2 * qi;
      di2 = dr2 * qi + di2 * qr;
      dr2 = t;
    }
    const den = dr2 * dr2 + di2 * di2;
    if (den === 0) return { re: NaN, im: NaN };
    return { re: (gain * (nr * dr2 + ni * di2)) / den, im: (gain * (ni * dr2 - nr * di2)) / den };
  };

  for (let i = 0; i < points; i++) {
    const omega = (Math.PI * i) / (points - 1);
    w[i] = omega;
    const h = evalAt(omega);
    mag[i] = Math.hypot(h.re, h.im);
    phase[i] = Math.atan2(h.im, h.re);
  }

  // 群延迟 = −dφ/dω。直接对 atan2 的结果做差分会在 ±π 处跳变，
  // 一跳就是几个样本的假尖峰（实测末尾会出现 −511 这种值），所以先卷回再加宽窗。
  let prev = phase[0];
  let acc = phase[0];
  const unwrapped = new Float64Array(points);
  unwrapped[0] = acc;
  for (let i = 1; i < points; i++) {
    let d = phase[i] - prev;
    if (d > Math.PI) d -= 2 * Math.PI;
    else if (d < -Math.PI) d += 2 * Math.PI;
    acc += d;
    unwrapped[i] = acc;
    prev = phase[i];
  }

  for (let i = 0; i < points; i++) {
    const lo = Math.max(0, i - 2);
    const hi = Math.min(points - 1, i + 2);
    const dOmega = w[hi] - w[lo];
    if (dOmega === 0) {
      groupDelay[i] = 0;
      continue;
    }
    groupDelay[i] = -(unwrapped[hi] - unwrapped[lo]) / dOmega;
  }

  // 零点踩在单位圆上（幅度为 0）时相位没有定义，差分全是噪声 → 标 NaN 让线断开。
  // 阈值取峰值的一百万分之一：再往下已经是「数值上的零」，
  // 那里的相位每一点都在跳，画出来是一根竖直的乱刺，读者会以为滤波器有问题。
  let magMax = 0;
  for (let i = 0; i < points; i++) magMax = Math.max(magMax, mag[i]);
  for (let i = 0; i < points; i++) {
    if (magMax > 0 && mag[i] < magMax * 1e-6) groupDelay[i] = NaN;
  }

  return { w, mag, phase, groupDelay };
};

/** 对数间隔的频率数组（画 Bode 图用：低频要密、高频也要密，线性间隔两头都不够） */
export const logSpaced = (fMin: number, fMax: number, n: number): Float64Array => {
  const out = new Float64Array(n);
  const a = Math.log10(Math.max(fMin, 1e-6));
  const b = Math.log10(Math.max(fMax, 1e-6));
  for (let i = 0; i < n; i++) out[i] = Math.pow(10, a + ((b - a) * i) / (n - 1));
  return out;
};

/**
 * 单个角频率上的 H（幅度与相位）。
 *
 * 为什么还需要它：`freqz` 给的是 [0, π] 上等间隔的点，换算成 Hz 就是 0..fs/2 等间隔。
 * 但 Bode 图的横轴是对数的，20Hz 附近的细节在线性轴上只剩几个像素——
 * 所以画图时得先按对数取好频率，再逐点算 H，而不是「先等间隔算 256 点再插值」。
 */
export const responseAt = (
  b: ReadonlyArray<number>,
  a: ReadonlyArray<number>,
  omega: number
): { mag: number; phase: number } => {
  let nr = 0,
    ni = 0;
  for (let k = 0; k < b.length; k++) {
    nr += b[k] * Math.cos(-omega * k);
    ni += b[k] * Math.sin(-omega * k);
  }
  let dr = 0,
    di = 0;
  for (let k = 0; k < a.length; k++) {
    dr += a[k] * Math.cos(-omega * k);
    di += a[k] * Math.sin(-omega * k);
  }
  const d = dr * dr + di * di;
  if (d === 0) return { mag: 0, phase: 0 };
  const re = (nr * dr + ni * di) / d;
  const im = (ni * dr - nr * di) / d;
  return { mag: Math.hypot(re, im), phase: Math.atan2(im, re) };
};

/**
 * 实测滚降斜率（dB/倍频程）：量 |H| 在 f 和 2f 两点的差。
 *
 * 为什么要量而不是直接说「二阶就是 −12dB/oct」：这句话只在「已经进入阻带、
 * 而且远离 Nyquist」时才成立。截止点附近远不到 −12；而越接近 Nyquist，
 * 数字滤波器反而掉得更快（实测 8k→16k 这段是 −19，因为 16k 已经靠近 fs/2）。
 * 与其解释半天，不如让学生自己量两段、看出「斜率不是常数」。
 *
 * 2f 越过 Nyquist 时返回 NaN 而不是 0——0 看起来像「完全没衰减」，
 * 那是把「量不了」和「没有」混为一谈。
 */
export const rolloffDbPerOctave = (
  b: ReadonlyArray<number>,
  a: ReadonlyArray<number>,
  fs: number,
  f: number
): number => {
  if (2 * f >= fs / 2) return NaN;
  const at = (hz: number): number => {
    const omega = (2 * Math.PI * hz) / fs;
    let nr = 0,
      ni = 0;
    for (let k = 0; k < b.length; k++) {
      nr += b[k] * Math.cos(-omega * k);
      ni += b[k] * Math.sin(-omega * k);
    }
    let dr = 0,
      di = 0;
    for (let k = 0; k < a.length; k++) {
      dr += a[k] * Math.cos(-omega * k);
      di += a[k] * Math.sin(-omega * k);
    }
    const d = dr * dr + di * di;
    return d === 0 ? 0 : Math.hypot(nr, ni) / Math.sqrt(d);
  };
  const m1 = at(f);
  const m2 = at(2 * f);
  if (!(m1 > 0) || !(m2 > 0)) return 0;
  return 20 * Math.log10(m2 / m1);
};

/** 冲激响应：δ 进、波形出。滤波器的「指纹」。 */
export const impulseResponse = (f: Biquad, n: number): Float64Array => {
  const x = new Float64Array(n);
  x[0] = 1;
  return applyFilter(x, f);
};

/** 阶跃响应：看「过冲」和「振铃」最直观的输入 */
export const stepResponse = (f: Biquad, n: number): Float64Array => {
  const x = new Float64Array(n).fill(1);
  return applyFilter(x, f);
};

/** 从滤波器的极零点反推谐振频率与 Q（二阶近似），用于读数 */
export const resonanceOf = (
  poles: ReadonlyArray<PZ>
): { f0Norm: number; q: number; radius: number } => {
  if (poles.length === 0) return { f0Norm: 0, q: 0, radius: 0 };
  // 取上半平面那个极点
  const p = poles.find((v) => v.im >= 0) ?? poles[0];
  const radius = Math.hypot(p.re, p.im);
  const omega = Math.atan2(p.im, p.re);
  // 对二阶系统，Q ≈ ω0 / (2·(1−r))（r 越接近 1，Q 越高）
  const q = radius > 1e-6 ? omega / (2 * Math.max(1 - radius, 1e-6)) : 0;
  return { f0Norm: omega / Math.PI, q, radius };
};

/**
 * ════════════════════════════════════════════════════════════════
 * 以下是第 6 课「怎么把 F(jω) 测出来」用到的三个函数。
 * ════════════════════════════════════════════════════════════════
 *
 * 为什么要把「测量」写进内核：前面几屏的 |H| 都是算出来的——给定 b、a，
 * 代进 e^{-jω} 就有答案。可现实里没有人把 b、a 给你。你手上只有一台信号源
 * 和一支示波器，能做的只有「打进去一个信号、看它回应什么」。
 * 这三个函数就是把那件事做一遍，好让「测出来的曲线」不是画上去的装饰，
 * 而是真的从一段响应里算出来的。
 */

/**
 * 敲一下系统：给一段宽度为 pulseMs 毫秒的矩形脉冲，返回输入与输出。
 *
 * 两个刻意的选择：
 *  - 脉冲面积归一（每点 1/w），所以 sum 恒为 1。理想冲量的面积也是 1，
 *    这样响应幅度才和「真正的冲激响应」同一个量纲，后面算频谱时不用再补系数。
 *  - 宽度按采样点取整。48kHz 下 0.05ms 只有 2.4 个点，四舍五入到 2——
 *    这不是偷懒，现实里 DAC 也只能给整数个采样点。
 */
export interface KnockResult {
  /** 毫秒 */
  t: Float64Array;
  input: Float64Array;
  output: Float64Array;
  /** 脉冲实际占了多少个采样点 */
  width: number;
}

export const knockSystem = (
  f: Biquad,
  fs: number,
  pulseMs: number,
  n: number
): KnockResult => {
  const width = Math.max(1, Math.min(n, Math.round((pulseMs / 1000) * fs)));
  const input = new Float64Array(n);
  const amp = 1 / width;
  for (let i = 0; i < width; i++) input[i] = amp;
  const output = applyFilter(input, f);
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = (i / fs) * 1000;
  return { t, input, output, width };
};

/**
 * 从一段响应里把频率特性算出来 —— 书上的 (3.50) 式：
 *
 *     F(jω) = ∫₀^∞ h(t) e^{-jωt} dt
 *
 * 离散化就是 Σ h[k] e^{-jωk/fs}，注意**没有再除以 fs**：
 * h 已经是「单点冲激进去」的响应，它的 DTFT 直接就等于 biquad 的频率响应。
 * 多除一个 fs 会让整条曲线低 20·log₁₀(48000) ≈ 94 dB，图上什么都看不见。
 */
export const measureFrequencyResponse = (
  h: ArrayLike<number>,
  fs: number,
  freqs: ArrayLike<number>
): { mag: Float64Array; phase: Float64Array } => {
  const n = h.length;
  const m = freqs.length;
  const mag = new Float64Array(m);
  const phase = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const w = (2 * Math.PI * freqs[i]) / fs;
    let re = 0;
    let im = 0;
    // 逐点累加而不是整段 FFT：只要 200 个频率点，O(200·N) 比做一次
    // 16384 点 FFT 再插值还便宜，而且落点精确——插值会在这个演示里
    // 制造出「测量误差」的假象，正好盖掉我们想讲的那个真误差。
    for (let k = 0; k < n; k++) {
      const a = -w * k;
      re += h[k] * Math.cos(a);
      im += h[k] * Math.sin(a);
    }
    mag[i] = Math.hypot(re, im);
    phase[i] = Math.atan2(im, re);
  }
  return { mag, phase };
};

/**
 * 这个矩形脉冲自己覆盖了多宽的频带 —— 也就是它「能问到哪里」。
 *
 * 宽度为 w 个采样点、面积归一的矩形，频谱是
 *     |P(e^{jω})| = |sin(ωw/2) / (w·sin(ω/2))|
 * 连续近似就是 |sinc(fτ)|，第一个零点在 f = 1/τ。
 *
 * 这个函数存在的全部理由就是让那条灰线能被画出来：
 * 「测得偏低」不是系统的问题，是激励本身在那个频率上一个点都没有。
 */
export const pulseSpectrum = (
  freqs: ArrayLike<number>,
  pulseMs: number,
  fs: number
): Float64Array => {
  const width = Math.max(1, Math.round((pulseMs / 1000) * fs));
  const out = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) {
    const om = (2 * Math.PI * freqs[i]) / fs;
    const den = width * Math.sin(om / 2);
    if (Math.abs(den) < 1e-12) {
      out[i] = 1;
      continue;
    }
    out[i] = Math.abs(Math.sin((om * width) / 2) / den);
  }
  return out;
};

export { prewarp };
