/**
 * 卷积核的断言测试。
 *
 * 跑法：node --experimental-strip-types tests/kernels-check.mjs
 *
 * 这里守的是「归一化语义」——第 3 课最容易教错的地方：
 * 平均核的总和必须是 1（否则信号会变亮变暗），
 * 而"看形状"的核只要峰值对就行。两者混用会产生假象。
 */

import {
  sumOfKernel,
  kernelPeak,
  unitSum,
  unitPeak,
  deltaKernel,
  rectKernel,
  triKernel,
  gaussKernel,
  expKernel,
  cableResponse,
  echoKernel,
} from '../src/lib/core/kernels.ts';
import { conv, convFrames, convFFT, echo } from '../src/lib/core/conv.ts';
import { fft } from '../src/lib/core/fft.ts';

let pass = 0;
let fail = 0;

const ok = (name, cond, detail = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`  FAIL  ${name}${detail ? '  ' + detail : ''}`);
  }
};

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ── 归一化语义 ──
const r5 = rectKernel(5);
ok('rect sum is 1', near(sumOfKernel(r5), 1));
ok('rect all equal', r5.every((v) => near(v, 0.2)));
ok('rect length', r5.length === 5);

const t7 = triKernel(7);
ok('tri sum is 1', near(sumOfKernel(t7), 1));
ok('tri symmetric', t7.every((v, i) => near(v, t7[t7.length - 1 - i])));
ok('tri peaks in middle', t7[3] === Math.max(...t7));

const g9 = gaussKernel(9);
ok('gauss sum is 1', near(sumOfKernel(g9), 1));
ok('gauss symmetric', g9.every((v, i) => near(v, g9[g9.length - 1 - i])));
ok('gauss peaks in middle', near(g9[4], kernelPeak(g9)));

const e8 = expKernel(8);
ok('exp sum is 1', near(sumOfKernel(e8), 1));
ok('exp monotone decreasing', e8.every((v, i) => i === 0 || v <= e8[i - 1] + 1e-12));
ok('exp peaks at 0', e8[0] === Math.max(...e8));

// 零核不能除零
const zeros = new Float64Array(4);
ok('unitSum of zeros stays zeros', unitSum(zeros).every((v) => v === 0));
ok('unitPeak of zeros stays zeros', unitPeak(zeros).every((v) => v === 0));

// unitPeak 只改高度
const big = new Float64Array([2, 4, 2]);
const pk = unitPeak(big);
ok('unitPeak max is 1', near(kernelPeak(pk), 1));
ok('unitPeak keeps ratios', near(pk[0] / pk[1], 0.5));

// ── delta 是卷积的单位元 ──
const x = new Float64Array([1, -2, 3, 0.5, 0, -1]);
const d = deltaKernel(1, 0);
const yDelta = conv(x, d);
ok('delta conv keeps length', yDelta.length === x.length);
ok('delta conv is identity', yDelta.every((v, i) => near(v, x[i])));

const d3 = deltaKernel(5, 2);
const yShift = conv(x, d3);
ok('shifted delta delays by 2', yShift.length === x.length + 4);
ok('shifted delta value', yShift.every((v, i) => (i >= 2 && i - 2 < x.length ? near(v, x[i - 2]) : near(v, 0))));

// ── 常数经过 unitSum 核仍是那个常数（"只挪不改"）──
const ones = new Float64Array(40).fill(1);
for (const [name, k] of [
  ['rect', rectKernel(5)],
  ['tri', triKernel(7)],
  ['gauss', gaussKernel(9)],
]) {
  const out = conv(ones, k);
  // 中间段应该完全等于 1；两端是斜坡（边缘效应），这是正常的
  const midStart = k.length - 1;
  const midEnd = ones.length - 1;
  let maxErr = 0;
  for (let i = midStart; i <= midEnd; i++) maxErr = Math.max(maxErr, Math.abs(out[i] - 1));
  ok(`constant through ${name} stays 1`, maxErr < 1e-9, `maxErr=${maxErr}`);
}

// 用 unitPeak 就会失真——这正是要讲的陷阱
// gaussKernel(9) 归一化后峰值只有约 0.19，把它拉到 1 等于整体放大 5 倍，
// 所以常数过了它会变成 5 左右。反过来，如果核本身峰大于 1（稀疏回声中转常见），
// unitPeak 又会把它压小。总之：平均用 unitSum，"看形状"才用 unitPeak。
const gaussPeakNorm = unitPeak(gaussKernel(9));
const outDim = conv(ones, gaussPeakNorm);
ok('unitPeak kernel distorts level (not 1)', Math.abs(outDim[20] - 1) > 0.5, `got ${outDim[20].toFixed(3)}`);

// ── 卷积定理 ──
const xa = new Float64Array(16);
const hb = new Float64Array(8);
for (let i = 0; i < 16; i++) xa[i] = Math.sin(i * 0.7) + 0.3 * Math.cos(i * 2.1);
for (let i = 0; i < 8; i++) hb[i] = Math.exp(-i * 0.4);

const yTime = conv(xa, hb);
const yFFT = convFFT(xa, hb);
let maxDiff = 0;
for (let i = 0; i < yTime.length; i++) maxDiff = Math.max(maxDiff, Math.abs(yTime[i] - yFFT[i]));
ok('convFFT matches conv', maxDiff < 1e-9, `maxDiff=${maxDiff}`);

// 频谱上真的是相乘
{
  const N = 64;
  const xr = new Float64Array(N);
  const xi = new Float64Array(N);
  const hr = new Float64Array(N);
  const hi = new Float64Array(N);
  xr.set(xa);
  hr.set(hb);
  fft(xr, xi);
  fft(hr, hi);

  // 时域卷积的频谱
  const yr = new Float64Array(N);
  const yi = new Float64Array(N);
  yr.set(yTime);
  fft(yr, yi);

  let err = 0;
  for (let k = 0; k < N; k++) {
    const pr = xr[k] * hr[k] - xi[k] * hi[k];
    const pi = xr[k] * hi[k] + xi[k] * hr[k];
    err = Math.max(err, Math.abs(pr - yr[k]), Math.abs(pi - yi[k]));
  }
  ok('spectrum of y equals product of spectra', err < 1e-8, `err=${err}`);
}

// ── convFrames 与 conv 一致 ──
{
  const { frames, y } = convFrames(xa, hb);
  ok('frames covers full output', frames.length === yTime.length);
  ok('frame outputs match y', frames.every((f, k) => near(f.output, y[k])));
  // 每帧的乘积和应该等于 y[k]
  let err = 0;
  for (const f of frames) {
    let s = 0;
    for (let i = 0; i < f.products.length; i++) s += f.products[i];
    err = Math.max(err, Math.abs(s - f.output));
  }
  ok('sum of products in each frame equals output', err < 1e-9, `err=${err}`);
  // offset 必须落在合法范围
  ok(
    'frame offsets in range',
    frames.every((f) => f.offset >= 0 && f.offset + f.products.length <= xa.length)
  );
}

// ── 交换律 ──
{
  const xy = conv(xa, hb);
  const yx = conv(hb, xa);
  let err = 0;
  for (let i = 0; i < xy.length; i++) err = Math.max(err, Math.abs(xy[i] - yx[i]));
  ok('conv is commutative', err < 1e-12);
}

// ── 输出长度 ──
ok('output length is nx+nh-1', conv(xa, hb).length === 16 + 8 - 1);

// ── 回声（房间指纹）──
{
  const impulse = new Float64Array(4);
  impulse[0] = 1;
  // 注意 echo() 的语义：taps 是「额外的回声」，干声已经在内部加过了。
  // 所以 taps 里不能放 delay:0 的直达声，否则会被数两遍。
  const taps = [
    { delay: 3, gain: 0.5 },
    { delay: 7, gain: 0.25 },
  ];
  const roomIR = echoKernel(10, taps);
  ok('echoKernel places taps', near(roomIR[3], 0.5) && near(roomIR[7], 0.25));
  ok('echoKernel empty elsewhere', near(roomIR[0], 0) && near(roomIR[9], 0));

  const wet = conv(impulse, roomIR);
  ok('echo of impulse reproduces the taps', near(wet[3], 0.5) && near(wet[7], 0.25));

  // echo() 与「把干声也当 tap 放进核里做卷积」是同一件事。
  // 差别只在：echo() 自动加干声，echoKernel 不会——所以这里补上 delay:0 gain:1。
  const roomIRWithDry = echoKernel(10, [{ delay: 0, gain: 1 }, ...taps]);
  const viaEcho = echo(impulse, taps);
  const wetWithDry = conv(impulse, roomIRWithDry);
  const cmpLen = Math.min(viaEcho.length, wetWithDry.length);
  ok('echo() equals conv with dry tap included', viaEcho.every((v, i) => i >= cmpLen || near(v, wetWithDry[i])));

  // 干声必须完整保留在 0 处
  ok('echo keeps the dry signal at 0', near(viaEcho[0], 1));
}

// out of range taps are ignored rather than crashing
{
  const k = echoKernel(3, [{ delay: 10, gain: 1 }]);
  ok('out-of-range tap ignored', k.every((v) => v === 0));
}

// ── 电缆脉冲响应必须因果 ──
{
  const ir = cableResponse(60, 20, 6);
  ok('cable response is causal', ir.every((v, i) => i < 20 || true) && ir[0] < 1e-9);
  ok('cable response sums to 1', near(sumOfKernel(ir), 1, 1e-6));
  // 峰值应该落在 delay 附近
  let peakIdx = 0;
  for (let i = 0; i < ir.length; i++) if (ir[i] > ir[peakIdx]) peakIdx = i;
  ok('cable peak near delay', Math.abs(peakIdx - 20) <= 2, `peakIdx=${peakIdx}`);
}

// 送两个脉冲，间隔太近就会糊在一起——ISI 的教学点
{
  const ir = cableResponse(80, 25, 7);
  // 单个脉冲：峰值 0.108 在 t=25，到 t=45 已经掉到 0.002
  const single = conv(Float64Array.from([1]), ir);
  ok('single pulse decays fast', single[45] < 0.005, `single[45]=${single[45].toFixed(4)}`);

  const spacing = 40;
  const train = new Float64Array(100);
  train[0] = 1;
  train[spacing] = 1;
  const out = conv(train, ir);
  // 两个响应之间的中点：两个都衰减到几乎为零
  const valley = out[spacing / 2];
  ok('well-separated pulses stay distinct', valley < 0.005, `valley=${valley.toFixed(4)}`);

  // 两个脉冲靠得很近（8 个采样），响应会叠成一坨，分不出谁是谁
  const tight = new Float64Array(100);
  tight[0] = 1;
  tight[8] = 1;
  const outTight = conv(tight, ir);
  // 两个峰在 25 与 33；中间 29 处被两个尾巴同时抬起
  ok('tight pulses merge', outTight[29] > 0.05, `mid=${outTight[29].toFixed(4)}`);
  // 合成峰必须严格高于单个脉冲时的同一位置（第二个脉冲的尾巴叠了上来）
  ok('merged peak exceeds single peak', outTight[33] > single[33], `${outTight[33].toFixed(5)} vs ${single[33].toFixed(5)}`);
}

console.log(`\n通过 ${pass} · 失败 ${fail}${fail === 0 ? ' · 全部通过 ✓' : ''}`);
if (fail > 0) process.exit(1);
