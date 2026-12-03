/**
 * 第 7 课 z 变换的内核断言。
 * 跑法：node --experimental-strip-types tests/zplane-check.mjs
 */
import {
  PHI,
  PSI,
  fibonacci,
  binetTerms,
  polyRoots2,
  recurrenceRoots,
  poleSequence,
  growthPerBeat,
  beatsPerCycle,
  isStable,
  poleRadius,
  rocOf,
  geometricSequence
} from '../src/lib/core/zplane.ts';

let pass = 0;
let fail = 0;

const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`  ✗ ${name}${extra ? '  ' + extra : ''}`);
  }
};

const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ── 斐波那契与比内公式 ────────────────────────────
const fib = fibonacci(20);
const expectFib = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765];
ok('fibonacci first 20 match', fib.length === 20 && expectFib.every((v, i) => fib[i] === v));

ok('PHI is golden ratio', close(PHI, (1 + Math.sqrt(5)) / 2));
ok('PSI is negative reciprocal of PHI', close(PSI, -1 / PHI, 1e-12) && close(PSI * PHI, -1, 1e-12));

const { exact, main, tail } = binetTerms(20);
let maxBinetErr = 0;
let maxMainRoundErr = 0;
for (let i = 0; i < 20; i++) {
  maxBinetErr = Math.max(maxBinetErr, Math.abs(exact[i] - fib[i]));
  maxMainRoundErr = Math.max(maxMainRoundErr, Math.abs(Math.round(main[i]) - fib[i]));
}
ok('binet exact equals integer fibonacci', maxBinetErr < 1e-6, `maxErr=${maxBinetErr.toExponential(2)}`);
ok('main term alone rounds to fibonacci', maxMainRoundErr === 0, `maxErr=${maxMainRoundErr}`);
ok('exact = main + tail', Array.from({ length: 20 }, (_, i) => Math.abs(exact[i] - main[i] - tail[i])).every((e) => e < 1e-9));
ok('tail is always < 1/2 in abs', Array.from(tail).every((v) => Math.abs(v) < 0.5));
ok('tail alternates sign', tail[0] > 0 && tail[1] < 0 && tail[2] > 0 && tail[3] < 0);
ok('tail magnitude shrinks', Math.abs(tail[0]) > Math.abs(tail[1]) && Math.abs(tail[1]) > Math.abs(tail[2]));
ok('main grows toward PHI^n ratio', close(main[10] / main[9], PHI, 1e-9));

// ── 二次求根 ─────────────────────────────────────
const r1 = polyRoots2(1, -3, 2); // z² − 3z + 2 = (z−1)(z−2)
ok('polyRoots2 real distinct count', r1.length === 2 && r1.every((p) => p.im === 0));
ok('polyRoots2 real roots are 1 and 2', close(Math.min(r1[0].re, r1[1].re), 1) && close(Math.max(r1[0].re, r1[1].re), 2));

const r2 = polyRoots2(1, 0, 1); // z² + 1 = 0 → ±i
ok('polyRoots2 complex pair', r2.length === 2 && close(r2[0].re, 0) && close(Math.abs(r2[0].im), 1) && close(r2[0].im, -r2[1].im));

const r3 = polyRoots2(0, 2, -4); // 2z − 4 = 0 → z = 2
ok('polyRoots2 degenerate linear', r3.length === 1 && close(r3[0].re, 2));

ok('polyRoots2 all-zero returns empty', polyRoots2(0, 0, 0).length === 0);

// ── 递推 → 极点（「极点从哪来」的核心） ──────────
// x[n] = x[n−1] + x[n−2]  ⟹  z² − z − 1 = 0  ⟹  根是 Φ 与 ψ
const fibRoots = recurrenceRoots(1, 1);
ok('fibonacci recurrence has 2 roots', fibRoots.length === 2);
const fibRadii = fibRoots.map((p) => Math.hypot(p.re, p.im)).sort((a, b) => a - b);
ok('fibonacci roots are |psi| and |phi|', close(fibRadii[0], Math.abs(PSI), 1e-9) && close(fibRadii[1], PHI, 1e-9), `${fibRadii[0]}, ${fibRadii[1]}`);
ok('fibonacci has one pole outside unit circle', fibRadii[1] > 1 && fibRadii[0] < 1);
ok('fibonacci system is unstable', isStable(fibRoots) === false);

// x[n] = 1.6x[n−1] − 0.64x[n−2]  ⟹  z² −1.6z + 0.64 = 0  ⟹  (z−0.8)² → 双根 0.8
const dbl = recurrenceRoots(1.6, -0.64);
ok('double root at 0.8', dbl.length === 2 && close(dbl[0].re, 0.8, 1e-9) && close(dbl[1].re, 0.8, 1e-9));
ok('double root system is stable', isStable(dbl) === true);

// x[n] = 2r cosθ x[n−1] − r² x[n−2]  ⟹  共轭对 r·e^{±jθ}
const rr = 0.9;
const th = 0.4;
const conj = recurrenceRoots(2 * rr * Math.cos(th), -(rr * rr));
ok('conjugate pair radius', close(Math.hypot(conj[0].re, conj[0].im), rr, 1e-9));
ok('conjugate pair angle', close(Math.abs(Math.atan2(conj[0].im, conj[0].re)), th, 1e-9));

// ── 极点 → 序列 ──────────────────────────────────
const seqDecay = poleSequence(0.9, Math.PI / 4, 40);
ok('poleSequence length', seqDecay.length === 40);
ok('poleSequence starts at 1', close(seqDecay[0], 1));
ok('poleSequence decays monotonically in envelope', Array.from({ length: 40 }, (_, i) => Math.abs(seqDecay[i]) <= Math.pow(0.9, i) + 1e-12).every(Boolean));
ok('poleSequence with r=1 stays bounded', Array.from(poleSequence(1, Math.PI / 4, 40)).every((v) => Math.abs(v) <= 1 + 1e-12));
ok('poleSequence with r=1.02 grows', Math.abs(poleSequence(1.02, Math.PI / 4, 40)[39]) > 1.5);

// θ = 0 时退化成纯指数（不振荡）
const mono = poleSequence(0.9, 0, 10);
ok('theta=0 gives monotone exponential', Array.from(mono).every((v, i) => close(v, Math.pow(0.9, i), 1e-12)));

// ── 稳定性与半径 ─────────────────────────────────
ok('poleRadius picks the max', close(poleRadius([{ re: 0.2, im: 0 }, { re: 0, im: 0.95 }]), 0.95));
ok('poleRadius of empty is 0', poleRadius([]) === 0);
ok('isStable rejects on-circle poles', isStable([{ re: 1, im: 0 }]) === false);
ok('isStable rejects slightly-outside poles', isStable([{ re: 1.001, im: 0 }]) === false);
ok('isStable accepts inside', isStable([{ re: 0.5, im: 0.3 }]) === true);

// ── 收敛域 ───────────────────────────────────────
const rocR = rocOf([{ re: 0.7, im: 0 }], true);
const rocL = rocOf([{ re: 0.7, im: 0 }], false);
ok('causal ROC is outside', rocR.side === 'outside' && rocR.kind === 'causal');
ok('anticausal ROC is inside', rocL.side === 'inside' && rocL.kind === 'anticausal');
ok('both ROCs share the pole radius', close(rocR.radius, 0.7) && close(rocL.radius, 0.7));

// ── 几何序列的两个方向 ───────────────────────────
const a = 0.6;
const gRight = geometricSequence(a, 12, true);
const gLeft = geometricSequence(a, 12, false);
ok('causal geom starts at 1', close(gRight.pos[0], 1));
ok('causal geom is a^n', Array.from(gRight.pos).every((v, i) => close(v, Math.pow(a, i))));
ok('causal geom has no negative side', Array.from(gRight.neg).every((v) => v === 0));
ok('anticausal geom neg[0] = -a', close(gLeft.neg[0], -a));
ok('anticausal geom neg[k] = -a^(k+1)', Array.from(gLeft.neg).every((v, k) => close(v, -Math.pow(a, k + 1))));
ok('anticausal geom has no positive side', Array.from(gLeft.pos).every((v) => v === 0));

// ── 增长率与周期 ─────────────────────────────────
ok('growthPerBeat for r=1.05', close(growthPerBeat(1.05), 0.05));
ok('growthPerBeat for r=0.9', close(growthPerBeat(0.9), -0.1));
ok('beatsPerCycle at theta=pi/2', close(beatsPerCycle(Math.PI / 2), 4));
ok('beatsPerCycle at theta=pi/4', close(beatsPerCycle(Math.PI / 4), 8));
ok('beatsPerCycle at theta=0 is Infinity', beatsPerCycle(0) === Infinity);

// ── 一个完整的闭环：递推生成 ↔ 极点序列 ─────────
// 用极点参数写出差分方程，再用 poleSequence 当起点跑递推，两者应当一致
const zr = 0.88;
const zt = 0.55;
const a1 = 2 * zr * Math.cos(zt);
const a2 = -(zr * zr);
const N = 60;
const fromPole = poleSequence(zr, zt, N);
const fromRec = new Float64Array(N);
fromRec[0] = 1;
fromRec[1] = fromPole[1];
for (let i = 2; i < N; i++) fromRec[i] = a1 * fromRec[i - 1] + a2 * fromRec[i - 2];
let maxClosed = 0;
for (let i = 0; i < N; i++) maxClosed = Math.max(maxClosed, Math.abs(fromRec[i] - fromPole[i]));
ok('recurrence reproduces poleSequence', maxClosed < 1e-9, `maxErr=${maxClosed.toExponential(2)}`);

// 同理：斐波那契的递推也能从它的两个根长出来
const fibFromRoots = new Float64Array(N);
for (let i = 0; i < N; i++) {
  fibFromRoots[i] = (Math.pow(PHI, i + 1) - Math.pow(PSI, i + 1)) / Math.sqrt(5);
}
const fibReal = fibonacci(N);
let maxFibRel = 0;
for (let i = 0; i < N; i++) {
  // 用相对误差：F(60) ≈ 1.5e12，双精度在这个量级上绝对误差本来就有 1e-4 级
  maxFibRel = Math.max(maxFibRel, Math.abs(fibFromRoots[i] - fibReal[i]) / Math.max(1, fibReal[i]));
}
ok('binet reproduces fibonacci up to 60 terms', maxFibRel < 1e-12, `maxRel=${maxFibRel.toExponential(2)}`);

console.log(`\n通过 ${pass} · 失败 ${fail}${fail === 0 ? ' · 全部通过 ✓' : ''}`);
if (fail > 0) process.exitCode = 1;
