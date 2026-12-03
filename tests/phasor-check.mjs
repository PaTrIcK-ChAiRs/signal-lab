/**
 * 相量内核的断言测试。
 *
 * 跑法：node --experimental-strip-types tests/phasor-check.mjs
 *
 * 只测「这一课会讲到的事实」——测的是教学承诺，不是覆盖率。
 */

import {
  rotate,
  unitCircle,
  projections,
  powersOfI,
  phaseDiff,
  cosFromTwoSpinners,
  describePhase,
  polar,
} from '../src/lib/core/phasor.ts';
import { cis, cplx, abs, arg } from '../src/lib/core/complex.ts';

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log(`  ✗ ${name} ${detail}`);
  }
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

// ── 旋转不改变模 ─────────────────────────────────────────────
{
  const z = cplx(3, 4); // 模 5
  let rot = z;
  for (let k = 0; k < 8; k++) {
    rot = rotate(rot, 0.7);
    ok(`rotate keeps magnitude (step ${k})`, near(abs(rot), 5, 1e-9), `got ${abs(rot)}`);
  }
  // 转 2π 回到原处
  const back = rotate(z, 2 * Math.PI);
  ok('rotate by 2π returns to start', near(back.re, z.re, 1e-9) && near(back.im, z.im, 1e-9));
  // 转 π 是取反
  const flip = rotate(z, Math.PI);
  ok('rotate by π negates', near(flip.re, -3, 1e-9) && near(flip.im, -4, 1e-9));
}

// ── 单位圆 ────────────────────────────────────────────────
{
  const { x, y } = unitCircle(240);
  ok('unit circle is closed', near(x[0], x[x.length - 1]) && near(y[0], y[y.length - 1]));
  let maxErr = 0;
  for (let i = 0; i < x.length; i++) maxErr = Math.max(maxErr, Math.abs(Math.hypot(x[i], y[i]) - 1));
  ok('all circle points have radius 1', maxErr < 1e-12, `maxErr=${maxErr}`);
  ok('circle starts at (1,0)', near(x[0], 1) && near(y[0], 0));
}

// ── 两个投影 ──────────────────────────────────────────────
{
  const n = 512;
  const { t, cos, sin } = projections(n, 1);
  ok('projections t spans [0,1]', near(t[0], 0) && near(t[n - 1], 1));
  ok('projections start at (1,0)', near(cos[0], 1) && near(sin[0], 0));
  // cos² + sin² = 1：两个影子始终在同一个圆上
  let maxErr = 0;
  for (let i = 0; i < n; i++) maxErr = Math.max(maxErr, Math.abs(cos[i] ** 2 + sin[i] ** 2 - 1));
  ok('cos²+sin²=1 everywhere', maxErr < 1e-12, `maxErr=${maxErr}`);
  // 一个周期后回到起点
  ok('full cycle returns', near(cos[n - 1], 1, 1e-6) && near(sin[n - 1], 0, 1e-6));

  // 相位项：phase=π/2 时从 (0,1) 出发
  const p = projections(8, 1, Math.PI / 2);
  ok('phase rotates the starting point', near(p.cos[0], 0, 1e-9) && near(p.sin[0], 1, 1e-9));
}

// ── i 的幂 ────────────────────────────────────────────────
{
  const p = powersOfI(8);
  ok('i^0 = 1', near(p[0].re, 1) && near(p[0].im, 0));
  ok('i^1 = i', near(p[1].re, 0) && near(p[1].im, 1));
  ok('i^2 = -1', near(p[2].re, -1) && near(p[2].im, 0));
  ok('i^3 = -i', near(p[3].re, 0) && near(p[3].im, -1));
  ok('i^4 = 1 (cycle closes)', near(p[4].re, 1) && near(p[4].im, 0));
  // 每一段长度都是 1：这是「转 90°」而不是「跳一下」
  for (let k = 0; k < p.length; k++) {
    ok(`i^${k} on unit circle`, near(abs(p[k]), 1, 1e-12));
  }
}

// ── 相位差 ────────────────────────────────────────────────
{
  const a = cis(0);
  ok('same phase → 0', near(phaseDiff(a, cis(0)), 0));
  ok('90° lead', near(phaseDiff(cis(Math.PI / 2), cis(0)), Math.PI / 2));
  ok('90° lag', near(phaseDiff(cis(0), cis(Math.PI / 2)), -Math.PI / 2));
  // 卷回：差 350° 实际上只是 −10°
  const d = phaseDiff(cis((350 * Math.PI) / 180), cis(0));
  ok('wraps to shortest arc', near(d, (-10 * Math.PI) / 180, 1e-9), `got ${(d * 180) / Math.PI}°`);
  ok('phaseDiff is antisymmetric', near(phaseDiff(cis(0.3), cis(1.1)), -phaseDiff(cis(1.1), cis(0.3))));
}

// ── 两个反着转的点凑出余弦 ─────────────────────────────────
{
  let maxErr = 0;
  for (let k = 0; k < 64; k++) {
    const th = (2 * Math.PI * k) / 64;
    const { sum, half } = cosFromTwoSpinners(th);
    // 两个点加起来：虚部必须严格抵消（一个正转一个反转）
    maxErr = Math.max(maxErr, Math.abs(sum.im));
    // 实部的一半 = cos θ
    ok(`two spinners real part is 2cos (θ=${th.toFixed(2)})`, near(sum.re / 2, half, 1e-12));
  }
  ok('imaginary parts cancel exactly', maxErr < 1e-12, `maxErr=${maxErr}`);
}

// ── 人话描述 ──────────────────────────────────────────────
{
  ok('describes in-phase', describePhase(0) === '同相');
  ok('describes lead', describePhase(Math.PI / 2) === '超前 90°');
  ok('describes lag', describePhase(-Math.PI / 2) === '滞后 90°');
}

// ── 极坐标 ────────────────────────────────────────────────
{
  const p = polar(cplx(0, 2));
  ok('polar magnitude', near(p.mag, 2));
  ok('polar phase', near(p.phase, Math.PI / 2));
  const q = polar(cplx(-1, 0));
  ok('polar handles negative real', near(q.mag, 1) && near(arg(cplx(-1, 0)), Math.PI));
}

console.log('');
console.log(`通过 ${pass} · 失败 ${fail}`);
if (fail === 0) console.log('全部通过 ✓');
process.exit(fail === 0 ? 0 : 1);
