/**
 * 采样与混叠（第 4 课）。
 *
 * 这一课的核心事实只有一条：
 *   采样之后，你分不清 f 和 f ± fs、f ± 2fs……
 *   它们长成完全相同的数字串。
 *
 * 所以这里不提供"采样定理的证明"，只提供三个能算的东西：
 *   1. perceivedFreq —— 眼睛/耳朵实际"看到"的频率（带符号，负 = 倒转）
 *   2. aliasFamilies —— 所有和 f 无法区分的真实频率
 *   3. sampleTimes  —— 采样时刻
 *
 * ── 符号约定（写在这里，免得每个视图各写一套、各错一处）──
 * 正频率 = 逆时针 / 正转；负频率 = 顺时针 / 倒转。
 * 折叠结果落在 [-fs/2, fs/2)，**不是** [0, fs/2)。
 * 后者会丢掉"倒转"这个信息，而倒转正是车轮效应最抓人的地方——
 * 也是学生在第 1 课学过"负频率是反着转"之后，第一次看到它派上用场的地方。
 */

/**
 * 感知频率：采样率 fs 下，真实频率 f 看起来是多少。
 *
 * 车轮效应就是它：f = 1.8 圈/秒、fs = 2 帧/秒时
 * 每帧之间轮子转了 0.9 圈，看起来像**倒着**转了 0.1 圈。
 */
export const perceivedFreq = (f: number, fs: number): number => {
  if (!(fs > 0)) return 0;
  const nyq = fs / 2;
  let x = f % fs;
  if (x < 0) x += fs;
  // 落在 (nyq, fs) 的那部分，卷回负半轴 —— 它看起来是倒着转的
  if (x > nyq) x -= fs;
  return x;
};

/**
 * 所有与 f 采样后无法区分的真实频率（正的一侧）。
 *
 * 采样把频谱按 fs 周期复制，所以 f 和 f + k·fs 完全等价；
 * 又因为实信号总是正负成对，−f + k·fs 也等价。返回结果已排序去重，只保留正频率。
 *
 * ── 注意「不可区分」的准确含义 ──
 * 族里相邻的两个成员（如 fs=10 时的 3 和 7）在采样点上
 * **幅度谱相同、但感知频率符号相反**：一个像正转，一个像倒转。
 * 对余弦来说这完全看不出区别（cos(−x)=cos(x)）；
 * 对正弦来说差一个 180° 相位。
 * 所以判断"是否混叠"要用 |感知频率|，不能用带符号的值。
 */
export const aliasFamilies = (f: number, fs: number, kmax = 3): number[] => {
  const af = Math.abs(f);
  const out: number[] = [];
  for (let k = -kmax; k <= kmax; k++) {
    out.push(af + k * fs);
    out.push(-af + k * fs);
  }
  const seen = new Set<number>();
  const res: number[] = [];
  for (const v of out) {
    if (v <= 1e-12) continue;
    const key = Math.round(v * 1e6);
    if (seen.has(key)) continue;
    seen.add(key);
    res.push(v);
  }
  return res.sort((a, b) => a - b);
};

/** 以 fs 在 [t0, t1] 上均匀取样的时刻 */
export const sampleTimes = (t0: number, t1: number, fs: number): Float64Array => {
  if (!(fs > 0) || !(t1 > t0)) return new Float64Array(0);
  const n = Math.max(1, Math.floor((t1 - t0) * fs) + 1);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = t0 + i / fs;
  return out;
};

/** 连续正弦在 t 时刻的值（幅度 1） */
export const sineAt = (t: number, f: number, phase = 0): number =>
  Math.sin(2 * Math.PI * f * t + phase);

/**
 * 两个频率在采样率 fs 下是否「看起来一样」。
 *
 * 判据是**感知频率的绝对值**相等：
 * fs=10 时 3 Hz 和 7 Hz 采样后幅度谱完全一样（都落在第 3 根 bin 上），
 * 只是一个像正转、一个像倒转。对余弦而言它们字面相同。
 *
 * 若要看「连旋转方向都一样」，用 signedPerceivedEqual。
 */
export const indistinguishable = (f1: number, f2: number, fs: number, tol = 1e-9): boolean =>
  Math.abs(Math.abs(perceivedFreq(f1, fs)) - Math.abs(perceivedFreq(f2, fs))) < tol;

/** 连旋转方向都一样（严格等价） */
export const signedPerceivedEqual = (f1: number, f2: number, fs: number, tol = 1e-9): boolean =>
  Math.abs(perceivedFreq(f1, fs) - perceivedFreq(f2, fs)) < tol;
