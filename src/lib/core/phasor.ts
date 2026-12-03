/**
 * 相量（phasor）相关的纯函数。
 *
 * 这一课的全部数学只有一句话：**乘一个模为 1 的复数，就是旋转**。
 * 下面这些函数都是那句话的算术展开，不是新的数学。
 *
 * 为什么单独开一个文件而不塞进 complex.ts：
 * complex.ts 是给 FFT 用的标量运算，要跑在热路径上，只放最底层的东西；
 * phasor.ts 是给「讲圆和箭头」用的，允许返回数组、允许为了方便画图而重复计算。
 */

import { type Complex, cplx, cis, mul, arg, abs, wrapPhase } from './complex.ts';

/** 把 z 绕原点转 theta 弧度。模不变——这是旋转，不是缩放 */
export const rotate = (z: Complex, theta: number): Complex => mul(z, cis(theta));

/**
 * 单位圆上的采样点，首尾相接（最后一个点回到起点）。
 * 画圆时不能省这一步，否则闭合路径会留下一条穿过圆心的弦。
 */
export const unitCircle = (n = 240): { x: Float64Array; y: Float64Array } => {
  const x = new Float64Array(n + 1);
  const y = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const th = (2 * Math.PI * i) / n;
    x[i] = Math.cos(th);
    y[i] = Math.sin(th);
  }
  return { x, y };
};

/**
 * 圆上一点随时间的两个投影。
 *
 * 这是整课要讲的东西的可视化素材：一个点在圆上匀速转，
 * 它在横轴上的影子描出余弦，在纵轴上的影子描出正弦。
 */
export const projections = (
  n: number,
  cycles = 1,
  phase = 0
): { t: Float64Array; cos: Float64Array; sin: Float64Array } => {
  const t = new Float64Array(n);
  const c = new Float64Array(n);
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const th = phase + 2 * Math.PI * cycles * (i / (n - 1));
    t[i] = i / (n - 1);
    c[i] = Math.cos(th);
    s[i] = Math.sin(th);
  }
  return { t, cos: c, sin: s };
};

/**
 * i 的连续幂：1, i, −1, −i, 1…
 *
 * 「i² = −1」之所以让人卡住，是因为把它当成一个数看；
 * 一旦看成「转 90°」，i² 就是转两个 90°——正好朝向反面。
 */
export const powersOfI = (n = 8): Complex[] => {
  const out: Complex[] = [];
  for (let k = 0; k < n; k++) out.push(cplx(Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)));
  return out;
};

/**
 * 两个相量的相位差，卷回 (−π, π]。
 * 电气里这个数叫「功率因数角」，它决定电流是超前还是滞后电压。
 */
export const phaseDiff = (a: Complex, b: Complex): number => wrapPhase(arg(a) - arg(b));

/**
 * e^{iθ} 与 e^{−iθ} 的平均正好是 cos θ。
 *
 * 这是「负频率」唯一需要记住的事实：负频率不是某种奇怪的东西，
 * 它是反着转的那个点，而它必须存在，余弦才凑得出来。
 * 第 2 课里频谱对称的那两根柱子，就是这两个点。
 */
export const cosFromTwoSpinners = (theta: number): { sum: Complex; half: number } => {
  const a = cis(theta);
  const b = cis(-theta);
  return { sum: cplx(a.re + b.re, a.im + b.im), half: Math.cos(theta) };
};

/** 把弧度说成人话：超前 37° / 滞后 90° / 同相 */
export const describePhase = (rad: number): string => {
  const deg = (rad * 180) / Math.PI;
  if (Math.abs(deg) < 0.5) return '同相';
  return deg > 0 ? `超前 ${deg.toFixed(0)}°` : `滞后 ${(-deg).toFixed(0)}°`;
};

/** 相量的幅度与相位（极坐标），画箭头时用 */
export const polar = (z: Complex): { mag: number; phase: number } => ({
  mag: abs(z),
  phase: arg(z),
});
