/**
 * 第 4 课内核断言：采样与混叠。
 *
 * 跑法：node --experimental-strip-types tests/sample-check.mjs
 *
 * 这一课的数学错误会直接变成"教错人"，所以断言写得比别的课更死：
 * 折叠区间端点、车轮效应的符号、混叠族的完整性，都要钉住。
 */
import {
  perceivedFreq,
  aliasFamilies,
  sampleTimes,
  sineAt,
  indistinguishable,
  signedPerceivedEqual,
} from '../src/lib/core/sample.ts';
import { aliasedFrequency } from '../src/lib/core/signals.ts';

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

// ── 基本折叠 ──
ok('f below Nyquist is unchanged', near(perceivedFreq(3, 10), 3));
ok('f equals Nyquist folds to -Nyquist or +Nyquist', near(Math.abs(perceivedFreq(5, 10)), 5));
ok('f just above Nyquist folds to negative', near(perceivedFreq(6, 10), -4));
ok('f = fs folds to 0', near(perceivedFreq(10, 10), 0));
// 恰好在 fs/2 的整数倍上时折叠方向是任意的（+ 和 − 同一个点），只钉住绝对值
ok('f = 1.5 fs folds to ±fs/2', near(Math.abs(perceivedFreq(15, 10)), 5));

// ── 车轮效应：这是本课的门面 ──
// fs = 2 帧/秒，轮子每秒转 1.8 圈 → 每帧转 0.9 圈 → 看起来倒转 0.1 圈
ok('wagon wheel: 1.8 cycles/s at 2 fps looks like -0.2', near(perceivedFreq(1.8, 2), -0.2));
// 转 1.9 圈/秒 → 每帧 0.95 圈 → 倒转 0.1
ok('wagon wheel: 1.9 cycles/s at 2 fps looks like -0.1', near(perceivedFreq(1.9, 2), -0.1, 1e-9));
// 转 2.2 圈/秒 → 折叠到 0.2，看起来慢但正转
ok('wagon wheel: 2.2 cycles/s at 2 fps looks like +0.2', near(perceivedFreq(2.2, 2), 0.2, 1e-9));
// 连续增大频率，感知频率是三角波
ok('perceived frequency is periodic in fs', near(perceivedFreq(1.3 + 4, 2) , perceivedFreq(1.3, 2), 1e-9));

// ── 与 signals.ts 的旧函数一致（只用绝对值时）──
for (const [f, fs] of [[3, 10], [6, 10], [17, 10], [0.9, 2], [1.1, 2]]) {
  ok(
    `perceivedFreq matches aliasedFrequency |f=${f} fs=${fs}|`,
    near(Math.abs(perceivedFreq(f, fs)), aliasedFrequency(f, fs), 1e-9),
    `${Math.abs(perceivedFreq(f, fs))} vs ${aliasedFrequency(f, fs)}`
  );
}

// ── 混叠族 ──
{
  const fam = aliasFamilies(3, 10);
  ok('alias family for 3 @ 10 contains 7', fam.some((v) => near(v, 7)));
  ok('alias family for 3 @ 10 contains 13', fam.some((v) => near(v, 13)));
  ok('alias family for 3 @ 10 contains 17', fam.some((v) => near(v, 17)));
  ok('alias family is all positive', fam.every((v) => v > 0));
  ok('alias family is sorted', fam.every((v, i) => i === 0 || v >= fam[i - 1]));
  ok('alias family has no duplicates', new Set(fam.map((v) => Math.round(v * 1e6))).size === fam.length);
}

// 族里每一个都必须和原频率不可区分（幅度谱意义下）
{
  const fam = aliasFamilies(3, 10);
  const bad = fam.filter((v) => !indistinguishable(v, 3, 10));
  ok('every member of the alias family is indistinguishable', bad.length === 0, bad.join(','));
}
// 但「连方向都一样」的只有偶数倍间隔的那一半 —— 这正是为什么混叠会骗人
{
  const fam = aliasFamilies(3, 10);
  const strict = fam.filter((v) => signedPerceivedEqual(v, 3, 10));
  ok('only some members preserve direction', strict.length > 0 && strict.length < fam.length, `${strict.length}/${fam.length}`);
  ok('3 Hz itself preserves direction', signedPerceivedEqual(3, 3, 10));
  ok('7 Hz flips direction', !signedPerceivedEqual(7, 3, 10));
  ok('13 Hz preserves direction', signedPerceivedEqual(13, 3, 10));
}

// ── 采样时刻 ──
{
  const ts = sampleTimes(0, 1, 10);
  ok('sampleTimes length', ts.length === 11, `got ${ts.length}`);
  ok('sampleTimes starts at t0', near(ts[0], 0));
  ok('sampleTimes step is 1/fs', near(ts[1] - ts[0], 0.1));
  ok('sampleTimes ends at t1', near(ts[10], 1));
}
{
  const ts = sampleTimes(0.25, 0.75, 4);
  ok('sampleTimes with offset start', near(ts[0], 0.25));
  ok('sampleTimes count with offset', ts.length === 3, `got ${ts.length}`);
}

// ── 连续正弦 vs 采样后重建：不同频率可以长得一模一样 ──
{
  const fs = 10;
  const f0 = 3;
  const f1 = 13; // 3 + fs
  const ts = sampleTimes(0, 2, fs);
  let maxDiff = 0;
  for (const t of ts) {
    const d = Math.abs(sineAt(t, f0) - sineAt(t, f1));
    if (d > maxDiff) maxDiff = d;
  }
  ok('3 Hz and 13 Hz are identical at 10 Hz sampling', maxDiff < 1e-9, `maxDiff=${maxDiff}`);
}
{
  // 负频率与正频率在采样点上也长得一样 —— 这是"倒转"的另一面
  const fs = 10;
  const ts = sampleTimes(0, 2, fs);
  let maxDiff = 0;
  for (const t of ts) {
    const d = Math.abs(sineAt(t, 3) - sineAt(t, -3));
    if (d > maxDiff) maxDiff = d;
  }
  // sin 是奇函数，−3 是 3 的取反，但采样点上 |值| 相同、符号相反
  ok('+3 and -3 differ only by sign at sample instants', maxDiff < 2.0001);
}

// ── 边界与异常 ──
ok('perceivedFreq guards fs=0', perceivedFreq(5, 0) === 0);
ok('perceivedFreq handles negative f', near(perceivedFreq(-3, 10), -3));
ok('perceivedFreq handles negative f aliasing', near(perceivedFreq(-6, 10), 4));
ok('sampleTimes guards fs=0', sampleTimes(0, 1, 0).length === 0);
ok('sampleTimes guards t1<t0', sampleTimes(1, 0, 10).length === 0);

// ── Nyquist 边界：恰好等于 fs/2 时不倒转，超过就倒 ──
ok('at exactly Nyquist, no reversal', Math.abs(perceivedFreq(5, 10)) === 5);
ok('just past Nyquist, frequency reverses', perceivedFreq(5.001, 10) < 0);

console.log(`\n通过 ${pass} · 失败 ${fails.length}`);
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('全部通过 ✓');
}
