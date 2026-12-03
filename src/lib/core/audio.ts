/**
 * 声音内核。
 *
 * 为什么要自己写而不是直接用 <audio>：这一整个站的核心卖点是
 * 「改一个参数 → 立刻听到后果」。预录好的 wav 做不到这一点。
 *
 * 设计取舍：
 *  1. 默认用 OscillatorNode 直接叠谐波，而不是 OfflineAudioContext 渲染。
 *     离线渲染确定性更好，但每次调参数都要等几十毫秒的重算；
 *     而这里要的是「拖动滑块时音色连续变化」，必须是实时的。
 *  2. 用 lookahead 调度（scheduleAhead）而不是 setTimeout 直接触发，
 *     否则在 JS 主线程卡一下就会听到爆音。
 *  3. AudioContext 必须由用户手势唤醒。浏览器不允许自动播放，
 *     所以这里所有函数都假定「调用前已经点过按钮」，并且首次调用会 resume。
 */

let ctx: AudioContext | null = null;

/** 拿到全局唯一的 AudioContext，必要时创建并唤醒 */
export const getAudioContext = async (): Promise<AudioContext> => {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('这个浏览器不支持 Web Audio');
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') await ctx.resume();
  return ctx;
};

/** 主输出。所有声音走这条总线，方便统一加限幅，防止叠太多谐波把耳朵炸了 */
let master: GainNode | null = null;
let limiter: DynamicsCompressorNode | null = null;

const getMaster = async (): Promise<GainNode> => {
  const c = await getAudioContext();
  if (!master) {
    master = c.createGain();
    master.gain.value = 0.22;
    // 软限幅：谐波叠到十几个时峰值会超 1，硬削波会变成刺耳的方波音
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    master.connect(limiter);
    limiter.connect(c.destination);
  }
  return master;
};

/** 一个正在发声的复音，可以随时改参数 */
export interface Voice {
  /** 实时修改各次谐波的相对幅度（下标 0 = 基频） */
  setAmplitudes(amps: ArrayLike<number>): void;
  /** 实时修改基频（Hz） */
  setFrequency(f: number): void;
  stop(): void;
}

/**
 * 持续发声：基频 + 若干谐波。
 *
 * 为什么用 additivie synthesis（加法合成）而不是买个锯齿波振荡器：
 * 因为这个站讲的就是「波形 = 正弦的叠加」。让学生听到的和看到的
 * 是同一件事，比任何解释都有说服力。
 */
export const startVoice = async (opts: {
  freq: number;
  amplitudes: ArrayLike<number>;
  /** 每个振荡器的波形，默认正弦 */
  type?: OscillatorType;
}): Promise<Voice> => {
  const c = await getAudioContext();
  const out = await getMaster();
  const n = opts.amplitudes.length;

  const mix = c.createGain();
  mix.gain.value = 1;
  mix.connect(out);

  const oscs: OscillatorNode[] = [];
  const gains: GainNode[] = [];

  for (let k = 0; k < n; k++) {
    const amp = opts.amplitudes[k] ?? 0;
    const osc = c.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.value = opts.freq * (k + 1);

    const g = c.createGain();
    g.gain.value = amp;

    osc.connect(g);
    g.connect(mix);
    osc.start();
    oscs.push(osc);
    gains.push(g);
  }

  // 淡入 20ms，避免起音时的咔哒声
  mix.gain.setValueAtTime(0, c.currentTime);
  mix.gain.linearRampToValueAtTime(1, c.currentTime + 0.02);

  return {
    setAmplitudes(amps) {
      for (let k = 0; k < gains.length; k++) {
        const target = amps[k] ?? 0;
        gains[k].gain.setTargetAtTime(target, c.currentTime, 0.015);
      }
    },
    setFrequency(f) {
      for (let k = 0; k < oscs.length; k++) {
        oscs[k].frequency.setTargetAtTime(f * (k + 1), c.currentTime, 0.02);
      }
    },
    stop() {
      const t = c.currentTime;
      mix.gain.cancelScheduledValues(t);
      mix.gain.setValueAtTime(mix.gain.value, t);
      mix.gain.linearRampToValueAtTime(0, t + 0.06);
      for (const o of oscs) o.stop(t + 0.08);
      setTimeout(() => mix.disconnect(), 200);
    },
  };
};

/**
 * 短促的一声（用于点击试听）。
 * 返回 Promise，在声音结束时 resolve——方便做「听三个音」这种序列播放。
 */
export const playBlip = async (opts: {
  freq: number;
  amplitudes: ArrayLike<number>;
  duration?: number;
}): Promise<void> => {
  const c = await getAudioContext();
  const out = await getMaster();
  const dur = opts.duration ?? 0.45;

  const mix = c.createGain();
  mix.gain.value = 0;
  mix.connect(out);

  const oscs: OscillatorNode[] = [];
  for (let k = 0; k < opts.amplitudes.length; k++) {
    const amp = opts.amplitudes[k] ?? 0;
    if (amp === 0) continue;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = opts.freq * (k + 1);
    const g = c.createGain();
    g.gain.value = amp;
    osc.connect(g);
    g.connect(mix);
    osc.start();
    osc.stop(c.currentTime + dur + 0.05);
    oscs.push(osc);
  }

  const t = c.currentTime;
  // 正弦形的起落包络，比线性淡入淡出听起来自然
  mix.gain.setValueAtTime(0, t);
  mix.gain.linearRampToValueAtTime(1, t + 0.015);
  mix.gain.setValueAtTime(1, t + dur * 0.55);
  mix.gain.linearRampToValueAtTime(0, t + dur);

  await new Promise<void>((resolve) => setTimeout(resolve, dur * 1000 + 40));
  mix.disconnect();
};

/**
 * 播放一段「和弦」：同时响几个不同基频的音。
 * 音乐比喻那一屏用它——三个音一起响，但频谱上清清楚楚是六根柱子。
 */
export const playChord = async (opts: {
  freqs: number[];
  duration?: number;
  gain?: number;
}): Promise<void> => {
  const c = await getAudioContext();
  const out = await getMaster();
  const dur = opts.duration ?? 1.1;
  const t0 = c.currentTime;

  const mix = c.createGain();
  mix.gain.value = opts.gain ?? 0.55;
  mix.connect(out);

  for (const f of opts.freqs) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    osc.connect(mix);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  mix.gain.setValueAtTime(0, t0);
  mix.gain.linearRampToValueAtTime(opts.gain ?? 0.55, t0 + 0.02);
  mix.gain.setValueAtTime(opts.gain ?? 0.55, t0 + dur * 0.6);
  mix.gain.linearRampToValueAtTime(0, t0 + dur);

  await new Promise<void>((resolve) => setTimeout(resolve, dur * 1000 + 60));
  mix.disconnect();
};

/** 常见音名 → 频率（十二平均律，A4 = 440Hz） */
export const noteFreq = (semitonesFromA4: number): number => 440 * Math.pow(2, semitonesFromA4 / 12);

/**
 * 播放一段任意波形数组。
 *
 * 第 3 课要让人「听出」卷积：同一句话，干声和湿声的区别
 * 不是参数表上的一行，是耳朵立刻能分辨的东西。
 * 预录 wav 做不到（h 要能随时改），所以必须现算现放。
 *
 * samplesPerSecond 决定这段数组代表多长的时间。
 * 取值不用真的采样率（44100），因为这里只是播放一段形状——
 * 用 8000 就能表示 1 秒内足够细的变化，而数组长度小得多。
 */
/**
 * 正在播的片段，用于「停」按钮统一掐断。
 *
 * 第 4 课的耳朵演示有个特殊要求：用户可以一边播一边拖采样率，
 * 所以必须能「立刻停」。没有这条通路时，播放中的按钮会一直灰着，
 * 学生只能刷新页面。
 */
const activeSamples = new Set<() => void>();

/** 掐断所有正在播的 playSamples */
export const stopAllSamples = (): void => {
  for (const kill of Array.from(activeSamples)) kill();
  activeSamples.clear();
};

/**
 * AudioBuffer 的采样率有下限（Chrome 是 3000Hz，规范上限 384000）。
 * 第 4 课要把采样率拖到 1000 去看混叠，直接把它当缓冲采样率会抛
 * NotSupportedError —— 按钮从此卡死：放不出来，也停不下来。
 * 所以统一按这个固定速率建缓冲，再把样本按时间线性插值拉上去。
 */
const PLAYBACK_RATE = 48000;

export const playSamples = async (opts: {
  samples: ArrayLike<number>;
  samplesPerSecond?: number;
  gain?: number;
}): Promise<void> => {
  const c = await getAudioContext();
  const out = await getMaster();
  const sps = opts.samplesPerSecond ?? 8000;
  const n = opts.samples.length;
  if (n === 0 || !(sps > 0)) return;

  // 时长由「样本数 / 原始速率」决定，与回放缓冲的采样率无关。
  // 补台阶（线性插值）只是为了满足声卡的下限，音高和时长都不变。
  const dur = n / sps;
  const len = Math.max(1, Math.round(dur * PLAYBACK_RATE));
  const buf = c.createBuffer(1, len, PLAYBACK_RATE);
  const ch = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const pos = (i * sps) / PLAYBACK_RATE;
    const i0 = Math.floor(pos);
    const a = i0 < n ? opts.samples[i0] : 0;
    const b = i0 + 1 < n ? opts.samples[i0 + 1] : a;
    const v = a + (b - a) * (pos - i0);
    ch[i] = v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }
  // 归一化到 0.9，免得不同 h 的绝对幅度差别太大（听起来像音量在跳）
  const norm = peak > 0 ? 0.9 / peak : 1;

  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  src.connect(g);
  g.connect(out);

  // 头尾淡入淡出，防止爆音。时长很短时按 20% 收窄，别把整段吃光。
  const t = c.currentTime;
  const fade = Math.min(0.008, dur * 0.2);
  const level = (opts.gain ?? 1) * norm;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + fade);
  g.gain.setValueAtTime(level, t + Math.max(fade, dur - fade));
  g.gain.linearRampToValueAtTime(0, t + dur);

  src.start(t);

  let stopped = false;
  const kill = (): void => {
    if (stopped) return;
    stopped = true;
    try {
      src.stop();
    } catch {
      /* 已经自然播完，忽略 */
    }
    src.disconnect();
    g.disconnect();
    activeSamples.delete(kill);
  };
  activeSamples.add(kill);

  await new Promise<void>((resolve) => setTimeout(resolve, dur * 1000 + 40));
  kill();
};

/** 纯律三和弦：根音 + 大三度 + 纯五度，比值 4:5:6，听起来最"干净" */
export const justMajorTriad = (root: number): number[] => [root, root * 1.25, root * 1.5];

/** 释放全局音频资源（页面卸载时调用） */
export const closeAudio = (): void => {
  if (master) {
    master.disconnect();
    master = null;
  }
  if (limiter) {
    limiter.disconnect();
    limiter = null;
  }
  if (ctx) {
    void ctx.close();
    ctx = null;
  }
};
