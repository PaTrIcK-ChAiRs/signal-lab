import {
  polesOf,
  secondOrderOf,
  dampedFreq,
  stepResponseCT,
  impulseCT,
  overshootPct,
  peakTime,
  settlingTime,
  stabilityOf,
  mapSToZ,
  mapZToS,
  responseCT,
  timeAxisCT
} from '../src/lib/core/laplace.ts';

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`  FAIL  ${name} ${extra}`);
  }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- 1. ζ/ωₙ ↔ 极点 往返 ----------
{
  const cases = [
    [0.1, 10],
    [0.5, 6.28],
    [0.707, 100],
    [1, 5],
    [2, 3]
  ];
  for (const [z, w] of cases) {
    const p = polesOf(z, w);
    const back = secondOrderOf(p);
    if (z >= 1) {
      // 实轴极点是唯一的信息损失点：它只说明「有一支按 e^{-at} 衰减」，
      // 反算时统一取临界阻尼代表（ζ=1、ωₙ=|p|）。这是刻意的，见 laplace.ts 注释。
      ok(`real pole becomes critical (from zeta ${z})`, back.zeta === 1, `got ${back.zeta}`);
      ok(`real pole keeps |p| as wn (from wn ${w})`, near(back.wn, Math.hypot(p.re, p.im), 1e-12), `got ${back.wn}`);
      continue;
    }
    ok(`roundtrip zeta ${z}`, near(back.zeta, z, 1e-9), `got ${back.zeta}`);
    ok(`roundtrip wn ${w}`, near(back.wn, w, 1e-9), `got ${back.wn}`);
  }
  // 模长就是 ωₙ
  const p = polesOf(0.4, 12);
  ok('pole radius = wn', near(Math.hypot(p.re, p.im), 12, 1e-12));
  // 实部 = −ζωₙ
  ok('pole real = -zeta*wn', near(p.re, -0.4 * 12, 1e-12));
  // 虚部 = ωd
  ok('pole imag = wd', near(p.im, dampedFreq(0.4, 12), 1e-12));
  // 过阻尼：实根、在左半平面
  const q = polesOf(2, 3);
  ok('overdamped pole is real', near(q.im, 0, 1e-15));
  ok('overdamped pole stable', q.re < 0);
  // 临界：应为 −ωₙ
  const c = polesOf(1, 7);
  ok('critical pole = -wn', near(c.re, -7, 1e-9), `got ${c.re}`);
}

// ---------- 2. 阻尼振荡频率 ----------
{
  ok('wd < wn when damped', dampedFreq(0.5, 10) < 10);
  ok('wd = wn when zeta=0', near(dampedFreq(0, 10), 10, 1e-12));
  ok('wd = 0 when critical', dampedFreq(1, 10) === 0);
  ok('wd = 0 when overdamped', dampedFreq(3, 10) === 0);
  ok('wd formula', near(dampedFreq(0.6, 10), 10 * Math.sqrt(1 - 0.36), 1e-12));
}

// ---------- 3. 阶跃响应：起点、稳态、单调性 ----------
{
  // 时间窗必须够长：zeta=0.2/wn=20 的调节时间约 0.98s，给到 4s 才看得见稳态
  const t = timeAxisCT(8000, 0.0005); // 0..4s
  // 起点必须是 0（三支都要）
  for (const z of [0.2, 1, 3]) {
    const y = stepResponseCT(z, 20, t);
    ok(`step starts at 0 (zeta ${z})`, near(y[0], 0, 1e-12), `got ${y[0]}`);
  }
  // 稳态必须到 1（三支都要）
  for (const z of [0.2, 1, 3]) {
    const y = stepResponseCT(z, 20, t);
    // ζ=3 这种强过阻尼有两个时间常数，4s 时尾部还剩 1e-5 量级，阈值放到 1e-5
    ok(`step settles to 1 (zeta ${z})`, near(y[y.length - 1], 1, 1e-5), `got ${y[y.length - 1]}`);
  }
  // 欠阻尼：峰值必须是 1 + 超调量
  const z = 0.3;
  const y = stepResponseCT(z, 20, t);
  let mx = -Infinity;
  for (let i = 0; i < y.length; i++) if (y[i] > mx) mx = y[i];
  const predicted = 1 + overshootPct(z) / 100;
  ok('damped peak matches overshoot', near(mx, predicted, 2e-3), `got ${mx} vs ${predicted}`);
  // 峰值时间
  const tp = peakTime(z, 20);
  ok('peak time positive', tp > 0);
  const iPeak = Math.round(tp / 0.0005);
  ok('peak time hits the max', near(y[iPeak], mx, 3e-3), `y[iPeak]=${y[iPeak]} max=${mx}`);
}

// ---------- 4. 超调量：ζ↑ 则↓，ζ≥1 为 0 ----------
{
  const zs = [0.1, 0.2, 0.3, 0.5, 0.7, 0.9];
  let prev = Infinity;
  for (const z of zs) {
    const o = overshootPct(z);
    ok(`overshoot decreases at zeta ${z}`, o < prev, `${o} !< ${prev}`);
    prev = o;
  }
  ok('overshoot zero at critical', overshootPct(1) === 0);
  ok('overshoot zero overdamped', overshootPct(2.5) === 0);
  // 经典值：ζ=0.707 约 4.3%
  ok('overshoot ~4.3% at 0.707', near(overshootPct(0.707), 4.32, 0.1), `got ${overshootPct(0.707)}`);
  // ζ=0 是 100%
  ok('overshoot 100% at zeta 0', near(overshootPct(0), 100, 1e-9));
}

// ---------- 5. 冲激响应 ----------
{
  const t = timeAxisCT(8000, 0.0005);
  for (const z of [0.2, 1, 3]) {
    const h = impulseCT(z, 20, t);
    ok(`impulse starts at 0 (zeta ${z})`, near(h[0], 0, 1e-12), `got ${h[0]}`);
    ok(`impulse decays (zeta ${z})`, Math.abs(h[h.length - 1]) < 1e-5, `got ${h[h.length - 1]}`);
  }
  // 欠阻尼时冲激响应会过零（这就是「响一下」）
  const h = impulseCT(0.15, 30, t);
  let signChanges = 0;
  for (let i = 1; i < h.length; i++) {
    if (Math.abs(h[i]) < 1e-12 || Math.abs(h[i - 1]) < 1e-12) continue;
    if (Math.sign(h[i]) !== Math.sign(h[i - 1])) signChanges++;
  }
  ok('damped impulse oscillates', signChanges >= 3, `changes=${signChanges}`);
  // 过阻尼不过零。h[0] 精确为 0，sign(0) = 0 会被误判成一次变号，所以先跳过零值点
  const h2 = impulseCT(2.5, 30, t);
  let sc2 = 0;
  for (let i = 1; i < h2.length; i++) {
    if (Math.abs(h2[i]) < 1e-12 || Math.abs(h2[i - 1]) < 1e-12) continue;
    if (Math.sign(h2[i]) !== Math.sign(h2[i - 1])) sc2++;
  }
  ok('overdamped impulse never crosses', sc2 === 0, `changes=${sc2}`);
}

// ---------- 6. 调节时间 ----------
{
  const t = timeAxisCT(40000, 0.0002);
  for (const z of [0.3, 0.7]) {
    const ts = settlingTime(z, 30);
    const y = stepResponseCT(z, 30, t);
    // 从 ts 之后再检查一遍
    let bad = 0;
    for (let i = 0; i < y.length; i++) {
      if (t[i] >= ts * 1.02 && Math.abs(y[i] - 1) > 0.02) bad++;
    }
    ok(`settling time holds (zeta ${z})`, bad === 0, `violations=${bad} ts=${ts}`);
  }
  // 过阻尼时实测也成立
  const ts = settlingTime(2, 10);
  const y = stepResponseCT(2, 10, timeAxisCT(20000, 0.0005));
  let bad = 0;
  for (let i = 0; i < y.length; i++) {
    if (i * 0.0005 >= ts * 1.05 && Math.abs(y[i] - 1) > 0.02) bad++;
  }
  ok('settling time holds (overdamped)', bad === 0, `violations=${bad} ts=${ts}`);
}

// ---------- 7. 稳定性 ----------
{
  ok('left half stable', stabilityOf({ re: -1, im: 5 }) === 'stable');
  ok('origin marginal', stabilityOf({ re: 0, im: 0 }) === 'marginal');
  ok('imag axis marginal', stabilityOf({ re: 0, im: 3 }) === 'marginal');
  ok('tiny negative is marginal', stabilityOf({ re: -1e-12, im: 2 }) === 'marginal');
  ok('right half unstable', stabilityOf({ re: 0.5, im: 0 }) === 'unstable');
  ok('negative zeta is stable', stabilityOf(polesOf(0.5, 10)) === 'stable');
}

// ---------- 8. z = e^{sT} 映射 ----------
{
  const T = 0.01;
  // 左半平面 → 圆内
  ok('LHP maps inside circle', Math.hypot(...Object.values(mapSToZ({ re: -50, im: 100 }, T))) < 1);
  // 虚轴 → 圆上
  const onAxis = mapSToZ({ re: 0, im: 0 }, T);
  ok('imag axis maps to unit circle', near(Math.hypot(onAxis.re, onAxis.im), 1, 1e-12));
  // 右半平面 → 圆外
  ok('RHP maps outside circle', Math.hypot(...Object.values(mapSToZ({ re: 20, im: 40 }, T))) > 1);
  // 往返
  for (const s of [
    { re: -30, im: 60 },
    { re: 5, im: -20 },
    { re: 0, im: 0 }
  ]) {
    const back = mapZToS(mapSToZ(s, T), T);
    ok(`map roundtrip re ${s.re}`, near(back.re, s.re, 1e-9), `got ${back.re}`);
    ok(`map roundtrip im ${s.im}`, near(back.im, s.im, 1e-9), `got ${back.im}`);
  }
  // 同一个 z 对应无穷多个 s（差 2π/T 的整数倍）
  const s0 = { re: -30, im: 60 };
  const s1 = { re: -30, im: 60 + (2 * Math.PI) / T };
  const z0 = mapSToZ(s0, T);
  const z1 = mapSToZ(s1, T);
  ok('periodic in imag', near(z0.re, z1.re, 1e-9) && near(z0.im, z1.im, 1e-9));
  // 虚轴上的极点永远落在单位圆上（不管 ω 多大）
  for (const w of [0, 50, 314, 628, 2000]) {
    const z = mapSToZ({ re: 0, im: w }, T);
    ok(`imag pole on circle at w=${w}`, near(Math.hypot(z.re, z.im), 1, 1e-12));
  }
}

// ---------- 9. 频率响应 ----------
{
  // DC 增益 = 1
  ok('DC gain 1', near(responseCT(0.7, 100, 0).mag, 1, 1e-12));
  // 高频衰减到 0
  ok('HF gain ~0', responseCT(0.7, 100, 1e6).mag < 1e-6);
  // 共振峰在高 ζ 时消失
  const peakLow = (() => {
    let m = 0;
    for (let w = 1; w < 200; w += 0.5) m = Math.max(m, responseCT(0.05, 100, w).mag);
    return m;
  })();
  const peakHigh = (() => {
    let m = 0;
    for (let w = 1; w < 200; w += 0.5) m = Math.max(m, responseCT(1.5, 100, w).mag);
    return m;
  })();
  ok('low zeta has resonance peak', peakLow > 5, `peak=${peakLow}`);
  ok('high zeta has no peak', peakHigh <= 1.0001, `peak=${peakHigh}`);
  // ζ=0.707 时 |H(jωn)| = 1/(2ζ) = 0.7071
  // 用精确的 1/√2：传 0.707 会带来 1e-4 的偏差，那不是实现错
  const zr = 1 / Math.sqrt(2);
  ok('at wn with exact zeta .707', near(responseCT(zr, 100, 100).mag, 1 / (2 * zr), 1e-9), `got ${responseCT(zr, 100, 100).mag}`);
}

// ---------- 10. 与离散世界的呼应 ----------
{
  // 连续系统的极点 s，映射到 z 之后，其半径 = e^{σT}、角度 = ωT
  const s = { re: -20, im: 150 };
  const T = 0.002;
  const z = mapSToZ(s, T);
  ok('z radius = e^{sigma T}', near(Math.hypot(z.re, z.im), Math.exp(-20 * T), 1e-9));
  ok('z angle = omega T', near(Math.atan2(z.im, z.re), 150 * T, 1e-9));
  // 稳定 s → 圆内 z（这是第 7 课的稳定判据）
  ok('stable s -> inside unit circle', Math.hypot(z.re, z.im) < 1);
  // ζ 小 → 角度大 → 圆上「转得多」→ 振荡快
  const a = mapSToZ(polesOf(0.1, 100), T);
  const b = mapSToZ(polesOf(0.9, 100), T);
  ok('smaller zeta lands at larger angle', Math.atan2(a.im, a.re) > Math.atan2(b.im, b.re));
}

console.log(`\n通过 ${pass} · 失败 ${fail}` + (fail === 0 ? ' · 全部通过 ✓' : ''));
process.exit(fail === 0 ? 0 : 1);
