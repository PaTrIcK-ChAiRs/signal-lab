<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import {
    biquad,
    knockSystem,
    measureFrequencyResponse,
    pulseSpectrum,
    responseAt,
    logSpaced
  } from '$core/filters.ts';

  /**
   * 测量频率特性：现实里没有人把 b/a 递给你。
   *
   * ── 为什么要有这一屏 ──
   * 前面每一屏的 |H| 都是「算出来」的：给定系数，代进 e^{-jω} 就有答案。
   * 可真正拿一台设备在手，你并不知道里面那几个电容电阻的准确值，
   * 甚至不知道它是几阶的。能做的只有一件事：**打进去一个已知的信号，
   * 看它回应什么**。
   *
   * 钱学森《工程控制论》3.5 节把这件事讲得很直白：想确定频率特性，
   * 可以一次一个频率地扫，也可以「同时激起所有的频率」。
   * 后者更省事，而理想冲量恰好就是「所有频率等量齐发」的那种信号。
   * 冲量做不出来，就用一个足够窄的矩形脉冲去近似它。
   *
   * ── 这一屏要让人看见的 ──
   * 脉冲越宽，它能「问」到的高频就越少，测出来的曲线在高频段就越低。
   * 而且这个偏低不是随机的偏差：**它对每条频率曲线都是同一个量**，
   * 就是脉冲自己的频谱 —— 在 dB 图上，误差是可以直接看出来的那一条灰线。
   * 所以「测不准」不是仪器的罪，是激励信号本身的带宽不够。
   */

  const FS = 48000;
  const N = 4096; // 85ms：给频域足够的频率分辨率（fs/N ≈ 11.7Hz）
  const VIEW_W = 660;

  let pulseMs = $state(0.1);
  let fc = $state(1000);

  const filt = $derived(biquad('lowpass', FS, fc, 0.707));
  const knock = $derived(knockSystem(filt, FS, pulseMs, N));

  /**
   * 时域窗口跟着截止频率走。
   *
   * 原来写死 10ms，而 1kHz 低通的冲激响应在 1ms 左右就衰减完了——
   * 图上有 90% 是一片平的零，脉冲也被挤成一条看不见的竖线。
   * 这个系统的衰减时间常数是 1/(ζω₀) ≈ 0.225/f_c 秒，取六个时间常数：
   * 曲线冲上去、绕一圈、基本落回零线，正好一屏装下。
   */
  const timeMs = $derived(Math.min(20, Math.max(0.4, 1400 / fc)));

  /**
   * 测出来的频响。
   *
   * 注意传进去的是 knock.output（对脉冲的响应），不是理想冲激响应。
   * 这一屏全部的说服力就来自这个区别：算真值用 responseAt，测近似值
   * 用 knock.output —— 两条曲线在高频处分岔，那不是 bug，是物理。
   */
  const FREQS = logSpaced(60, 12000, 240);
  const measured = $derived(measureFrequencyResponse(knock.output, FS, FREQS));
  const truth = $derived.by(() => {
    const mag = new Float64Array(FREQS.length);
    for (let i = 0; i < FREQS.length; i++) {
      mag[i] = responseAt(filt.b, filt.a, (2 * Math.PI * FREQS[i]) / FS).mag;
    }
    return mag;
  });
  const pulseSpec = $derived(pulseSpectrum(FREQS, pulseMs, FS));

  /** dB 化：真值、测得值、以及「脉冲自己让掉了多少」 */
  const toDb = (x: number) => (x > 1e-12 ? 20 * Math.log10(x) : -120);
  const truthDb = $derived.by(() => Float64Array.from(truth, toDb));
  const measuredDb = $derived.by(() => Float64Array.from(measured.mag, toDb));
  const pulseDb = $derived.by(() => Float64Array.from(pulseSpec, toDb));

  /**
   * 脉冲的 −3dB 带宽：|sin(x)/x| = 0.707 的解 x ≈ 1.3916，换算成频率是
   *   0.443 / τ
   * 这个数就是「用这个脉冲能测到多高」的工程答案。
   */
  const probeHz = $derived(442.9 / pulseMs);

  const timeSeries = $derived.by(() => {
    const xs: number[] = [];
    const inp: number[] = [];
    const out: number[] = [];
    // 输出归一化到它自己的峰值：不归一化的话 1/width 的增益会让曲线高度
    // 随脉冲宽度剧烈变化，看起来像「响应变了」，其实只是幅度标尺在动。
    let peak = 0;
    for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(knock.output[i]));
    const k = peak > 0 ? 1 / peak : 1;
    for (let i = 0; i < N; i++) {
      const ms = knock.t[i];
      if (ms > timeMs) break;
      xs.push(ms);
      // 脉冲的高度是「示意高度」，不是真实幅度：它的真实幅度是 1/width，
      // 跟响应根本不在一个量级上（窄脉冲时能差 300 倍）。画图的目的只是
      // 让人看见「这里打了一下」，所以固定成一个常数高度。
      inp.push(i < knock.width ? 0.55 : 0);
      out.push(knock.output[i] * k);
    }
    return { xs, inp, out };
  });

  const freqSeries = $derived([
    {
      data: pulseDb,
      x: FREQS,
      color: '#5a6b85',
      width: 1.3,
      dash: [4, 4],
      glow: false,
      alpha: 0.9
    },
    { data: truthDb, x: FREQS, color: '#4dd2ff', width: 2.2 },
    { data: measuredDb, x: FREQS, color: '#ff6ec7', width: 1.8, dash: [5, 4], glow: false }
  ]);

  const markers = $derived([
    {
      x: probeHz,
      y: -60,
      color: '#ffd166',
      label: '这个脉冲问到这里为止',
      vertical: true,
      labelAlign: 'right' as const
    }
  ]);

  const axisPad = { l: 52, r: 18, t: 16, b: 38 };
</script>

<div class="mz">
  <div class="pair">
    <figure>
      <figcaption class="cap">敲一下，看它怎么回话</figcaption>
      <Plot
        height={150}
        series={[
          { data: timeSeries.inp, x: timeSeries.xs, color: '#8b9ab3', width: 1.6, glow: false },
          { data: timeSeries.out, x: timeSeries.xs, color: '#ff6ec7', width: 2.1 }
        ]}
        yMin={-1.15}
        yMax={1.15}
        yTicks={2}
        xTicks={4}
        vGrid
        xLabel="毫秒"
        yLabel="幅度"
        pad={axisPad}
        formatX={(v) => (v < 1 ? v.toFixed(2) : v.toFixed(1))}
        formatY={(v) => v.toFixed(1)}
      />
      <p class="hint">
        灰色那段窄条是打进去的脉冲（它的高度是示意值，真实幅度是 1/宽度，
        和响应差着两个数量级，照实画会看不见）。粉色是系统对它的回答。
      </p>
    </figure>

    <figure>
      <figcaption class="cap">把这段回答换算成频率特性</figcaption>
      <Plot
        height={150}
        series={freqSeries}
        markers={markers}
        yMin={-60}
        yMax={3}
        yTicks={3}
        xTicks={4}
        vGrid
        xLabel="频率（Hz）"
        yLabel="dB"
        pad={axisPad}
        formatX={(v) => (v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0))}
        formatY={(v) => v.toFixed(0)}
      />
      <p class="hint">
        青色是这台系统真正的频率特性；粉色虚线是从上面那段回答里算出来的。
        灰色虚线是脉冲自己——它掉到哪儿，粉线就跟着掉到哪儿。
      </p>
    </figure>
  </div>

  <div class="knobs">
    <Slider
      label="脉冲宽度 τ（越窄 ≈ 越接近理想冲量）"
      bind:value={pulseMs}
      min={0.02}
      max={0.6}
      step={0.005}
      unit="ms"
      format={(v) => v.toFixed(3)}
      ticks={[
        { v: 0.05, label: '0.05' },
        { v: 0.15, label: '0.15' },
        { v: 0.4, label: '0.4' }
      ]}
    />
    <Slider
      label="这台系统的截止频率"
      bind:value={fc}
      min={300}
      max={4000}
      step={10}
      unit="Hz"
      format={(v) => v.toFixed(0)}
      ticks={[
        { v: 500, label: '500' },
        { v: 1500, label: '1.5k' },
        { v: 3000, label: '3k' }
      ]}
    />
  </div>

  <div class="facts">
    <div class="f">
      <span class="k">脉冲实际宽度</span>
      <span class="v">{knock.width} 个采样点</span>
    </div>
    <div class="f">
      <span class="k">这个脉冲能问多高（−3dB）</span>
      <span class="v">{probeHz >= 1000 ? (probeHz / 1000).toFixed(1) + ' kHz' : probeHz.toFixed(0) + ' Hz'}</span>
    </div>
    <div class="f">
      <span class="k">1000 Hz 处测得</span>
      <span class="v">{toDb(measured.mag[FREQS.findIndex((f) => f >= 1000)]).toFixed(1)} dB</span>
    </div>
    <div class="f">
      <span class="k">1000 Hz 处真值</span>
      <span class="v">{toDb(truth[FREQS.findIndex((f) => f >= 1000)]).toFixed(1)} dB</span>
    </div>
  </div>

  <p class="note">
    把 τ 拖到 0.5 ms，再看 1000 Hz 那里两格读数差了多少——那时候脉冲自己已经掉了 4 dB 多，
    测出来的曲线就跟着往下塌。<strong>「测不准」不是仪器的错，是你用来提问的那个信号带宽不够。</strong>
  </p>
</div>

<style>
  .mz {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
  }
  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
  }
  figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .cap {
    font-size: 14px;
    color: var(--fg-dim);
    letter-spacing: 0.02em;
  }
  .hint {
    font-size: 13px;
    line-height: 1.7;
    color: var(--fg-mute);
    margin: 0;
    padding: 0 2px;
  }
  .knobs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-top: 4px;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 22px;
    padding: 4px 0;
  }
  .f {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .k {
    font-size: 13px;
    color: var(--fg-mute);
  }
  .v {
    font-family: var(--font-mono);
    font-size: 16px;
    color: var(--a1);
  }
  .note {
    font-size: 14px;
    line-height: 1.78;
    color: var(--fg-mute);
    margin: 0;
  }
  .note :global(strong) {
    color: var(--fg-dim);
    font-weight: 600;
    box-shadow: inset 0 -1px 0 0 rgba(77, 210, 255, 0.42);
  }
  @media (max-width: 860px) {
    .pair {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 560px) {
    .knobs {
      grid-template-columns: 1fr;
    }
  }
</style>
