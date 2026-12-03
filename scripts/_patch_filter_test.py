# -*- coding: utf-8 -*-
"""给 tests/filter-check.mjs 补三组断言：knockSystem / measureFrequencyResponse / pulseSpectrum。"""
from pathlib import Path

p = Path("tests/filter-check.mjs")
t = p.read_text(encoding="utf-8")

# 导入三个新函数
old_import = "  resonanceOf,\n} from '../src/lib/core/filters.ts';"
new_import = "  resonanceOf,\n  knockSystem,\n  measureFrequencyResponse,\n  pulseSpectrum,\n} from '../src/lib/core/filters.ts';"
assert t.count(old_import) == 1
t = t.replace(old_import, new_import)

block = r'''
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
'''

anchor = "// ── 输出 ──"
assert t.count(anchor) == 1
t = t.replace(anchor, block.strip() + "\n\n" + anchor)

# responseAt 也要导入
old_r = "  resonanceOf,\n  knockSystem,"
new_r = "  resonanceOf,\n  responseAt,\n  knockSystem,"
t = t.replace(old_r, new_r)

p.write_text(t, encoding="utf-8")
print("ok", len(t.encode("utf-8")))
