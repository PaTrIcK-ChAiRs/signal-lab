import { describe, it, expect } from 'vitest';
import { fft, dftNaive, fftOf, isPowerOfTwo, magnitude, fftStages, nextPow2 } from '../src/lib/core/fft';
import { GIBBS_PEAK, peakOf, squarePartialSum, aliasedFrequency } from '../src/lib/core/signals';

/** 确定性伪随机，保证测试可复现 */
const makeRng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 2147483648 - 1;
};

const randomPair = (n: number, seed = 42) => {
  const rng = makeRng(seed);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = rng();
    im[i] = rng();
  }
  return { re, im };
};

const maxAbsDiff = (a: Float64Array, b: Float64Array): number => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};

describe('FFT 正确性（金标准：与朴素 DFT 对照）', () => {
  for (const n of [2, 4, 8, 16, 64, 256, 1024]) {
    it(`N=${n} 与朴素 DFT 一致`, () => {
      const { re, im } = randomPair(n);
      const { re: fr, im: fi } = fftOf(re, im);
      const naive = dftNaive(re, im);
      expect(maxAbsDiff(fr, naive.re)).toBeLessThan(1e-9);
      expect(maxAbsDiff(fi, naive.im)).toBeLessThan(1e-9);
    });
  }

  it('非 2 的幂长度走 Bluestein，仍然正确', () => {
    for (const n of [3, 5, 7, 12, 100, 1000]) {
      const { re, im } = randomPair(n, n);
      const { re: fr, im: fi } = fftOf(re, im);
      const naive = dftNaive(re, im);
      expect(maxAbsDiff(fr, naive.re)).toBeLessThan(1e-8);
      expect(maxAbsDiff(fi, naive.im)).toBeLessThan(1e-8);
    }
  });

  it('正变换后逆变换回到原信号', () => {
    const n = 512;
    const { re, im } = randomPair(n, 7);
    const origRe = Float64Array.from(re);
    const origIm = Float64Array.from(im);
    fft(re, im);
    fft(re, im, true);
    expect(maxAbsDiff(re, origRe)).toBeLessThan(1e-12);
    expect(maxAbsDiff(im, origIm)).toBeLessThan(1e-12);
  });

  it('Parseval 恒等式成立', () => {
    const n = 256;
    const { re, im } = randomPair(n, 11);
    let timeEnergy = 0;
    for (let i = 0; i < n; i++) timeEnergy += re[i] ** 2 + im[i] ** 2;
    fft(re, im);
    let freqEnergy = 0;
    for (let i = 0; i < n; i++) freqEnergy += re[i] ** 2 + im[i] ** 2;
    // 能量关系：Σ|x|² = (1/N)Σ|X|²
    expect(Math.abs(freqEnergy / n - timeEnergy)).toBeLessThan(1e-8);
  });

  it('单频正弦只在对应 bin 有峰值', () => {
    const n = 64;
    const k0 = 5;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * k0 * i) / n);
    fft(re, im);
    const mag = magnitude(re, im);
    // 峰值应在 k0 与 n-k0，其余接近 0
    expect(mag[k0]).toBeCloseTo(n / 2, 6);
    expect(mag[n - k0]).toBeCloseTo(n / 2, 6);
    for (let k = 0; k < n; k++) {
      if (k !== k0 && k !== n - k0) expect(mag[k]).toBeLessThan(1e-9);
    }
  });

  it('delta 的频谱是常数 1', () => {
    const n = 32;
    const re = new Float64Array(n);
    re[0] = 1;
    const im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k < n; k++) {
      expect(re[k]).toBeCloseTo(1, 12);
      expect(im[k]).toBeCloseTo(0, 12);
    }
  });
});

describe('工具函数', () => {
  it('isPowerOfTwo', () => {
    expect(isPowerOfTwo(1)).toBe(true);
    expect(isPowerOfTwo(2)).toBe(true);
    expect(isPowerOfTwo(1024)).toBe(true);
    expect(isPowerOfTwo(0)).toBe(false);
    expect(isPowerOfTwo(3)).toBe(false);
    expect(isPowerOfTwo(1000)).toBe(false);
  });

  it('nextPow2', () => {
    expect(nextPow2(1)).toBe(1);
    expect(nextPow2(3)).toBe(4);
    expect(nextPow2(1000)).toBe(1024);
  });

  it('fftStages 的最后一层等于完整 FFT', () => {
    const n = 16;
    const { re, im } = randomPair(n, 3);
    const stages = fftStages(re, im);
    const full = fftOf(re, im);
    const last = stages[stages.length - 1];
    expect(maxAbsDiff(last.re, full.re)).toBeLessThan(1e-12);
    expect(maxAbsDiff(last.im, full.im)).toBeLessThan(1e-12);
  });
});

describe('教学用数值事实', () => {
  it('方波部分和的过冲趋于 Gibbs 常数，且不随 N 消失', () => {
    // 这是第 2 课最核心的结论，必须由测试守住。
    // 注意：±1 方波的峰值是 1 + 0.08949×2 ≈ 1.17898，不是 1.08949——
    // 8.949% 是相对「跳变幅度」的比例，这里的跳变幅度是 2。
    const peaks = [5, 51, 501].map((h) => peakOf(squarePartialSum(4096, h)));
    expect(peaks[0]).toBeGreaterThan(1.0);
    expect(peaks[0]).toBeLessThan(1.2);
    expect(peaks[2]).toBeCloseTo(GIBBS_PEAK, 2);
    expect(Math.abs(peaks[2] - GIBBS_PEAK)).toBeLessThan(0.01);
  });

  it('混叠频率折叠正确', () => {
    const fs = 100;
    expect(aliasedFrequency(10, fs)).toBeCloseTo(10, 9); // 无混叠
    expect(aliasedFrequency(60, fs)).toBeCloseTo(40, 9); // 折到 40
    expect(aliasedFrequency(90, fs)).toBeCloseTo(10, 9); // 折到 10
    expect(aliasedFrequency(150, fs)).toBeCloseTo(50, 9); // 折到 50
  });
});
