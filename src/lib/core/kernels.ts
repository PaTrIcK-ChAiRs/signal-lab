/**
 * 卷积核（系统的"指纹"）。
 *
 * 第 3 课的核心论点是：卷积这个操作只有一个，变的是 h。
 * 所以这里不写"回声函数""模糊函数"，而是写一堆 h 的形状，
 * 让视图可以拿任意两个组合起来跑 conv()——教的是一件事，不是五件事。
 *
 * 归一化分两种，别混：
 *  - unitSum：总和为 1。这是"只挪不改"的核（平均、模糊）。输入是常数，输出还是那个常数。
 *  - unitPeak：峰值为 1。这是"看形状"用的（画图、电缆响应）。
 * 用错了就会出现"模糊之后图变暗"这种假象。
 */

export const sumOfKernel = (h: ArrayLike<number>): number => {
  let s = 0;
  for (let i = 0; i < h.length; i++) s += h[i];
  return s;
};

export const kernelPeak = (h: ArrayLike<number>): number => {
  let m = 0;
  for (let i = 0; i < h.length; i++) {
    const v = Math.abs(h[i]);
    if (v > m) m = v;
  }
  return m;
};

/** 归一化到总和为 1。总和为 0 时返回全零（不能除零） */
export const unitSum = (h: ArrayLike<number>): Float64Array => {
  const out = new Float64Array(h.length);
  const s = sumOfKernel(h);
  if (s === 0) return out;
  for (let i = 0; i < h.length; i++) out[i] = h[i] / s;
  return out;
};

/** 归一化到峰值为 1，只影响画图高度，不改变"和"的物理含义 */
export const unitPeak = (h: ArrayLike<number>): Float64Array => {
  const out = new Float64Array(h.length);
  const m = kernelPeak(h);
  if (m === 0) return out;
  for (let i = 0; i < h.length; i++) out[i] = h[i] / m;
  return out;
};

/** 单位脉冲：卷积的"1"。任何信号卷上它都原样返回 */
export const deltaKernel = (n = 1, at = 0): Float64Array => {
  const out = new Float64Array(Math.max(1, n));
  if (at >= 0 && at < out.length) out[at] = 1;
  return out;
};

/** 矩形窗（滑动平均）。长度 n，每个权重 1/n */
export const rectKernel = (n: number): Float64Array => {
  const out = new Float64Array(Math.max(1, Math.floor(n)));
  out.fill(1);
  return unitSum(out);
};

/** 三角形窗（两次矩形窗卷自己，所以边缘更软） */
export const triKernel = (n: number): Float64Array => {
  const len = Math.max(1, Math.floor(n));
  const out = new Float64Array(len);
  const mid = (len - 1) / 2;
  for (let i = 0; i < len; i++) out[i] = 1 - Math.abs(i - mid) / (mid + 1);
  return unitSum(out);
};

/**
 * 高斯核（图像模糊用的就是它）。
 *
 * 中心放在窗口正中，所以它是对称的、非因果的——真实镜头也是提前"看到"了未来的像素才糊的。
 * 第 3 课的图直接用它，不必纠结因果性。
 */
export const gaussKernel = (n: number, sigma?: number): Float64Array => {
  const len = Math.max(1, Math.floor(n));
  const s = sigma === undefined || sigma <= 0 ? Math.max(0.6, len / 6) : sigma;
  const mid = (len - 1) / 2;
  const out = new Float64Array(len);
  const k = 1 / (2 * s * s);
  for (let i = 0; i < len; i++) {
    const d = i - mid;
    out[i] = Math.exp(-d * d * k);
  }
  return unitSum(out);
};

/** 单边指数衰减（RC 电路的冲激响应）。因果：只有 t >= 0 才有值 */
export const expKernel = (n: number, tau?: number): Float64Array => {
  const len = Math.max(1, Math.floor(n));
  const t = tau === undefined || tau <= 0 ? Math.max(0.5, len / 4) : tau;
  const out = new Float64Array(len);
  for (let i = 0; i < len; i++) out[i] = Math.exp(-i / t);
  return unitSum(out);
};

/**
 * 电缆的脉冲响应（第 3 课历史场景用）。
 *
 * 1855 年开尔文把海底电缆当成一条 RC 传输线，用的是扩散方程——
 * 和第 2 课那根杆上的热传导是同一个方程。所以单个脉冲进去，
 * 出来是一个"延迟 + 高斯形展开"的包：形状是高斯，但因果（t < 0 时为 0）。
 *
 * 参数 delay 是峰值到达的时刻，sigma 是抹开的宽窄。
 */
export const cableResponse = (n: number, delay: number, sigma: number): Float64Array => {
  const len = Math.max(1, Math.floor(n));
  const d0 = Math.max(0, delay);
  const s = Math.max(0.5, sigma);
  const out = new Float64Array(len);
  const k = 1 / (2 * s * s);
  for (let i = 0; i < len; i++) {
    const d = i - d0;
    if (d < 0) continue;
    out[i] = Math.exp(-d * d * k);
  }
  return unitSum(out);
};

/**
 * 稀疏核：几个回声。
 * taps 里每个 {delay, gain} 在对应位置摆一个 gain。
 * 这就是"浴室的指纹"——它几乎是空的，只有几个点有值。
 */
export const echoKernel = (
  n: number,
  taps: ReadonlyArray<{ delay: number; gain: number }>
): Float64Array => {
  const out = new Float64Array(Math.max(1, n));
  for (const t of taps) {
    if (t.delay < 0 || t.delay >= out.length) continue;
    out[t.delay] += t.gain;
  }
  return out;
};
