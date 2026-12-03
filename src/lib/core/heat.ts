/**
 * 一维热传导 —— 傅里叶级数真正的出生地。
 *
 * 物理设定：一根均匀细杆，两端绝热（∂u/∂x = 0），初始温度分布 u(x,0) = f(x)。
 *
 *   ∂u/∂t = α ∂²u/∂x²
 *
 * 关键事实：cos(kπx) 是这个方程在绝热边界下的「形状不变解」：
 *   ∂²/∂x² cos(kπx) = −(kπ)² cos(kπx)
 * 也就是说，把一个余弦代进方程，它出来还是它自己，只是被乘了个常数。
 * 于是每个模式的演化完全独立，只是按自己的速率指数衰减：
 *
 *   u(x,t) = c₀ + Σ_{k≥1} c_k·cos(kπx)·e^{−α(kπ)²t}
 *
 * 这就是第 2 课的核心论点：傅里叶的贡献不是「能拼出任何波形」，
 * 而是「拼出来的每一块都互不干扰」。解耦。
 *
 * 为了在页面上好看，这里取 L = 1、α = 1，于是 t 是无量纲时间。
 */

/** 初始温度分布的可选形状 */
export type HeatProfile = 'blob' | 'two';

/**
 * 初始温度分布。
 *
 * 选高斯团而不是方波，是刻意的：方波自带不连续，会和后面第 9 步的 Gibbs
 * 撞车——学生会在「我以为这里讲热传导」的一屏突然看到振铃，以为出了 bug。
 * 高斯团光滑、无振铃，让「高频先死」这件事看得干干净净。
 *
 * 同时刻意让团**偏在左边**（center = 0.32），不放在正中：
 *
 * 放在正中的高斯团关于 x = 0.5 对称，而 cos(kπx) 在 k 为奇数时关于 x = 0.5
 * 是反对称的——于是所有奇次系数严格为 0。柱状图就会变成 0, 0.28, 0, 0.23,
 * 0, 0.16… 一路空格与柱子交替，看起来像等高栅栏，反而看不出衰减。
 * 偏一点就没有这个对称性，每根柱子都在，衰减过程一眼可见。
 * 这在物理上也更自然：真实实验里没人能把热源正好放在杆正中间。
 */
export const heatProfile = (n: number, kind: HeatProfile = 'blob'): Float64Array => {
  const out = new Float64Array(n);
  const denom = Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const x = i / denom;
    if (kind === 'blob') {
      const d = (x - 0.32) / 0.09;
      out[i] = Math.exp(-0.5 * d * d);
    } else {
      const d1 = (x - 0.22) / 0.05;
      const d2 = (x - 0.68) / 0.05;
      out[i] = Math.exp(-0.5 * d1 * d1) + 0.75 * Math.exp(-0.5 * d2 * d2);
    }
  }
  return out;
};

/**
 * 把 f(x) 展开成余弦级数系数（绝热边界 → 只有余弦项，没有正弦项）。
 *
 *   c₀ = ∫₀¹ f dx,  c_k = 2∫₀¹ f(x)cos(kπx)dx  (k ≥ 1)
 *
 * 用矩形法做数值积分。n 取 256~512 时，对教学用的光滑分布误差在 1e-6 量级，
 * 远超「肉眼看得出一条曲线是否重合」的要求。
 */
export const cosineCoefficients = (f: ArrayLike<number>, kmax: number): Float64Array => {
  const n = f.length;
  const out = new Float64Array(kmax + 1);
  const denom = Math.max(1, n - 1);
  for (let k = 0; k <= kmax; k++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += f[i] * Math.cos(Math.PI * k * (i / denom));
    }
    out[k] = (k === 0 ? 1 : 2) * (s / denom);
  }
  return out;
};

/** 单个模式在时刻 t 的衰减因子 e^{−k²π²t} */
export const heatDecay = (k: number, t: number): number =>
  Math.exp(-(k * k) * Math.PI * Math.PI * t);

/**
 * 时刻 t 的温度分布。
 *
 * 注意：k 越大衰减越快（k² 在指数上）。这就是「温度趋于均匀 = 高频先死」的全部内容。
 */
export const heatAt = (n: number, coeffs: ArrayLike<number>, t: number): Float64Array => {
  const kmax = coeffs.length - 1;
  const out = new Float64Array(n);
  const denom = Math.max(1, n - 1);

  // 先把衰减因子算一次：n 个点共用同一组因子，省掉 n×kmax 次 exp
  const decay = new Float64Array(kmax + 1);
  for (let k = 0; k <= kmax; k++) decay[k] = heatDecay(k, t);

  for (let i = 0; i < n; i++) {
    const x = i / denom;
    let s = 0;
    for (let k = 0; k <= kmax; k++) {
      if (decay[k] < 1e-12) continue;
      s += coeffs[k] * decay[k] * Math.cos(Math.PI * k * x);
    }
    out[i] = s;
  }
  return out;
};

/** 各模式当前的总幅度 |c_k|·e^{−k²π²t}，给柱状图用 */
export const modeAmplitudes = (
  coeffs: ArrayLike<number>,
  t: number,
  kmax: number
): Float64Array => {
  const out = new Float64Array(kmax + 1);
  for (let k = 0; k <= kmax && k < coeffs.length; k++) {
    out[k] = Math.abs(coeffs[k]) * heatDecay(k, t);
  }
  return out;
};
