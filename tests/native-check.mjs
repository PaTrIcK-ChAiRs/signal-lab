/**
 * 不依赖打包器的验证脚本。
 *
 * 为什么存在：vitest 要经过 Vite → esbuild，而后者的服务进程需要命名管道。
 * 在某些受限环境里管道被禁（spawn EPERM），测试就跑不起来。
 * 这个脚本用 Node 24 的原生 TypeScript 支持直接 import .ts 源码，
 * 把最关键的数学断言再跑一遍——数学错了，界面做得再漂亮也没意义。
 *
 * 用法：node --experimental-strip-types tests/native-check.mjs
 * 正常环境下仍然用 `pnpm test`（vitest）。
 */

import { fft, dftNaive, fftOf, isPowerOfTwo, magnitude, fftStages, nextPow2 } from '../src/lib/core/fft.ts';
import { conv, convFFT, echo, movingAverage } from '../src/lib/core/conv.ts';
import { biquad, freqz, polesZeros, applyFilter } from '../src/lib/core/filters.ts';
import { makeWindow, WINDOW_CATALOG } from '../src/lib/core/window.ts';
import {
  GIBBS_PEAK,
  peakOf,
  squarePartialSum,
  aliasedFrequency,
  normalize,
} from '../src/lib/core/signals.ts';
import { unwrapPhase, toDb, wrapPhase } from '../src/lib/core/complex.ts';

let pass = 0;
let fail = 0;
const failures = [];

const ok = (name, cond, detail = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    failures.push(`${name}${detail ? ' → ' + detail : ''}`);
  }
};

const close = (name, a, b, tol = 1e-9) => {
  const d = Math.abs(a - b);
  ok(name, d <= tol, `期望 ${b}，实际 ${a}，误差 ${d}`);
};

const makeRng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 2147483648 - 1;
};

const randomPair = (n, seed = 42) => {
  const rng = makeRng(seed);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = rng();
    im[i] = rng();
  }
  return { re, im };
};

const maxAbsDiff = (a, b) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};

// ---------- FFT ----------
console.log('FFT 正确性');
for (const n of [2, 4, 8, 16, 64, 256, 1024]) {
  const { re, im } = randomPair(n);
  const { re: fr, im: fi } = fftOf(re, im);
  const naive = dftNaive(re, im);
  ok(`N=${n} 实部`, maxAbsDiff(fr, naive.re) < 1e-9, `误差 ${maxAbsDiff(fr, naive.re)}`);
  ok(`N=${n} 虚部`, maxAbsDiff(fi, naive.im) < 1e-9, `误差 ${maxAbsDiff(fi, naive.im)}`);
}

console.log('Bluestein（非 2 的幂）');
for (const n of [3, 5, 7, 12, 100, 1000]) {
  const { re, im } = randomPair(n, n);
  const { re: fr, im: fi } = fftOf(re, im);
  const naive = dftNaive(re, im);
  ok(`N=${n}`, maxAbsDiff(fr, naive.re) < 1e-8, `误差 ${maxAbsDiff(fr, naive.re)}`);
}

console.log('往返与守恒');
{
  const n = 512;
  const { re, im } = randomPair(n, 7);
  const oRe = Float64Array.from(re);
  const oIm = Float64Array.from(im);
  fft(re, im);
  fft(re, im, true);
  ok('正逆变换往返', maxAbsDiff(re, oRe) < 1e-12 && maxAbsDiff(im, oIm) < 1e-12);
}
{
  const n = 256;
  const { re, im } = randomPair(n, 11);
  let t = 0;
  for (let i = 0; i < n; i++) t += re[i] ** 2 + im[i] ** 2;
  fft(re, im);
  let f = 0;
  for (let i = 0; i < n; i++) f += re[i] ** 2 + im[i] ** 2;
  close('Parseval', f / n, t, 1e-8);
}
{
  const n = 64;
  const k0 = 5;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * k0 * i) / n);
  fft(re, im);
  const mag = magnitude(re, im);
  close('单频峰值', mag[k0], n / 2, 1e-6);
  let leak = 0;
  for (let k = 0; k < n; k++) if (k !== k0 && k !== n - k0) leak = Math.max(leak, mag[k]);
  ok('单频无泄漏', leak < 1e-9, `最大旁瓣 ${leak}`);
}
{
  const n = 32;
  const re = new Float64Array(n);
  re[0] = 1;
  const im = new Float64Array(n);
  fft(re, im);
  let okAll = true;
  for (let k = 0; k < n; k++) {
    if (Math.abs(re[k] - 1) > 1e-12 || Math.abs(im[k]) > 1e-12) okAll = false;
  }
  ok('delta 频谱为常数 1', okAll);
}
ok('isPowerOfTwo', isPowerOfTwo(1024) && !isPowerOfTwo(1000) && !isPowerOfTwo(0));
ok('nextPow2', nextPow2(1000) === 1024 && nextPow2(1) === 1 && nextPow2(3) === 4);
{
  const { re, im } = randomPair(16, 3);
  const stages = fftStages(re, im);
  const full = fftOf(re, im);
  const last = stages[stages.length - 1];
  ok('蝶形层末层等于完整 FFT', maxAbsDiff(last.re, full.re) < 1e-12);
}

// ---------- Gibbs ----------
console.log('Gibbs 现象');
{
  const peaks = [5, 51, 501].map((h) => peakOf(squarePartialSum(4096, h)));
  ok('N=5 有过冲', peaks[0] > 1.0 && peaks[0] < 1.2, `peak=${peaks[0]}`);
  ok(
    'N=501 过冲稳定在 Gibbs 峰值',
    Math.abs(peaks[2] - GIBBS_PEAK) < 0.01,
    `peak=${peaks[2]}, 理论=${GIBBS_PEAK}`
  );
  ok('过冲不随 N 消失', peaks[2] > peaks[0] - 0.02, `${peaks[0]} → ${peaks[2]}`);
}

// ---------- 混叠 ----------
console.log('混叠折叠');
{
  const fs = 100;
  close('10Hz 不混叠', aliasedFrequency(10, fs), 10, 1e-9);
  close('60Hz 折到 40', aliasedFrequency(60, fs), 40, 1e-9);
  close('90Hz 折到 10', aliasedFrequency(90, fs), 10, 1e-9);
  close('150Hz 折到 50', aliasedFrequency(150, fs), 50, 1e-9);
}

// ---------- 卷积 ----------
console.log('卷积');
{
  const x = Float64Array.from([1, 2, 3]);
  const h = Float64Array.from([1, 1]);
  const y = conv(x, h);
  ok('直接卷积结果', y.length === 4 && y[0] === 1 && y[1] === 3 && y[2] === 5 && y[3] === 3);
  const yf = convFFT(x, h);
  ok('FFT 卷积与直接卷积一致', maxAbsDiff(y, yf) < 1e-12, `误差 ${maxAbsDiff(y, yf)}`);
}
{
  // delta 卷积是恒等
  const x = randomPair(64, 5).re;
  const d = new Float64Array(8);
  d[0] = 1;
  const y = conv(x, d);
  ok('delta 卷积为恒等', maxAbsDiff(y.subarray(0, 64), x) < 1e-15);
}
{
  const spike = new Float64Array(16);
  spike[0] = 1;
  const y = echo(spike, [{ delay: 3, gain: 0.5 }]);
  ok('回声延迟正确', Math.abs(y[3] - 0.5) < 1e-12 && y[0] === 1);
}
{
  const x = new Float64Array(10);
  x.fill(1);
  const y = movingAverage(x, 3);
  ok('滑动平均收敛到 1', Math.abs(y[9] - 1) < 1e-12);
}

// ---------- 滤波器 ----------
console.log('滤波器');
{
  const fs = 48000;
  const { b, a } = biquad('lowpass', fs, 1000, 0.707);
  const { w, mag } = freqz(b, a, 512);
  // 直流增益应为 1（低通）
  close('低通直流增益 1', mag[0], 1, 1e-6);
  // 在截止频率处应为 -3dB 附近
  const fcNorm = (1000 / (fs / 2)) * Math.PI;
  let idx = 0;
  let best = Infinity;
  for (let i = 0; i < w.length; i++) {
    const d = Math.abs(w[i] - fcNorm);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  const dbAtFc = toDb(mag[idx]);
  ok('低通截止点约 -3dB', Math.abs(dbAtFc + 3) < 0.6, `实测 ${dbAtFc.toFixed(3)} dB`);
  // 高频应显著衰减
  ok('低通高频衰减', toDb(mag[mag.length - 1]) < -30, `${toDb(mag[mag.length - 1]).toFixed(1)} dB`);
}
{
  const fs = 48000;
  const { b, a } = biquad('highpass', fs, 1000, 0.707);
  const { mag } = freqz(b, a, 512);
  ok('高通直流增益趋于 0', mag[0] < 1e-6, `实测 ${mag[0]}`);
  close('高通高频增益 1', mag[mag.length - 1], 1, 1e-3);
}
{
  const fs = 48000;
  const { b, a } = biquad('lowpass', fs, 1000, 0.707);
  const { poles, zeros } = polesZeros(b, a);
  ok('biquad 有两个极点', poles.length === 2);
  ok('biquad 有两个零点', zeros.length === 2);
  const stable = poles.every((p) => Math.hypot(p.re, p.im) < 1);
  ok('低通极点都在单位圆内', stable, `|p|=${poles.map((p) => Math.hypot(p.re, p.im).toFixed(4))}`);
}
{
  // 时域滤波：直流输入经低通后仍为直流
  const n = 200;
  const x = new Float64Array(n).fill(1);
  const { b, a } = biquad('lowpass', 48000, 1000, 0.707);
  const y = applyFilter(x, { b, a });
  ok('低通对直流稳态增益 1', Math.abs(y[n - 1] - 1) < 1e-6, `实测 ${y[n - 1]}`);
}

// ---------- 窗函数 ----------
console.log('窗函数');
{
  for (const info of WINDOW_CATALOG) {
    const w = makeWindow(info.id, 64);
    let maxSide = 0;
    let atEdge = 0;
    for (let i = 0; i < 64; i++) {
      maxSide = Math.max(maxSide, Math.abs(w[i]));
      atEdge = Math.max(atEdge, Math.abs(w[i]));
    }
    ok(`${info.name} 峰值不超过 1`, maxSide <= 1.0000001, `峰值 ${maxSide}`);
  }
  const rect = makeWindow('rect', 16);
  ok('矩形窗全 1', rect.every((v) => v === 1));
  const hann = makeWindow('hann', 64);
  ok('Hann 窗两端为 0', Math.abs(hann[0]) < 1e-12 && Math.abs(hann[63]) < 1e-12);
  const hamming = makeWindow('hamming', 64);
  ok('Hamming 窗两端 0.08', Math.abs(hamming[0] - 0.08) < 1e-9);
}

// ---------- 相位 ----------
console.log('相位工具');
{
  const wrapped = [0, 3.0, 3.2, -3.0, -2.8];
  const unwrapped = unwrapPhase(wrapped);
  ok('相位展开单调连续', unwrapped[2] > 3.0 && unwrapped[3] > unwrapped[2], `[${Array.from(unwrapped).map((v) => v.toFixed(2))}]`);
  close('wrapPhase 卷回', wrapPhase(7 * Math.PI), Math.PI, 1e-12);
  close('toDb 0dB', toDb(1), 0, 1e-12);
  close('toDb -6dB', toDb(0.5), -6.0206, 1e-3);
}

// ---------- 归一化 ----------
{
  const x = Float64Array.from([-3, 0, 6]);
  const y = normalize(x);
  ok('归一化峰值到 1', Math.abs(y[2] - 1) < 1e-12 && Math.abs(y[0] + 0.5) < 1e-12);
}

// ---------- 汇总 ----------
console.log('');
console.log('─'.repeat(56));
console.log(`通过 ${pass} · 失败 ${fail}`);
if (fail > 0) {
  console.log('失败项：');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('全部通过 ✓');
}
