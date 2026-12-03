import { biquad, knockSystem } from '../src/lib/core/filters.ts';
const FS = 48000, N = 4096;
for (const pulseMs of [0.02, 0.05, 0.1, 0.2, 0.5]) {
  const f = biquad('lowpass', FS, 1000, 0.707);
  const k = knockSystem(f, FS, pulseMs, N);
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(k.output[i]));
  const inv = peak > 0 ? 1 / peak : 1;
  console.log(
    `pulseMs=${pulseMs} width=${k.width} outPeak=${peak.toFixed(4)} invK=${inv.toFixed(3)} inpMax(6x)=${(k.input[0] * inv * 6).toFixed(3)}`
  );
}
