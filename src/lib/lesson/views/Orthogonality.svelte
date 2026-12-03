<script lang="ts">
  /**
   * 正交性视图 —— 第 2 课「怎么把柱子量出来」那一屏的核心图。
   *
   * 要让人亲眼看见「乘一下再平均」为什么能挑出某一根柱子：
   * k 对上的时候，乘积恒正，面积堆起来；
   * k 对不上的时候，乘积正负对半，面积自己抵消掉。
   *
   * 用的是 sin 探针 × 方波：方波是奇函数，所以拿 cos 去乘会全程得零——
   * 那是另一个对称性的故事，这里先不掺进来。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { square } from '$core/signals.ts';

  const N = 1024;

  let k = $state(1);

  const xs = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = i / (N - 1);
    return a;
  });

  const wave = $derived(square(N, 0.5));
  const cosProbe = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = Math.sin(2 * Math.PI * k * xs[i]);
    return a;
  });

  /** 探针本身：要和波形画在一起，所以幅度收到 0.9，免得压住方波 */
  const probe = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = cosProbe[i] * 0.9;
    return a;
  });

  /** 逐点相乘 */
  const product = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = wave[i] * cosProbe[i];
    return a;
  });

  /** 一个周期上的平均值——这就是那一项的系数（乘 2 才是 a_k/b_k） */
  const mean = $derived.by(() => {
    let s = 0;
    for (let i = 0; i < N; i++) s += product[i];
    return s / N;
  });

  /**
   * 判「这一项到底在不在」。必须是 $derived，不能写成普通 const：
   * 普通 const 只在组件初始化时算一次，抓住的是 mean 的初始值，
   * 滑块拖到别的 k 时判词永远不更新。
   */
  const isZero = $derived(Math.abs(mean) < 0.02);
</script>

<div class="ortho">
  <Plot
    height={140}
    yMin={-1.25}
    yMax={1.25}
    yTicks={2}
    xTicks={0}
    series={[
      { data: probe, x: xs, color: '#ffd166', width: 1.3, glow: false, dash: [3, 4] },
      { data: wave, x: xs, color: '#4dd2ff', width: 2.2 },
    ]}
  />
  <p class="legend">
    <span class="k cyan"></span>方波 f(t)
    <span class="k yellow"></span>探针 sin(2πkt)
  </p>

  <Slider
    label="探针的频率 k"
    bind:value={k}
    min={1}
    max={8}
    step={1}
    format={(v) => `第 ${v} 次谐波`}
  />

  <Plot
    height={150}
    yMin={-1.15}
    yMax={1.15}
    yTicks={2}
    xTicks={0}
    series={[{ data: product, x: xs, color: '#4dd2ff', width: 1.5, signedArea: true, glow: false }]}
  />

  <div class="readout" class:zero={isZero}>
    <span class="lbl">乘积在一个周期上的平均</span>
    <span class="val mono">{mean >= 0 ? '+' : '−'}{Math.abs(mean).toFixed(4)}</span>
    <span class="verdict">
      {#if isZero}
        正负面积正好抵消 → 方波里<strong>没有</strong>这一项
      {:else}
        面积没抵消 → 方波里<strong>确实有</strong>这一项
      {/if}
    </span>
  </div>
</div>

<style>
  .ortho {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .legend {
    margin: 0;
    font-size: 13px;
    color: var(--fg-mute);
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .k {
    width: 14px;
    height: 2px;
    display: inline-block;
    border-radius: 1px;
  }

  .k.cyan {
    background: var(--a1);
  }

  .k.yellow {
    background: var(--a3);
    margin-left: 10px;
  }

  .readout {
    padding: 10px 14px;
    border-left: 2px solid var(--a1);
    background: var(--a1-08);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    font-size: 14px;
    line-height: 1.75;
    color: var(--fg-dim);
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
    transition: all 0.2s ease;
  }

  .readout.zero {
    border-left-color: var(--ok);
    background: color-mix(in srgb, var(--ok) 8%, transparent);
  }

  .lbl {
    color: var(--fg-mute);
  }

  .val {
    font-size: 16px;
    color: var(--a1);
  }

  .readout.zero .val {
    color: var(--ok);
  }

  .verdict {
    flex-basis: 100%;
    color: var(--fg-mute);
  }

  .verdict strong {
    color: var(--fg);
    font-weight: 600;
  }
</style>
