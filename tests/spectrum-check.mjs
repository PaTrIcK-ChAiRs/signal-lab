/**
 * 第 5 课内核断言：DFT 的几何、bin 与频率、泄漏、零填充。
 *
 * 跑法：node --experimental-strip-types tests/spectrum-check.mjs
 *
 * 这一课最容易教错的三件事，每条都要有断言兜住：
 *   1. bin k 到底是什么（N 个箭头首尾相接）——用 dftBin 与朴素求和对照；
 *   2. 超过 Nyquist 的 bin 是负频率——与第 4 课的 perceivedFreq 必须一致；
 *   3. 补零不会提高分辨率——补零后的谱只是同一条连续谱被采得更密。
 */
import {
  binFreq,
  binIndex,
  binContributions,
  dftBin,
  dbOf,
  spectrumDb,
  windowSpectrumDb,
  windowTransformDb,
  zeroPad,
  tone,
  resolutionHz,
  observeSeconds,
} from '../src/lib/core/spectrum.ts';
import { dftNaive, fftOf } from '../src/lib/core/fft.ts';
import { perceivedFreq } from '../src/lib/core/sample.ts';
import { coherentGain, makeWindow } from '../src/lib/core/window.ts';

let pass = 0;
const fails = [];

const ok = (name, cond, extra) => {
  if (cond) pass++;
  else fails.push(`${name}${extra === undefined ? '' : `  (${extra})`}`);
};

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ── bin ↔ 频率 ──
ok('bin 0 is DC', binFreq(0, 8, 8) === 0);
ok('bin 1 of N=8 at fs=8 is 1 Hz', near(binFreq(1, 8, 8), 1));
ok('bin N/2 is Nyquist', near(binFreq(4, 8, 8), 4));
ok('bin past Nyquist becomes negative', near(binFreq(6, 8, 8), -2));
ok('bin N-1 is the most negative frequency', near(binFreq(7, 8, 8), -1));
ok('binFreq wraps k >= N', near(binFreq(9, 8, 8), 1));
ok('binFreq wraps negative k', near(binFreq(-1, 8, 8), -1));
ok('binFreq guards n=0', binFreq(3, 0, 8) === 0);

// binFreq 与第 4 课的 perceivedFreq 是同一条规则（约定必须统一，否则两课会自相矛盾）
for (const [k, n, fs] of [[1, 8, 8], [3, 8, 8], [5, 8, 8], [6, 8, 8], [7, 8, 8]]) {
  const a = binFreq(k, n, fs);
  const b = perceivedFreq((k * fs) / n, fs);
  ok(`binFreq agrees with perceivedFreq at k=${k}`, near(a, b, 1e-12), `${a} vs ${b}`);
}

// ── 频率 → bin ──
ok('binIndex snaps 1 Hz to bin 1', binIndex(1, 8, 8) === 1);
ok('binIndex wraps high frequency', binIndex(9, 8, 8) === 1);
ok('binIndex rounds to nearest', binIndex(1.3, 8, 8) === 1);
ok('binIndex guards fs=0', binIndex(3, 8, 0) === 0);

// ── 单个 bin 的几何：N 个箭头首尾相接的终点就是 X[k] ──
for (const n of [8, 16, 64]) {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sin((2 * Math.PI * 3 * i) / n) + 0.5 * Math.cos((2 * Math.PI * 5 * i) / n);
  for (const k of [0, 1, 3, 5, 7]) {
    const arrows = binContributions(x, k);
    let sr = 0;
    let si = 0;
    for (const a of arrows) {
      sr += a.re;
      si += a.im;
    }
    const direct = dftBin(x, k);
    ok(
      `binContributions sums to dftBin (N=${n}, k=${k})`,
      near(sr, direct.re, 1e-9) && near(si, direct.im, 1e-9),
      `${sr}/${si} vs ${direct.re}/${direct.im}`
    );
  }
}

// 箭头个数恒为 N，且每根的长度就是 |x[t]|（乘 e^{-i...} 不改变模）
{
  const x = new Float64Array([1, -2, 0.5, 3]);
  const arrows = binContributions(x, 1);
  ok('one arrow per sample', arrows.length === 4);
  ok(
    'arrow lengths preserve |x[t]|',
    near(Math.hypot(arrows[1].re, arrows[1].im), 2, 1e-12)
  );
}

// ── dftBin 与整套 FFT 一致 ──
{
  const n = 32;
  const x = tone(n, 3.5);
  const full = fftOf(x);
  for (const k of [0, 1, 3, 7, 15]) {
    const one = dftBin(x, k);
    ok(
      `dftBin matches FFT output at k=${k}`,
      near(one.re, full.re[k], 1e-9) && near(one.im, full.im[k], 1e-9)
    );
  }
  const naive = dftNaive(x, new Float64Array(n));
  ok('dftBin matches naive DFT', near(dftBin(x, 5).re, naive.re[5], 1e-9));
}

// ── 整数周期 → 单根谱线（除目标 bin 外一律是数值噪声） ──
{
  const n = 64;
  const k0 = 7;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.cos((2 * Math.PI * k0 * i) / n);
  let maxOther = 0;
  for (let k = 1; k <= n / 2; k++) {
    if (k === k0) continue;
    const v = Math.hypot(dftBin(x, k).re, dftBin(x, k).im);
    if (v > maxOther) maxOther = v;
  }
  const peak = Math.hypot(dftBin(x, k0).re, dftBin(x, k0).im);
  ok('integer cycles: peak lands on the right bin', near(peak, n / 2, 1e-9));
  ok('integer cycles: everything else is numerical dust', maxOther < 1e-9, maxOther);
}

// ── 非整数周期 → 泄漏：能量铺开，目标 bin 不再是 N/2 ──
{
  const n = 64;
  const x = tone(n, 7.5);
  const peakDust = 0;
  void peakDust;
  const center = Math.hypot(dftBin(x, 7).re, dftBin(x, 7).im);
  const neighbor = Math.hypot(dftBin(x, 8).re, dftBin(x, 8).im);
  ok('non-integer cycles: peak drops below N/2', center < n / 2 - 1, center);
  ok('non-integer cycles: neighbour bin is not dust', neighbor > 1, neighbor);
}

// ── 泄漏可以被窗压低，代价是主瓣变宽 ──
// 注意这里用的是 windowTransformDb（窗自身补零到 8192 后的连续响应），
// 不是对加窗信号做 N 点 DFT —— 教材的 -13dB / -31dB 说的是前者。见 spectrum.ts 注释。
{
  const n = 256;
  const pad = 8192;
  const rect = windowTransformDb('rect', n, pad, -200);
  const hann = windowTransformDb('hann', n, pad, -200);

  const peakAt = (spec) => {
    let best = 0;
    for (let i = 1; i < spec.length; i++) if (spec[i] > spec[best]) best = i;
    return best;
  };

  /**
   * 第一旁瓣高度：从主峰往右走，直到谱不再单调下降（主瓣结束，过了第一个零点），
   * 之后的最大值就是第一旁瓣。只往右量 —— 主峰在 DC（下标 0），左边没有东西。
   */
  const firstSideLobe = (spec) => {
    const p = peakAt(spec);
    let j = p;
    while (j + 1 < spec.length && spec[j + 1] < spec[j]) j++;
    let worst = -1000;
    for (let i = j; i < Math.min(spec.length, j + 2000); i++) if (spec[i] > worst) worst = spec[i];
    return worst;
  };

  /** 主瓣宽度（补零后的 bin 数）：主峰两侧 -3dB 跨越的总宽度 */
  const mainLobeWidth = (spec) => {
    const p = peakAt(spec);
    let l = p;
    while (l - 1 >= 0 && spec[l - 1] > -3.01) l--;
    let r = p;
    while (r + 1 < spec.length && spec[r + 1] > -3.01) r++;
    return r - l + 1;
  };

  const rSide = firstSideLobe(rect);
  const hSide = firstSideLobe(hann);
  ok('rect window first sidelobe is about -13 dB', rSide > -16 && rSide < -11, rSide.toFixed(2));
  ok('hann window first sidelobe is about -31 dB', hSide > -34 && hSide < -29, hSide.toFixed(2));
  ok(
    'hann sidelobe is far below rect',
    hSide < rSide - 15,
    `${hSide.toFixed(2)} vs ${rSide.toFixed(2)}`
  );

  // 主瓣宽度：Hann 应明显宽于矩形（这正是压旁瓣的代价）
  const rMain = mainLobeWidth(rect);
  const hMain = mainLobeWidth(hann);
  ok('hann main lobe is wider than rect', hMain > rMain * 1.4, `${hMain} vs ${rMain}`);
  ok('blackman beats hann on sidelobes', (() => {
    const b = firstSideLobe(windowTransformDb('blackman', n, pad, -200));
    return b < hSide;
  })());
}

// ── 补零提高的是"采样密度"，不是分辨率 ──
{
  const n = 64;
  const x = tone(n, 8);
  const pad = zeroPad(x, 512);
  ok('zeroPad keeps the samples', near(pad[10], x[10], 1e-12));
  ok('zeroPad fills the rest with zeros', pad[n + 5] === 0);
  // 分辨率只由观测时长决定
  ok('resolution depends only on n', near(resolutionHz(8, 64), 0.125));
  ok('observe time is n/fs', near(observeSeconds(8, 64), 8));
  // 补零后两根谱线在同一个位置（不会因为变密就分开）
  const specShort = spectrumDb(x);
  const specLong = spectrumDb(pad);
  const peakIdxShort = specShort.indexOf(Math.max(...specShort));
  const peakIdxLong = specLong.indexOf(Math.max(...specLong));
  ok(
    'zero padding puts the peak at the same physical frequency',
    near((peakIdxShort * 8) / 64, (peakIdxLong * 8) / 512, 1e-9),
    `${peakIdxShort} vs ${peakIdxLong}`
  );
}

// ── dbOf ──
ok('dbOf(1) is 0', near(dbOf(1), 0, 1e-12));
ok('dbOf(0.5) is about -6 dB', near(dbOf(0.5), -6.0206, 1e-3));
ok('dbOf(0) hits the floor', dbOf(0) === -140);
ok('dbOf respects a custom floor', dbOf(1e-20, -80) === -80);

// ── 窗的相干增益（归一化用，幅度测量要对得上） ──
{
  ok('rect coherent gain is 1', near(coherentGain(makeWindow('rect', 64)), 1, 1e-12));
  ok('hann coherent gain is about 0.5', near(coherentGain(makeWindow('hann', 64)), 0.5, 0.01));
  ok(
    'hann peak-after-window is half of unwindowed',
    near(coherentGain(makeWindow('hann', 256)), 0.5, 0.005)
  );
}

console.log(`\n通过 ${pass} · 失败 ${fails.length}`);
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('全部通过 ✓');
}
