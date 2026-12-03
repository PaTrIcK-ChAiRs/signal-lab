/**
 * 复数运算。
 *
 * 刻意用「两个平行 Float64Array」而不是对象数组：
 * FFT 要跑在 N=4096 的热路径上，对象数组会产生大量分配与 GC 抖动。
 * 这里只提供标量运算与少量打包工具，向量级操作留在各算法内部。
 */

export interface Complex {
  re: number;
  im: number;
}

export const cplx = (re: number, im = 0): Complex => ({ re, im });

/** 极坐标 → 直角坐标 */
export const fromPolar = (mag: number, phase: number): Complex => ({
  re: mag * Math.cos(phase),
  im: mag * Math.sin(phase),
});

/** 模 */
export const abs = (z: Complex): number => Math.hypot(z.re, z.im);

/** 辐角，范围 (-π, π] */
export const arg = (z: Complex): number => Math.atan2(z.im, z.re);

/** 共轭 */
export const conj = (z: Complex): Complex => ({ re: z.re, im: -z.im });

export const add = (a: Complex, b: Complex): Complex => ({
  re: a.re + b.re,
  im: a.im + b.im,
});

export const sub = (a: Complex, b: Complex): Complex => ({
  re: a.re - b.re,
  im: a.im - b.im,
});

export const mul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

/** 除以 real 标量 */
export const scale = (a: Complex, k: number): Complex => ({
  re: a.re * k,
  im: a.im * k,
});

export const div = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  if (d === 0) return { re: NaN, im: NaN };
  return {
    re: (a.re * b.re + a.im * b.im) / d,
    im: (a.im * b.re - a.re * b.im) / d,
  };
};

/** e^{iθ}，相量 */
export const cis = (theta: number): Complex => ({
  re: Math.cos(theta),
  im: Math.sin(theta),
});

/** 把角度卷回 (-π, π]，用于相位展开后的显示 */
export const wrapPhase = (p: number): number => {
  let x = p % (2 * Math.PI);
  if (x <= -Math.PI) x += 2 * Math.PI;
  else if (x > Math.PI) x -= 2 * Math.PI;
  return x;
};

/**
 * 相位展开：把锯齿状的 wrap 相位还原成连续曲线。
 * 相频响应必须展开，否则「线性相位」这个最重要的性质根本看不出来。
 */
export const unwrapPhase = (phase: ArrayLike<number>, tol = Math.PI): Float64Array => {
  const n = phase.length;
  const out = new Float64Array(n);
  if (n === 0) return out;
  out[0] = phase[0];
  let offset = 0;
  for (let i = 1; i < n; i++) {
    let d = phase[i] - phase[i - 1];
    if (d > tol) offset -= 2 * Math.PI;
    else if (d < -tol) offset += 2 * Math.PI;
    out[i] = phase[i] + offset;
  }
  return out;
};

/** dB，带下限保护（log10(0) 是负无穷，画图会炸） */
export const toDb = (x: number, floorDb = -120): number => {
  const a = Math.abs(x);
  if (a <= 0) return floorDb;
  return Math.max(floorDb, 20 * Math.log10(a));
};

/** 从 dB 还原线性幅度 */
export const fromDb = (db: number): number => Math.pow(10, db / 20);
