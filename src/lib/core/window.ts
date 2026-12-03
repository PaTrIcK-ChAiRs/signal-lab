/**
 * 窗函数与频谱泄漏。
 *
 * 第 5 课的核心实验：同一段正弦，换不同的窗，看主瓣宽度与旁瓣高度怎么变。
 * 这里的实现全部按定义式直写，方便在页面上与公式逐行对照。
 */

export type WindowKind = 'rect' | 'hann' | 'hamming' | 'blackman' | 'flat-top';

export interface WindowInfo {
  id: WindowKind;
  name: string;
  /** 主瓣宽度（单位：bin，近似） */
  mainLobe: number;
  /** 第一旁瓣高度（dB） */
  sideLobeDb: number;
  /** 适合什么 */
  useFor: string;
}

/** 窗函数对照表：数值来自 Harris 1978 的经典整理 */
export const WINDOW_CATALOG: readonly WindowInfo[] = [
  {
    id: 'rect',
    name: '矩形窗',
    mainLobe: 2,
    sideLobeDb: -13,
    useFor: '能量最集中，但泄漏严重；只在整数周期截断时合适',
  },
  {
    id: 'hann',
    name: 'Hann 窗',
    mainLobe: 4,
    sideLobeDb: -31,
    useFor: '通用默认。主瓣宽一倍，换旁瓣低 18dB',
  },
  {
    id: 'hamming',
    name: 'Hamming 窗',
    mainLobe: 4,
    sideLobeDb: -43,
    useFor: '旁瓣更低，但远端衰减慢；语音分析常用',
  },
  {
    id: 'blackman',
    name: 'Blackman 窗',
    mainLobe: 6,
    sideLobeDb: -58,
    useFor: '动态范围大的场合（强弱信号共存）',
  },
  {
    id: 'flat-top',
    name: '平顶窗',
    mainLobe: 10,
    sideLobeDb: -70,
    useFor: '幅度测量最准（主瓣顶部平），给标定用',
  },
];

/** 生成长度 n 的窗序列 */
export const makeWindow = (kind: WindowKind, n: number): Float64Array => {
  const w = new Float64Array(n);
  if (n <= 0) return w;
  if (n === 1) {
    w[0] = 1;
    return w;
  }
  const N = n - 1; // 对称窗，端点不重复
  for (let i = 0; i < n; i++) {
    const x = i / N;
    switch (kind) {
      case 'rect':
        w[i] = 1;
        break;
      case 'hann':
        w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * x);
        break;
      case 'hamming':
        w[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * x);
        break;
      case 'blackman':
        w[i] =
          0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x);
        break;
      case 'flat-top':
        w[i] =
          0.21557895 -
          0.41663158 * Math.cos(2 * Math.PI * x) +
          0.277263158 * Math.cos(4 * Math.PI * x) -
          0.083578947 * Math.cos(6 * Math.PI * x) +
          0.006947368 * Math.cos(8 * Math.PI * x);
        break;
    }
  }
  return w;
};

/** 窗的相干增益（求和 / n），用于幅度归一化 */
export const coherentGain = (w: ArrayLike<number>): number => {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += w[i];
  return s / w.length;
};

/**
 * 泄漏演示：对一段单频正弦加窗后做 DFT，返回单边幅度谱（dB，已归一化到峰值 0dB）。
 * 这是第 5 课「同一信号，换窗看主瓣旁瓣」那一屏的数据源。
 */
export const windowedSpectrumDb = (
  kind: WindowKind,
  n: number,
  cycles: number,
  dft: (re: Float64Array, im: Float64Array) => void
): Float64Array => {
  const w = makeWindow(kind, n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.cos((2 * Math.PI * cycles * i) / n);
    re[i] = s * w[i];
    im[i] = 0;
  }
  dft(re, im);

  const half = n >> 1;
  const mag = new Float64Array(half + 1);
  let peak = 0;
  for (let k = 0; k <= half; k++) {
    const m = Math.hypot(re[k], im[k]);
    mag[k] = m;
    if (m > peak) peak = m;
  }
  if (peak === 0) return new Float64Array(half + 1);
  const out = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) {
    const rel = mag[k] / peak;
    out[k] = rel <= 1e-12 ? -240 : Math.max(-240, 20 * Math.log10(rel));
  }
  return out;
};
