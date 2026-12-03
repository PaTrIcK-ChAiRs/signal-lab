/**
 * 第 6 课内核断言：频率响应与滤波器。
 *
 * 跑法：node --experimental-strip-types tests/filter-check.mjs
 *
 * 这一课要把「极点的位置」和「频响的形状」连起来，中间任何一步算错，
 * 学生就会得到一个和课本对不上的图。所以断言分三层：
 *   1. 新写的极零点通路必须和旧的 b/a 通路给出同一根曲线；
 *   2. 那些「结论性事实」（谐振频率、Q、滚降、阶跃过冲）要钉住方向与量级；
 *   3. 那些「课本上一句话、实现里一堆坑」的地方（−12dB/oct 到底在哪儿成立、
 *      群延迟为什么会在 Nyquist 附近炸掉）要钉住它真实的样子。
 */
import {
  biquad,
  onePole,
  freqz,
  polesZeros,
  applyFilter,
  freqzFromPZ,
  logSpaced,
  rolloffDbPerOctave,
  impulseResponse,
  stepResponse,
  resonanceOf,
  responseAt,
  knockSystem,
  measureFrequencyResponse,
  pulseSpectrum,
} from '../src/lib/core/filters.ts';

let pass = 0;
const fails = [];

const ok = (name, cond, extra) => {
  if (cond) {
    pass++;
  } else {
    fails.push(`${name}${extra === undefined ? '' : `  (${extra})`}`);
  }
};

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const FS = 48000;
const hz = (f) => (2 * Math.PI * f) / FS;

// ── 一、极零点通路必须和 b/a 通路一致 ──
// 这是全课最要紧的一条：如果两条路算出来的曲线不一样，
// 「拖极点看频响」就是一锅粥。
{
  const f = biquad('lowpass', FS, 1000, 0.707);
  const { poles, zeros } = polesZeros(f.b, f.a);
  const ref = freqz(f.b, f.a, 256);
  // gain = b0 才能对上：极点只说峰在哪，不含整体放大倍数
  const got = freqzFromPZ(poles, zeros, 256, f.b[0]);
  let maxErr = 0;
  for (let i = 0; i < 256; i++) maxErr = Math.max(maxErr, Math.abs(got.mag[i] - ref.mag[i]));
  ok('freqzFromPZ matches freqz for a lowpass (with b0)', maxErr < 1e-9, `maxErr=${maxErr.toExponential(2)}`);

  const hp = biquad('highpass', FS, 2000, 1.2);
  const pz = polesZeros(hp.b, hp.a);
  const refHp = freqz(hp.b, hp.a, 128);
  const gotHp = freqzFromPZ(pz.poles, pz.zeros, 128, hp.b[0]);
  let maxErrHp = 0;
  for (let i = 0; i < 128; i++) maxErrHp = Math.max(maxErrHp, Math.abs(gotHp.mag[i] - refHp.mag[i]));
  ok('freqzFromPZ matches freqz for a highpass (with b0)', maxErrHp < 1e-9, `maxErr=${maxErrHp.toExponential(2)}`);

  // 不传 gain 时只差一个常数倍——这正是「归一化是调用方的选择」的含义。
  // 只在 ref 还明显大于零的点上比：高频段 |H| 会真掉到 0（双精度下溢），
  // 那里 0/0 没有意义，比它只会得到 Infinity。
  const raw = freqzFromPZ(poles, zeros, 256);
  let ratioErr = 0;
  for (let i = 0; i < 256; i++) {
    if (ref.mag[i] < 1e-300) continue;
    ratioErr = Math.max(ratioErr, Math.abs(raw.mag[i] / ref.mag[i] - 1 / f.b[0]));
  }
  ok('freqzFromPZ without gain differs only by a constant', ratioErr < 1e-9, `err=${ratioErr.toExponential(2)}`);
}

// ── 二、极点越靠近单位圆，峰越高 ──
{
  const peaks = [];
  for (const r of [0.5, 0.8, 0.95, 0.99]) {
    const poles = [
      { re: r * Math.cos(0.6), im: r * Math.sin(0.6) },
      { re: r * Math.cos(0.6), im: -r * Math.sin(0.6) },
    ];
    const m = freqzFromPZ(poles, [], 512).mag;
    let mx = 0;
    for (let i = 0; i < m.length; i++) mx = Math.max(mx, m[i]);
    peaks.push(mx);
  }
  ok(
    'closer poles → taller peak',
    peaks[0] < peaks[1] && peaks[1] < peaks[2] && peaks[2] < peaks[3],
    peaks.map((v) => v.toFixed(2)).join(' < ')
  );
  ok('pole at r=0.99 gives a very tall peak', peaks[3] > 40, `peak=${peaks[3].toFixed(1)}`);
}

// ── 三、零点决定「挖坑」的位置 ──
// 注意：坑底能不能精确触到 0，取决于零点的角度是否正好落在采样网格上。
// 用 π/4 这种正好是格点的角度，才能断言「确实是 0」；
// 随便给个 1.2 只会量到 d²·(另一侧距离) 这种网格残差——那是采样问题，不是代码问题。
{
  const omega0 = Math.PI / 4;
  const zeros = [
    { re: Math.cos(omega0), im: Math.sin(omega0) },
    { re: Math.cos(omega0), im: -Math.sin(omega0) },
  ];
  const points = 1025; // 1024 段，网格步长 π/1024，π/4 正好落在第 256 点
  const { w, mag } = freqzFromPZ([], zeros, points);
  let minI = 0;
  for (let i = 1; i < mag.length; i++) if (mag[i] < mag[minI]) minI = i;
  ok('notch zeros put a zero at exactly π/4', near(w[minI], omega0, 1e-12), `w=${w[minI]}`);
  ok('notch depth is exactly 0 on the grid', mag[minI] < 1e-12, `mag=${mag[minI].toExponential(2)}`);
  ok('notch is narrow: 0.1 rad away it is back above 0.1', mag[Math.round(minI + 32)] > 0.1, `mag+32=${mag[minI + 32].toFixed(3)}`);
}

// ── 四、群延迟 ──
{
  const f = biquad('lowpass', FS, 1000, 0.707);
  const { groupDelay } = freqz(f.b, f.a, 512);
  ok('group delay at DC is positive for a causal lowpass', groupDelay[0] > 0, `gd[0]=${groupDelay[0].toFixed(3)}`);
  // 单位圆上的零点（低通在 Nyquist 的两个零点）附近相位没有定义，
  // 这些点必须标 NaN，否则画出来是一根乱刺
  const finite = Array.from(groupDelay).filter((v) => Number.isFinite(v));
  ok('group delay has NaN only where the magnitude vanishes', finite.length >= 480, `finite=${finite.length}/512`);
  const lastFinite = finite.slice(-1)[0];
  ok('remaining group delay values are sane (|gd| < 60 samples)', finite.every((v) => Math.abs(v) < 60), `max=${Math.max(...finite.map(Math.abs)).toFixed(1)}`);
}

// ── 五、阶跃响应：Q 越高过冲越大 ──
{
  const overshoot = (q) => {
    const f = biquad('lowpass', FS, 1000, q);
    const y = stepResponse(f, 4096);
    let mx = 0;
    for (let i = 0; i < y.length; i++) mx = Math.max(mx, y[i]);
    return mx - 1;
  };
  const o07 = overshoot(0.707);
  const o2 = overshoot(2);
  const o5 = overshoot(5);
  ok('higher Q → more step overshoot', o07 < o2 && o2 < o5, `${o07.toFixed(3)} < ${o2.toFixed(3)} < ${o5.toFixed(3)}`);
  ok('Butterworth Q=0.707 has almost no overshoot', Math.abs(o07) < 0.06, `overshoot=${o07.toFixed(4)}`);
  ok('Q=5 overshoots a lot', o5 > 0.6, `overshoot=${o5.toFixed(3)}`);
}

// ── 六、冲激响应真的是「δ 进去」的样子 ──
{
  const f = biquad('lowpass', FS, 1000, 0.707);
  const h = impulseResponse(f, 512);
  ok('impulse response starts at b0', near(h[0], f.b[0], 1e-12), `h[0]=${h[0]}`);
  let tail = 0;
  for (let i = 400; i < 512; i++) tail = Math.max(tail, Math.abs(h[i]));
  ok('impulse response decays to zero', tail < 1e-6, `tail=${tail}`);
}

// ── 七、滚降斜率：课本那句「二阶 −12dB/oct」到底在哪儿成立 ──
{
  const f = biquad('lowpass', FS, 1000, 0.707);

  // 截止点附近远不到 −12（实测 500Hz 处约 −2.8）
  const nearCut = rolloffDbPerOctave(f.b, f.a, FS, 500);
  ok('rolloff near the cutoff is far gentler than -12', nearCut > -5, `slope=${nearCut.toFixed(2)}`);

  // 进入阻带、但离 Nyquist 还远的那一段才接近 −12（实测 2000Hz 处 −12.10）
  const mid = rolloffDbPerOctave(f.b, f.a, FS, 2000);
  ok('rolloff settles near -12 dB/oct in the mid stopband', mid < -11 && mid > -13.5, `slope=${mid.toFixed(2)}`);

  // 越接近 Nyquist 掉得越快（实测 8000Hz 处 −19）：数字滤波器不是「永远 −12」
  const nearNyq = rolloffDbPerOctave(f.b, f.a, FS, 8000);
  ok('rolloff steepens further toward Nyquist (digital, not analog)', nearNyq < -15, `slope=${nearNyq.toFixed(2)}`);

  // 2f 越过 Nyquist 时量不了，返回 NaN 而不是 0（0 会被读成「没衰减」）
  ok('rolloff past Nyquist returns NaN', Number.isNaN(rolloffDbPerOctave(f.b, f.a, FS, 15000)));

  // 一阶只有 −6（实测 2000Hz 处 −5.24）
  const op = onePole(FS, 1000);
  const opSlope = rolloffDbPerOctave(op.b, op.a, FS, 2000);
  ok('1st-order (one-pole) rolls off near -6 dB/oct', opSlope < -4.5 && opSlope > -7, `slope=${opSlope.toFixed(2)}`);
}

// ── 八、resonanceOf 反推 Q 与 f0 ──
{
  const f = biquad('lowpass', FS, 1000, 4);
  const { poles } = polesZeros(f.b, f.a);
  const info = resonanceOf(poles);
  ok('resonanceOf radius is inside the unit circle', info.radius > 0 && info.radius < 1, `r=${info.radius.toFixed(4)}`);
  ok('resonanceOf recovers roughly the right Q', info.q > 1.5 && info.q < 12, `q=${info.q.toFixed(2)}`);
  ok('resonanceOf f0 is roughly 1000 Hz in normalized terms', near(info.f0Norm, 1000 / (FS / 2), 0.01), `f0Norm=${info.f0Norm.toFixed(4)}`);
}

// ── 九、logSpaced ──
{
  const a = logSpaced(20, 20000, 5);
  ok('logSpaced starts and ends correctly', near(a[0], 20, 1e-6) && near(a[4], 20000, 1e-3), `${a[0].toFixed(1)}..${a[4].toFixed(0)}`);
  ok('logSpaced is monotonically increasing', a[0] < a[1] && a[1] < a[2] && a[2] < a[3] && a[3] < a[4]);
  ok('logSpaced spans 3 decades in equal steps', near(Math.log10(a[1] / a[0]), 0.75, 1e-9), `step=${Math.log10(a[1] / a[0]).toFixed(4)}`);
}

// ── 十、时域与频域自洽：正弦进，稳态幅度应等于 |H| ──
{
  const f = biquad('lowpass', FS, 1000, 0.707);
  const N = 8192;
  const f0 = 500;
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) x[i] = Math.sin(hz(f0) * i);
  const y = applyFilter(x, f);
  let mx = 0;
  for (let i = N / 2; i < N; i++) mx = Math.max(mx, Math.abs(y[i]));
  const { mag, w } = freqz(f.b, f.a, 2048);
  let refMag = 0;
  let best = Infinity;
  for (let i = 0; i < w.length; i++) {
    const d = Math.abs(w[i] - hz(f0));
    if (d < best) {
      best = d;
      refMag = mag[i];
    }
  }
  ok('steady-state gain matches |H| at the same frequency', Math.abs(mx - refMag) < 0.05, `measured=${mx.toFixed(3)} |H|=${refMag.toFixed(3)}`);
}

// ── 十一、低通与高通在截止点附近交叉 ──
{
  const lp = biquad('lowpass', FS, 1000, 0.707);
  const hp = biquad('highpass', FS, 1000, 0.707);
  const a = freqz(lp.b, lp.a, 2048);
  const b = freqz(hp.b, hp.a, 2048);
  let iCross = 0;
  let best = Infinity;
  for (let i = 0; i < a.mag.length; i++) {
    const d = Math.abs(a.mag[i] - b.mag[i]);
    if (d < best) {
      best = d;
      iCross = i;
    }
  }
  ok('lowpass and highpass cross near |H|=0.7', a.mag[iCross] > 0.6 && a.mag[iCross] < 0.8, `mag=${a.mag[iCross].toFixed(3)}`);
}

// ── 十二、敲一下：脉冲激励与「测出来的频响」 ──
{
  const f = biquad('lowpass', FS, 1000, 0.707);
  const N = 4096;

  // 面积归一：理想冲量的面积也是 1，这样 h 的绝对幅度才有意义
  for (const pulseMs of [0.05, 0.1, 0.5]) {
    const k = knockSystem(f, FS, pulseMs, N);
    let area = 0;
    for (let i = 0; i < k.width; i++) area += k.input[i];
    ok(`knock area is 1 (pulseMs=${pulseMs})`, Math.abs(area - 1) < 1e-12, `area=${area.toFixed(6)}`);
    ok(
      `knock width matches round(pulseMs*fs/1000) (pulseMs=${pulseMs})`,
      k.width === Math.max(1, Math.round((pulseMs / 1000) * FS)),
      `width=${k.width}`
    );
  }

  // output 必须就是 applyFilter 的结果，不是另算的什么近似
  const k1 = knockSystem(f, FS, 0.1, N);
  const direct = applyFilter(k1.input, f);
  let maxDiff = 0;
  for (let i = 0; i < N; i++) maxDiff = Math.max(maxDiff, Math.abs(direct[i] - k1.output[i]));
  ok('knock output equals applyFilter(input)', maxDiff < 1e-15, `maxDiff=${maxDiff.toExponential(2)}`);

  // 脉冲越窄越接近理想冲量：低频处测得值应该几乎等于真值
  const freqs = logSpaced(100, 12000, 120);
  const truth = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) {
    truth[i] = responseAt(f.b, f.a, (2 * Math.PI * freqs[i]) / FS).mag;
  }
  const narrow = measureFrequencyResponse(knockSystem(f, FS, 0.02, N).output, FS, freqs);
  let errLow = 0;
  for (let i = 0; i < freqs.length; i++) {
    if (freqs[i] > 500) break;
    errLow = Math.max(errLow, Math.abs(20 * Math.log10(narrow.mag[i] / truth[i])));
  }
  ok('narrow pulse measures the truth within 0.5dB at low freq', errLow < 0.5, `maxErr=${errLow.toFixed(3)}dB`);

  // 脉冲越宽，高频测得值越低（这是这一屏的全部论点）
  const wide = measureFrequencyResponse(knockSystem(f, FS, 0.5, N).output, FS, freqs);
  let iHigh = 0;
  for (let i = 0; i < freqs.length; i++) if (freqs[i] <= 8000) iHigh = i;
  const dropNarrow = 20 * Math.log10(narrow.mag[iHigh] / truth[iHigh]);
  const dropWide = 20 * Math.log10(wide.mag[iHigh] / truth[iHigh]);
  ok('wide pulse underestimates high freq much more than narrow', dropWide < dropNarrow - 6, `narrow=${dropNarrow.toFixed(2)}dB wide=${dropWide.toFixed(2)}dB`);

  // 关键恒等式：测得值(dB) − 真值(dB) == 脉冲自己的谱(dB)
  {
    let maxErr = 0;
    const ps = pulseSpectrum(freqs, 0.5, FS);
    for (let i = 0; i < freqs.length; i++) {
      if (truth[i] < 1e-9 || wide.mag[i] < 1e-12) continue;
      const diff = 20 * Math.log10(wide.mag[i] / truth[i]);
      const expect = 20 * Math.log10(Math.max(ps[i], 1e-12));
      maxErr = Math.max(maxErr, Math.abs(diff - expect));
    }
    ok('measured error equals the pulse spectrum in dB', maxErr < 0.5, `maxErr=${maxErr.toFixed(3)}dB`);
  }

  // DC 处的脉冲谱必须正好是 1（面积归一的直接后果）
  const ps0 = pulseSpectrum(new Float64Array([0]), 0.1, FS);
  ok('pulse spectrum at DC is exactly 1', Math.abs(ps0[0] - 1) < 1e-12, `ps(0)=${ps0[0]}`);

  // −3dB 带宽的工程近似 0.443/τ：脉冲谱在 0.443/τ 处应约等于 0.707
  {
    const tauMs = 0.2;
    const f3 = 442.9 / tauMs;
    const ps = pulseSpectrum(new Float64Array([f3]), tauMs, FS);
    ok('pulse spectrum is ~0.707 at 0.443/tau', Math.abs(ps[0] - 0.7071) < 0.02, `|H|=${ps[0].toFixed(4)}`);
  }
}

// ── 输出 ──
if (fails.length === 0) {
  console.log(`通过 ${pass} · 失败 0 · 全部通过 ✓`);
} else {
  console.log(`通过 ${pass} · 失败 ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exitCode = 1;
}
