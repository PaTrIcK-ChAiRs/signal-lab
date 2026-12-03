<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import {
    biquad,
    impulseResponse,
    stepResponse,
    polesZeros,
    resonanceOf,
    type BiquadKind
  } from '$core/filters.ts';

  /**
   * 振铃：把滤波器当成一口钟敲一下。
   *
   * 上面的频响曲线只说了「各个频率被放大多少」，但那是一条**稳态**的说法——
   * 意思是「一个纯音持续灌进去很久之后，输出会稳定成什么样」。
   * 可现实里的信号从来不是从无穷远就开始的：它有个开头。
   * 开头那一下，滤波器还没进入稳态，它在「晃」。
   *
   * 所以这一屏看的是同一件事的另一个面：给一个瞬间的脉冲（上），
   * 或者给一个突然从 0 跳到 1 的台阶（下），看滤波器怎么反应。
   * Q 越高，晃得越久、冲过头越多。
   *
   * 这和第二章那个 Gibbs 是同一件事：都是「频带被切掉一块」的代价。
   * 只不过 Gibbs 是矩形窗（频带被切得整整齐齐），
   * 这里的 Q 是让频带在边缘上鼓了个包。
   */

  const FS = 48000;
  const N = 900; // 900 样本 ≈ 18.75ms：够看清 1200Hz 的十几个周期
  const VIEW_W = 620;

  const KINDS: { id: BiquadKind; label: string }[] = [
    { id: 'lowpass', label: '低通' },
    { id: 'highpass', label: '高通' },
    { id: 'bandpass', label: '带通' }
  ];

  let kind = $state<BiquadKind>('lowpass');
  let f0 = $state(1200);
  let qVal = $state(0.707);

  const filt = $derived(biquad(kind, FS, f0, qVal));
  const imp = $derived(impulseResponse(filt, N));
  const step = $derived(stepResponse(filt, N));
  const pz = $derived(polesZeros(filt.b, filt.a));
  const res = $derived(resonanceOf(pz.poles));

  /** 时间轴（毫秒）——用毫秒而不是样本号，读者不用换算 */
  const tx = $derived.by(() => {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) out[i] = (i / FS) * 1000;
    return out;
  });

  /** 过冲：阶跃响应最大值的超出比例 */
  const overshoot = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < N; i++) if (step[i] > m) m = step[i];
    return Math.max(0, (m - 1) * 100);
  });

  /** 振铃持续到什么时候：最后一点还能看到 ±2% 起伏的时间 */
  const ringMs = $derived.by(() => {
    let last = 0;
    for (let i = 0; i < N; i += 1) {
      if (Math.abs(step[i] - 1) > 0.02) last = i;
    }
    return (last / FS) * 1000;
  });

  const impLim = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(imp[i]));
    return Math.max(1e-3, m * 1.15);
  });

  const stepLim = $derived.by(() => {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < N; i++) {
      if (step[i] < lo) lo = step[i];
      if (step[i] > hi) hi = step[i];
    }
    return { lo: Math.min(-0.15, lo * 1.18), hi: Math.max(1.15, hi * 1.18) };
  });

  const setKind = (k: BiquadKind) => {
    kind = k;
  };
</script>

<div class="root">
  <div class="chips">
    {#each KINDS as k (k.id)}
      <button type="button" class="chip" class:on={kind === k.id} onclick={() => setKind(k.id)}
        >{k.label}</button
      >
    {/each}
  </div>

  <div class="cap">敲一下（冲激响应）：滤波器像一口钟，敲完自己会响</div>
  <Plot
    height={168}
    xMin={0}
    xMax={(N / FS) * 1000}
    xTicks={4}
    yTicks={3}
    yMin={-impLim}
    yMax={impLim}
    xLabel="毫秒"
    yLabel="h(t)"
    pad={{ l: 48, r: 14, t: 12, b: 36 }}
    formatX={(v) => v.toFixed(1)}
    formatY={(v) => v.toFixed(2)}
    series={[{ data: imp, x: tx, color: '#4dd2ff', width: 2.1 }]} />

  <div class="cap">突然打开开关（阶跃响应）：多冲过头一点、多晃几下</div>
  <Plot
    height={168}
    xMin={0}
    xMax={(N / FS) * 1000}
    xTicks={4}
    yTicks={3}
    yMin={stepLim.lo}
    yMax={stepLim.hi}
    xLabel="毫秒"
    yLabel="y(t)"
    pad={{ l: 48, r: 14, t: 12, b: 36 }}
    formatX={(v) => v.toFixed(1)}
    formatY={(v) => v.toFixed(2)}
    series={[
      { data: step, x: tx, color: '#ff6ec7', width: 2.1 },
      { data: new Float64Array(N).fill(1), x: tx, color: '#5a6b85', width: 1.2, dash: [5, 5], glow: false }
    ]} />

  <div class="knobs">
    <Slider
      label="Q（谐振有多尖）"
      bind:value={qVal}
      min={0.5}
      max={20}
      step={0.05}
      format={(v) => v.toFixed(2)}
      ticks={[
        { v: 0.707, label: '不谐振' },
        { v: 4, label: '明显' },
        { v: 12, label: '很尖' }
      ]} />
    <Slider
      label="截止 / 中心频率"
      bind:value={f0}
      min={300}
      max={3000}
      step={10}
      format={(v) => `${v} Hz`} />
  </div>

  <div class="facts">
    <div class="f">
      <span class="k">阶跃冲过头</span>
      <span class="v" class:warn={overshoot > 5}>{overshoot.toFixed(1)}%</span>
    </div>
    <div class="f">
      <span class="k">晃了多久（±2% 内）</span>
      <span class="v" class:warn={ringMs > 4}>{ringMs.toFixed(2)} ms</span>
    </div>
    <div class="f">
      <span class="k">极点半径 r</span>
      <span class="v">{res.radius.toFixed(3)}</span>
    </div>
    <div class="f">
      <span class="k">极点离圆多近</span>
      <span class="v dim">{(1 - res.radius).toExponential(1)}</span>
    </div>
  </div>

  <p class="note">
    灰虚线是「理想情况下应该停在 1」。Q 拉到 4 以上时，粉色曲线会冲过这条线再从上面绕回来——
    多冲出去的那部分不是 bug，是滤波器的极点在单位圆里绕着圈还没停下来。
    <strong>极点越贴近单位圆，晃得越久</strong>，下一章会专门讲这件事。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    max-width: 620px;
    margin: 0 auto;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 2px;
  }
  .chip {
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--fg-dim);
    font: inherit;
    font-size: 14.5px;
    padding: 6px 14px;
    border-radius: 999px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .chip:hover {
    border-color: var(--a1);
    color: var(--fg);
  }
  .chip.on {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }
  .cap {
    font-size: 13.5px;
    color: var(--fg-mute);
    padding-left: 2px;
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
    gap: 20px;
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
  .v.dim {
    color: var(--fg-dim);
    font-size: 14.5px;
  }
  .v.warn {
    color: var(--a2);
    text-shadow: 0 0 10px rgba(255, 110, 199, 0.4);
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
  @media (max-width: 560px) {
    .knobs {
      grid-template-columns: 1fr;
    }
  }
</style>
