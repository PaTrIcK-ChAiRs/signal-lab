/**
 * 拉普拉斯与连续系统（第 8 课内核）
 *
 * 这一课要接的是第 7 课留下的那句话：「桥是 z = e^{sT}」。
 *
 * 三个约定写在这里，免得每个视图各写一套：
 *
 * 1. **连续系统用「二阶标准型」当唯一原型**。理由和第 3 课只写「一堆 h 的形状」一样：
 *    高阶系统在工程上都会被拆成二阶节的级联（不是数学近似，是数值稳定性的要求），
 *    所以二阶讲透，剩下的只是接线。原型是
 *        H(s) = ωₙ² / (s² + 2ζωₙ s + ωₙ²)
 *    它有两个旋钮：ωₙ 管「快慢」，ζ 管「以什么方式回到稳态」。
 *
 * 2. **极点的两种写法必须能互相换算**：
 *        s = −ζωₙ ± jωₙ√(1−ζ²)      （阻尼比 / 自然频率）
 *        s = σ ± jω                 （实部 / 虚部）
 *    书本上前一种多，图上后一种直观。两者之间必须有一个往返无损的换算函数，
 *    否则「拖 s 平面上的点」和「调 ζ 滑块」会各自漂移，学生一拖就对不上。
 *
 * 3. **阶跃响应给解析解，不用数值积分**。理由：这一课的核心是「ζ 变一点，形状怎么变」，
 *    数值积分在不同 ζ 下步长误差不一样，会让学生误以为是物理现象。
 *    解析解在 ζ→1 附近有 0/0，必须分三支写（欠阻尼 / 临界 / 过阻尼），不能偷懒。
 */

export interface SPole {
  re: number;
  im: number;
}

export interface SecondOrder {
  zeta: number;
  wn: number;
}

const EPS = 1e-9;

/** 复数模 */
const abs2 = (p: SPole): number => Math.hypot(p.re, p.im);

/**
 * ζ / ωₙ → 一对极点（取上半平面那个）。
 * ζ > 1 时返回实轴上的**外侧**那个根（离虚轴更远的那个是更慢的模态，拖它更直观）。
 */
export const polesOf = (zeta: number, wn: number): SPole => {
  const z = Math.max(zeta, 0);
  const w = Math.max(wn, EPS);
  if (z < 1) {
    const wd = w * Math.sqrt(Math.max(0, 1 - z * z));
    return { re: -z * w, im: wd };
  }
  // 临界与过阻尼：实根 −ωₙ(ζ ∓ √(ζ²−1))，取靠近虚轴的那个（慢模态）
  const root = Math.sqrt(Math.max(0, z * z - 1));
  return { re: -w * (z - root), im: 0 };
};

/**
 * 一对极点（取上半平面）→ ζ / ωₙ。
 * ωₙ 是极点到原点的距离，ζ = −实部 / ωₙ。
 * 这是 polesOf 的逆运算，视图里拖点之后必须走这里回写滑块。
 *
 * **实轴上的极点是个例外，也是唯一的信息损失点**：一个实根 −a 只告诉我们
 * 「有一支按 e^{−at} 衰减」，它可能是任意一对过阻尼极点里的慢的那支。
 * 这里取**临界阻尼**（ζ = 1、ωₙ = a）当代表：它的两个根都在 −a 上，
 * 与 ζ → 1⁻ 的极限连续，拖动时不会跳。过阻尼那支会退化成临界，这是刻意的。
 */
export const secondOrderOf = (p: SPole): SecondOrder => {
  const wn = Math.max(abs2(p), EPS);
  if (Math.abs(p.im) < 1e-9) return { zeta: 1, wn };
  const zeta = Math.max(0, -p.re / wn);
  return { zeta, wn };
};

/** 阻尼振荡的角频率 ωd = ωₙ√(1−ζ²)；ζ ≥ 1 时没有振荡，返回 0 */
export const dampedFreq = (zeta: number, wn: number): number =>
  zeta < 1 ? wn * Math.sqrt(Math.max(0, 1 - zeta * zeta)) : 0;

/**
 * 二阶系统的阶跃响应（解析解）。
 * 分三支的理由见文件头第 3 条：ζ→1 时公式里的 √(1−ζ²) 在分母上，直接算会炸。
 */
export const stepResponseCT = (
  zeta: number,
  wn: number,
  t: ArrayLike<number>,
  out?: Float64Array
): Float64Array => {
  const n = t.length;
  const y = out && out.length === n ? out : new Float64Array(n);
  const z = Math.max(zeta, 0);
  const w = Math.max(wn, EPS);

  if (z < 1 - 1e-6) {
    const wd = w * Math.sqrt(1 - z * z);
    const k = z / Math.sqrt(1 - z * z);
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      const e = Math.exp(-z * w * ti);
      y[i] = 1 - e * (Math.cos(wd * ti) + k * Math.sin(wd * ti));
    }
  } else if (z <= 1 + 1e-6) {
    // 临界阻尼：y = 1 − e^{−ωₙt}(1 + ωₙt)
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      y[i] = 1 - Math.exp(-w * ti) * (1 + w * ti);
    }
  } else {
    // 过阻尼：两个实极点，y = 1 + B e^{s₁t} + C e^{s₂t}
    const root = Math.sqrt(z * z - 1);
    const s1 = -w * (z - root);
    const s2 = -w * (z + root);
    const B = (w * w) / (s1 * (s1 - s2));
    const C = (w * w) / (s2 * (s2 - s1));
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      y[i] = 1 + B * Math.exp(s1 * ti) + C * Math.exp(s2 * ti);
    }
  }
  return y;
};

/**
 * 二阶系统的冲激响应（解析解）。
 * 这一条在视图里用来画「音色指纹」：ζ 小时它会像钟一样响，ζ 大时一下就没了。
 */
export const impulseCT = (
  zeta: number,
  wn: number,
  t: ArrayLike<number>,
  out?: Float64Array
): Float64Array => {
  const n = t.length;
  const y = out && out.length === n ? out : new Float64Array(n);
  const z = Math.max(zeta, 0);
  const w = Math.max(wn, EPS);

  if (z < 1 - 1e-6) {
    const wd = w * Math.sqrt(1 - z * z);
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      y[i] = ((w * w) / wd) * Math.exp(-z * w * ti) * Math.sin(wd * ti);
    }
  } else if (z <= 1 + 1e-6) {
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      y[i] = w * w * ti * Math.exp(-w * ti);
    }
  } else {
    const root = Math.sqrt(z * z - 1);
    const s1 = -w * (z - root);
    const s2 = -w * (z + root);
    const k = (w * w) / (s1 - s2);
    for (let i = 0; i < n; i++) {
      const ti = t[i];
      y[i] = k * (Math.exp(s1 * ti) - Math.exp(s2 * ti));
    }
  }
  return y;
};

/** 超调量（百分比）。ζ ≥ 1 时恒为 0——过阻尼系统从不冲过头。 */
export const overshootPct = (zeta: number): number => {
  if (zeta >= 1 || zeta < 0) return 0;
  return Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)) * 100;
};

/** 峰值时间（秒）。ζ ≥ 1 时没有峰，返回 Infinity。 */
export const peakTime = (zeta: number, wn: number): number => {
  const wd = dampedFreq(zeta, wn);
  return wd > EPS ? Math.PI / wd : Infinity;
};

/**
 * 调节时间（进入 ±2% 带并不再出来的时刻）。
 * 用 4/(ζωₙ) 这个经典近似，但**过阻尼时要实测**：
 * 那里有两个实极点，慢的那个才是主导，4/ζωₙ 会明显偏小。
 */
export const settlingTime = (zeta: number, wn: number, band = 0.02): number => {
  const w = Math.max(wn, EPS);
  const z = Math.max(zeta, EPS);
  if (z < 1) return -Math.log(band * Math.sqrt(1 - z * z)) / (z * w);
  // 过阻尼/临界：慢极点的实部决定，还要留一点给「两个指数叠加」的过程
  const slow = -polesOf(z, w).re;
  return Math.max(0, -Math.log(band) / Math.max(slow, EPS));
};

/**
 * 稳定性判定：极点的实部决定包络 e^{σt}。
 * 用一个**显式阈值**而不是 `re < 0`：浮点算出来的「虚轴上的极点」常有 1e-17 的实部，
 * 直接比大小会随机判成不稳定。
 */
export const stabilityOf = (p: SPole): 'stable' | 'marginal' | 'unstable' => {
  if (p.re < -1e-9) return 'stable';
  if (p.re <= 1e-9) return 'marginal';
  return 'unstable';
};

/**
 * s 平面 → z 平面：z = e^{sT}。
 * 这是整站主线的收口，注释里必须写清楚它把什么东西映成了什么：
 *   s 的左半平面（σ<0）→ 单位圆内（|z|<1）
 *   s 的虚轴（σ=0）   → 单位圆上（|z|=1）
 *   s 的右半平面（σ>0）→ 单位圆外（|z|>1）
 *   s 平面每一条高 2π/T 的水平带 → 被整个卷成一次 z 平面
 * 最后一条是混叠在连续世界的对应物：同一个 z 对应无穷多个 s，差 2π/T 的整数倍。
 */
export const mapSToZ = (s: SPole, T: number): SPole => {
  const mag = Math.exp(s.re * T);
  const ang = s.im * T;
  return { re: mag * Math.cos(ang), im: mag * Math.sin(ang) };
};

/** mapSToZ 的逆，主值分支（虚部落在 (−π/T, π/T]）。用来在图上画「同一个 z 的全部来源」。 */
export const mapZToS = (z: SPole, T: number): SPole => {
  const mag = Math.max(abs2(z), 1e-300);
  return { re: Math.log(mag) / T, im: Math.atan2(z.im, z.re) / T };
};

/**
 * 连续系统的频率响应 H(jω)：把 s = jω 代进去。
 * 返回的是二阶标准型的值，与 filters.ts 的 `responseAt` 是同一件事的两个世界——
 * 这一课要在图上把「s 平面上沿虚轴走一圈」和「Bode 图」对上。
 */
export const responseCT = (
  zeta: number,
  wn: number,
  omega: number
): { mag: number; phase: number } => {
  const w = Math.max(wn, EPS);
  const den = { re: w * w - omega * omega, im: 2 * Math.max(zeta, 0) * w * omega };
  const num = w * w;
  const d = den.re * den.re + den.im * den.im;
  if (d < 1e-300) {
    // ω = ωₙ 且 ζ = 0：无阻尼共振，幅度真为无穷
    return { mag: Infinity, phase: 0 };
  }
  return { mag: num / Math.sqrt(d), phase: -Math.atan2(den.im, den.re) };
};

/** 时间轴（秒），从 0 开始。 */
export const timeAxisCT = (n: number, dt: number): Float64Array => {
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = i * dt;
  return t;
};
