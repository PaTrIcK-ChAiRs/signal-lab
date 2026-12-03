/**
 * z 变换这一课的内核。
 *
 * ── 这一课只回答一个问题：极点到底是从哪来的 ──
 * 第 6 课把极点当成一个可以拖动的手柄，拖近了峰就变高。但那个手柄是谁给装的？
 * 答案是：它来自系统自己的差分方程。把 x[n] = a₁x[n−1] + a₂x[n−2] 里的
 * x[n] 换成 zⁿ，就得到特征方程 z² = a₁z + a₂，两个根就是两个极点。
 *
 * 所以这个文件里最关键的两个函数是 recurrenceRoots（递推 → 根）和
 * poleSequence（根 → 时域序列）。前者回答「从哪来」，后者回答「长成什么样」。
 *
 * ── 为什么用斐波那契做开场 ──
 * 因为它是这个想法最干净的实例：两个根 (1±√5)/2 一个在单位圆外、一个在圆内，
 * 圆外那个决定增长速度，圆内那个贡献迅速衰减到可以忽略——所以 F(n) 只要
 * 取 Φⁿ/√5 四舍五入就对了。学生在这里第一次看到「极点的位置 = 长期行为」，
 * 而且是用一个他早就会算的数列验证的。
 *
 * ── 符号约定 ──
 * 与第 6 课一致：正频率逆时针，z = r·e^{jθ}。序列 aⁿ 对应极点 z = a。
 */

export interface Root {
  re: number;
  im: number;
}

/** 黄金比 (1+√5)/2 ≈ 1.618 */
export const PHI = (1 + Math.sqrt(5)) / 2;
/** 负倒数 (1−√5)/2 = −1/Φ ≈ −0.618 */
export const PSI = (1 - Math.sqrt(5)) / 2;

/** 斐波那契 1,1,2,3,5,8…（从 x[0]=1 开始，不是从 0 开始） */
export const fibonacci = (n: number): Float64Array => {
  const out = new Float64Array(Math.max(1, n));
  out[0] = 1;
  if (out.length > 1) out[1] = 1;
  for (let i = 2; i < out.length; i++) out[i] = out[i - 1] + out[i - 2];
  return out;
};

/**
 * 比内公式的三条曲线。下标 i 对应数列的第 i 项（i = 0 是 1，与 fibonacci() 对齐）。
 *
 *   exact[i] = (Φ^(i+1) − ψ^(i+1))/√5   真的第 i 项（整数）
 *   main[i]  = Φ^(i+1)/√5               只留圆外那个极点
 *   tail[i]  = −ψ^(i+1)/√5              圆内那个极点的贡献（正负交替，绝对值越来越小）
 *
 * 三者满足 exact = main + tail。main 四舍五入就等于 exact —— 因为 |tail| < 1/2。
 * 注意指数从 i+1 起：Φ⁰ 那项对应的是 F(0) = 0，而我们要的数列从 F(1) = 1 开始。
 */
export const binetTerms = (
  n: number
): { exact: Float64Array; main: Float64Array; tail: Float64Array } => {
  const len = Math.max(1, n);
  const exact = new Float64Array(len);
  const main = new Float64Array(len);
  const tail = new Float64Array(len);
  const root5 = Math.sqrt(5);
  let p = PHI;
  let q = PSI;
  for (let i = 0; i < len; i++) {
    main[i] = p / root5;
    tail[i] = -q / root5;
    exact[i] = main[i] + tail[i];
    p *= PHI;
    q *= PSI;
  }
  return { exact, main, tail };
};

/** 二次方程 a·z² + b·z + c = 0 的两个根 */
export const polyRoots2 = (a: number, b: number, c: number): Root[] => {
  if (Math.abs(a) < 1e-12) {
    // 退化成一次方程，只有一个有限根
    if (Math.abs(b) < 1e-12) return [];
    return [{ re: -c / b, im: 0 }];
  }
  const disc = b * b - 4 * a * c;
  // 判别式要按量级判零：1.6² − 4·0.64 在浮点里等于 4.4e-16 而不是 0，
  // 直接用会让「精确重根」被算成两个差 1e-8 的实根。
  const scale = b * b + Math.abs(4 * a * c);
  if (Math.abs(disc) <= 1e-12 * Math.max(1, scale)) {
    return [
      { re: -b / (2 * a), im: 0 },
      { re: -b / (2 * a), im: 0 }
    ];
  }
  if (disc > 0) {
    const s = Math.sqrt(disc);
    return [
      { re: (-b + s) / (2 * a), im: 0 },
      { re: (-b - s) / (2 * a), im: 0 }
    ];
  }
  const s = Math.sqrt(-disc);
  const re = -b / (2 * a);
  const im = s / (2 * a);
  return [
    { re, im },
    { re, im: -im }
  ];
};

/**
 * 递推 x[n] = a1·x[n−1] + a2·x[n−2] 对应的两个极点。
 *
 * 推导只有一步：假设解的形状是 x[n] = zⁿ，代进去，
 *   zⁿ = a1·zⁿ⁻¹ + a2·zⁿ⁻²
 * 两边除以 zⁿ⁻²（z≠0 时），
 *   z² = a1·z + a2   ⟹   z² − a1·z − a2 = 0
 * 这个式子不依赖 n，所以只要它成立，zⁿ 就从头到尾满足递推——
 * 这就是为什么「指数」是线性递推的天然解，也是第 2 课「正弦是不变量」的离散版本。
 */
export const recurrenceRoots = (a1: number, a2: number): Root[] =>
  polyRoots2(1, -a1, -a2);

/**
 * 一对共轭极点长出来的时域序列：x[n] = rⁿ·cos(θn)。
 *
 * 拆开看三个因子：rⁿ 管包络（衰减还是增长），cos(θn) 管每拍摆到哪，
 * 两者相乘就是「一边振荡一边衰减/增长」——这就是音叉和啸叫的全部区别。
 */
export const poleSequence = (r: number, theta: number, n: number): Float64Array => {
  const out = new Float64Array(Math.max(1, n));
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.pow(r, i) * Math.cos(theta * i);
  }
  return out;
};

/** 每拍变化的比例（r=1 是原地不动的边缘） */
export const growthPerBeat = (r: number): number => r - 1;

/** 振荡一个完整周期要几拍。θ→0 时返回 Infinity（根本不振） */
export const beatsPerCycle = (theta: number): number =>
  Math.abs(theta) < 1e-9 ? Infinity : (2 * Math.PI) / Math.abs(theta);

/** 所有极点都在单位圆内才算稳定（圆上是不稳定的边缘） */
export const isStable = (roots: readonly Root[]): boolean =>
  roots.length > 0 && roots.every((p) => Math.hypot(p.re, p.im) < 1 - 1e-12);

/** 所有极点里最大的那个半径——它决定收敛域的边界，也决定系统是衰减还是发散 */
export const poleRadius = (roots: readonly Root[]): number => {
  let m = 0;
  for (const p of roots) m = Math.max(m, Math.hypot(p.re, p.im));
  return m;
};

/**
 * 收敛域。有理 X(z) 在极点处一定发散，所以 ROC 是被极点围起来的环形区域。
 *
 * 同一个 X(z) = z/(z − a) 有两套完全不同的序列：
 *   右边（因果，n ≥ 0）：aⁿ，ROC 是 |z| > |a|
 *   左边（反因果，n ≤ −1）：−aⁿ，ROC 是 |z| < |a|
 * 公式只是一个分式，光有分式不足以确定序列——这是 z 变换跟傅里叶变换最大的不同，
 * 也是课本里最容易被跳过的一节。
 */
export const rocOf = (
  roots: readonly Root[],
  causal: boolean
): { radius: number; side: 'outside' | 'inside'; kind: 'causal' | 'anticausal' } => ({
  radius: poleRadius(roots),
  side: causal ? 'outside' : 'inside',
  kind: causal ? 'causal' : 'anticausal'
});

/**
 * 两边序列：x[n] = aⁿ（n ≥ 0，因果）或 x[n] = −aⁿ（n ≤ −1，反因果）。
 * 返回的数组下标 0 对应 n = 0，负下标那部分用 `neg` 单独给——
 * 理由是画图时左右两边要分开画，硬塞进一个数组里会看不出哪边是「过去」。
 */
export const geometricSequence = (
  a: number,
  n: number,
  causal: boolean
): { pos: Float64Array; neg: Float64Array } => {
  const len = Math.max(1, n);
  const pos = new Float64Array(len);
  const neg = new Float64Array(len);
  if (causal) {
    for (let i = 0; i < len; i++) pos[i] = Math.pow(a, i);
  } else {
    // n = −1, −2, …（neg[k] 对应 n = −(k+1)）
    for (let k = 0; k < len; k++) neg[k] = -Math.pow(a, k + 1);
  }
  return { pos, neg };
};
