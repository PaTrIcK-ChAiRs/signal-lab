<script lang="ts">
  /**
   * 用耳朵确认一次：混叠不是"看起来像"，是"确实就是那个音"。
   *
   * ── 这个演示怎么绕开"采样率必须 44.1kHz"的问题 ──
   * 不必用真实的高采样率。只要按 fs 生成样本，**再按同样的 fs 回放**，
   * 中间的过程和一台数字录音机完全等价：采样点在采样率下被读出来，
   * 它们之间的连续曲线从此不存在。
   *
   * 于是：真实 3000 Hz、按 4000 Hz 采、再按 4000 Hz 放，
   * 耳朵听到的就是 4000 − 3000 = 1000 Hz 的一个纯音。
   * 它不是"失真"，它听起来**干干净净**——这才是混叠最危险的地方。
   *
   * ── 为什么必须两个按钮 ──
   * 只放一个"采样后的声音"，学生会以为那是特效。
   * 必须让他亲耳听到"原来那个"和"采样后那个"是**两个完全不同的音高**，
   * 才会相信"这个信息真的没了"。
   *
   * ── 为什么按钮会变成"停" ──
   * 一段音有 0.9 秒，但学生常常想的是"我再拖一下采样率听听"。
   * 旧版在播放期间把所有按钮禁用，而且一旦播放出错就再也不解锁：
   * 音频听着停不下来，按钮也按不动。现在播放中的那个按钮变成"停"，
   * 拖任何一个滑块都会立刻掐断——改参数时不该还留着上一段声音。
   */
  import Slider from '$ui/Slider.svelte';
  import { playSamples, stopAllSamples } from '$core/audio.ts';
  import { perceivedFreq } from '$core/sample.ts';

  const FS_AUDIO = 4000;
  const DURATION = 0.9;

  let fReal = $state(3000);
  let fs = $state(4000);
  let playing = $state<'real' | 'sampled' | null>(null);

  const perceived = $derived(perceivedFreq(fReal, fs));
  const aliased = $derived(Math.abs(Math.abs(perceived) - fReal) > 1e-6);

  const makeTone = (freq: number, sps: number): Float64Array => {
    const n = Math.round(DURATION * sps);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.cos((2 * Math.PI * freq * i) / sps);
    return out;
  };

  /**
   * 两端各 30ms 淡入淡出。
   * 直接用矩形窗截断会在开头结尾各产生一下"咔"，那个咔声频率成分很宽，
   * 学生容易把咔误当成"失真"。
   * 淡出的样本数必须按**这一段自己的采样率**算：fs 只有 1000 时，
   * 按 4000 算出来的 120 个样本等于 120 ms，把整段吃掉一成还多。
   */
  const fade = (x: Float64Array, sps: number): Float64Array => {
    const n = x.length;
    const k = Math.max(1, Math.round(0.03 * sps));
    for (let i = 0; i < k && i < n; i++) {
      const w = i / k;
      x[i] *= w;
      x[n - 1 - i] *= w;
    }
    return x;
  };

  const halt = (): void => {
    stopAllSamples();
    playing = null;
  };

  const play = async (which: 'real' | 'sampled'): Promise<void> => {
    // 正在放同一段 → 这次点击的意思是"停"
    if (playing === which) {
      halt();
      return;
    }
    stopAllSamples();
    playing = which;
    try {
      if (which === 'real') {
        await playSamples({
          samples: fade(makeTone(fReal, FS_AUDIO), FS_AUDIO),
          samplesPerSecond: FS_AUDIO,
          gain: 0.5,
        });
      } else {
        /* 按 fs 采样，再按 fs 回放 —— 这就是一台采样率只有 fs 的录音机 */
        await playSamples({
          samples: fade(makeTone(perceived, fs), fs),
          samplesPerSecond: fs,
          gain: 0.5,
        });
      }
    } finally {
      // try/finally 是必须的：播放出错时也要把按钮解锁，
      // 否则学生会卡在"放不出来、又按不动"的死状态里。
      if (playing === which) playing = null;
    }
  };

  const setReal = (v: number): void => {
    fReal = v;
    halt();
  };

  const setFs = (v: number): void => {
    fs = v;
    halt();
  };
</script>

<div class="ear">
  <div class="btns">
    <button class="btn real" class:active={playing === 'real'} onclick={() => play('real')}>
      {playing === 'real' ? '■ 停（真实信号）' : `▶ 听真实信号（${fReal} Hz）`}
    </button>
    <button class="btn samp" class:active={playing === 'sampled'} onclick={() => play('sampled')}>
      {playing === 'sampled'
        ? '■ 停（采样后的）'
        : `▶ 听采样后的（${Math.abs(perceived).toFixed(0)} Hz）`}
    </button>
  </div>

  <div class="knobs">
    <Slider
      label="真实信号的音高"
      value={fReal}
      min={200}
      max={3800}
      step={10}
      unit=" Hz"
      format={(v) => `${v}`}
      ticks={[
        { v: 500, label: '500' },
        { v: 2000, label: '2000' },
        { v: 3000, label: '3000' },
        { v: 3800, label: '3800' },
      ]}
      oninput={setReal}
    />
    <Slider
      label="这台录音机的采样率 fs"
      value={fs}
      min={1000}
      max={4000}
      step={50}
      unit=" Hz"
      format={(v) => `${v}`}
      ticks={[
        { v: 1000, label: '1k' },
        { v: 2000, label: '2k' },
        { v: 4000, label: '4k' },
      ]}
      oninput={setFs}
    />
  </div>

  <div class="row">
    <span class="tag" class:bad={aliased}>
      {aliased ? `混叠：${fReal} Hz → ${Math.abs(perceived).toFixed(0)} Hz` : '没有混叠'}
    </span>
    <span class="expl">
      {#if aliased}
        两个按钮放出来的是<b>两个完全不同的音高</b>。第二个听起来一点也不脏，
        它就是一个干净的音——可它根本不是当初发出来的那个音。
        任何滤波器都救不回来，因为在采样那一刻，这两件事已经变成同一串数字了。
      {:else}
        信号最高频率低于 fs/2 = {(fs / 2).toFixed(0)} Hz，两个按钮听起来是同一个音。
        这时候采样是无损的。
      {/if}
    </span>
  </div>

  <div class="foot">
    你手机录的每一段声音、摄像头拍的每一帧画面，都在做这件事。
    工程师做的只有一件：<b>在采样之前，先用电容/电感把超过 fs/2 的东西滤掉</b>——
    这叫抗混叠滤波。它必须在采样之前，因为采样之后就没有「之前」了。
  </div>
</div>

<style>
  .ear {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .btns {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .btn {
    font: inherit;
    font-size: 14.5px;
    padding: 9px 16px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: rgba(19, 28, 49, 0.7);
    color: var(--fg-dim);
    cursor: pointer;
    transition: border-color 0.15s, color 0.15s, background 0.15s;
    font-variant-numeric: tabular-nums;
  }

  .btn:hover:not(:disabled) {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }

  .btn.samp:hover:not(:disabled) {
    border-color: var(--a2);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.08);
  }

  .btn.real.active {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-12);
  }

  .btn.samp.active {
    border-color: var(--a2);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.14);
  }

  .knobs {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 12px;
  }

  .tag {
    font-size: 14px;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--ok);
    color: var(--ok);
    background: rgba(61, 220, 151, 0.08);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .tag.bad {
    border-color: var(--a2);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.08);
  }

  .expl {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    flex: 1;
    min-width: 220px;
  }

  .expl b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  .foot {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    padding-top: 8px;
    border-top: 1px solid var(--line-soft);
  }

  .foot b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  @media (max-width: 560px) {
    .btns {
      flex-direction: column;
    }

    .row {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }
  }
</style>
