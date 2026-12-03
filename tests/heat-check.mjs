import { heatProfile, cosineCoefficients, heatAt, heatDecay, modeAmplitudes } from '../src/lib/core/heat.ts';

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`  FAIL  ${name}  ${extra}`);
  }
};

const n = 256;
const f = heatProfile(n, 'blob');

// 1. 初始分布是光滑的单峰，且峰值在中心左侧（刻意偏心，见 heatProfile 注释）
let peakAt = 0;
for (let i = 1; i < n - 1; i++) if (f[i] > f[peakAt]) peakAt = i;
const peakX = peakAt / (n - 1);
ok('profile single peak', f[peakAt] > 0.999);
ok('profile peak left of center', peakX > 0.25 && peakX < 0.4, `peakX=${peakX.toFixed(3)}`);
ok('profile decays to zero at both ends', f[0] < 0.02 && f[n - 1] < 0.02);

// 2. 余弦级数：只有余弦项，直流 = 平均值
const K = 60;
const c = cosineCoefficients(f, K);
let mean = 0;
for (let i = 0; i < n; i++) mean += f[i];
mean /= n;
ok('c0 ≈ mean', Math.abs(c[0] - mean) < 2e-3, `c0=${c[0]} mean=${mean}`);

// 3. t=0 时重建应几乎等于原函数
const rec0 = heatAt(n, c, 0);
let maxErr = 0;
for (let i = 0; i < n; i++) maxErr = Math.max(maxErr, Math.abs(rec0[i] - f[i]));
ok('reconstruct at t=0', maxErr < 2e-2, `maxErr=${maxErr.toFixed(4)}`);

// 4. 衰减因子：k 越大衰减越快
ok('decay k0 = 1', heatDecay(0, 3) === 1);
ok('decay monotone in k', heatDecay(6, 0.01) < heatDecay(2, 0.01));

// 5. t 很大时温度趋于均匀（常数 c0）
// 取 t = 1 而不是 0.5：最慢的一阶模式按 e^{−π²t} 衰减，t=0.5 时还剩
// e^{−4.93} ≈ 0.007 的起伏，肉眼看不见但断言会抓到。t=1 时 e^{−9.87} ≈ 5e-5。
const recBig = heatAt(n, c, 1);
let lo = Infinity;
let hi = -Infinity;
for (let i = 0; i < n; i++) {
  lo = Math.min(lo, recBig[i]);
  hi = Math.max(hi, recBig[i]);
}
ok('uniform at large t', hi - lo < 1e-3, `range=${(hi - lo).toExponential(2)}`);
ok('large t → c0', Math.abs(recBig[0] - c[0]) < 1e-3);

// 6. 平均值守恒（绝热边界：总热量不变）
let meanBig = 0;
for (let i = 0; i < n; i++) meanBig += recBig[i];
meanBig /= n;
ok('mean conserved', Math.abs(meanBig - mean) < 2e-3);

// 7. modeAmplitudes 与「高频衰减更快」这个真正的物理断言
//
// 早期版本把高斯团放在正中，那样奇次系数严格为 0（对称性），柱子变成
// 空格与柱子交替、看不出衰减。现在刻意偏心，所以每根柱子都非零——
// 这一点本身也要守住，否则界面又会退回「等高栅栏」。
const amps0 = modeAmplitudes(c, 0, 12);
ok('modeAmp length', amps0.length === 13);
let zeroCount = 0;
for (let k = 1; k <= 8; k++) if (amps0[k] < 1e-3) zeroCount++;
ok('off-center blob excites all low modes', zeroCount === 0, `zeroCount=${zeroCount}`);

const ampsT = modeAmplitudes(c, 0.02, 12);
const ratio = ampsT[8] / ampsT[2];
const ratio0 = amps0[8] / amps0[2];
ok('high modes die faster', ratio < ratio0 * 0.5, `ratio0=${ratio0.toFixed(4)} ratioT=${ratio.toFixed(6)}`);

// 8. two-blob profile 也能重建
const f2 = heatProfile(n, 'two');
const c2 = cosineCoefficients(f2, K);
const rec2 = heatAt(n, c2, 0);
let err2 = 0;
for (let i = 0; i < n; i++) err2 = Math.max(err2, Math.abs(rec2[i] - f2[i]));
ok('reconstruct two-blob', err2 < 3e-2, `err=${err2.toFixed(4)}`);

console.log(`\n通过 ${pass} · 失败 ${fail}`);
process.exit(fail ? 1 : 0);
