import {
  biquad,
  knockSystem,
  measureFrequencyResponse,
  pulseSpectrum,
  responseAt,
} from '../src/lib/core/filters.ts';

const FS = 48000;
const f = biquad('lowpass', FS, 1000, 0.707);

for (const pulseMs of [0.05, 0.1, 0.2, 0.5]) {
  const k = knockSystem(f, FS, pulseMs, 4096);
  const freqs = [100, 300, 1000, 2000, 4000, 8000];
  const got = measureFrequencyResponse(k.output, FS, freqs);
  const lines = [];
  for (let i = 0; i < freqs.length; i++) {
    const ref = responseAt(f.b, f.a, (2 * Math.PI * freqs[i]) / FS);
    const dbGot = 20 * Math.log10(got.mag[i] / ref.mag);
    const ps = pulseSpectrum([freqs[i]], pulseMs, FS)[0];
    lines.push(
      `${freqs[i]}Hz ref=${ref.mag.toFixed(5)} got=${got.mag[i].toFixed(5)} err=${dbGot.toFixed(2)}dB pulse=${ps.toFixed(3)}`
    );
  }
  console.log(`pulseMs=${pulseMs} width=${k.width}`);
  for (const l of lines) console.log('  ' + l);
}

// 面积归一检查
const k = knockSystem(f, FS, 0.1, 4096);
let s = 0;
for (let i = 0; i < k.input.length; i++) s += k.input[i];
console.log('input area =', s);
