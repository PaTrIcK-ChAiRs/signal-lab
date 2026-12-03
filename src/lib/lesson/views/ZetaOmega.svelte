<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import type { Series, PlotMarker } from '$ui/plot-types.ts';
  import {
    stepResponseCT,
    impulseCT,
    timeAxisCT,
    overshootPct,
    peakTime,
    settlingTime,
    polesOf,
    dampedFreq
  } from '$core/laplace.ts';

  /**
   * ζ 与 ωₙ：二阶系统的两个旋钮。
   *
   * 上一屏给的是「一个复数极点」，这一屏要说的是：它其实只有两个自由度，
   * 而这两个自由度各自管着工程上一件能测量的事。
   *   ζ（阻尼比）管「冲不冲过头」——超调量、峰值时间都由它一个决定；
   *   ωₙ（自然频率）管「多快」——调节时间与之成反比。
   *
   * 所以读数卡不是摆设，它们是这一屏的论点本身：
   *   **超调量只跟 ζ 有关，跟 ωₙ 一点关系都没有。**
   * 验证办法就摆在滑块上：拖 ωₙ，看超调量那一格纹丝不动。
   *
   * 图分上下：上=阶跃响应（工程上真会量的东西），下=冲激响应（音色指纹）。
   * 两条都是解析解，不用数值积分——数值积分的步长误差会随 ζ 变化，
   * 学生容易把它当成物理现象。
   */

  const VIEW_W = 640;
  const N_PTS = 900;

  let zeta = $state(0.35);
  let wn = $state(10);

  const pole = $derived(polesOf(zeta, wn));
  const wd = $derived(dampedFreq(zeta, wn));

  /** 时间窗：至少盖住 3 个调节时间，也不少于 3 个振荡周期 */
  const tEnd = $derived.by(() => {
    const bySettle = settlingTime(zeta, wn) * 1.25;
    const byWave = wd > 1e-6 ? (3 * Math.PI * 2) / wd : 0;
    return Math.min(6, Math.max(0.25, Math.max(bySettle, byWave)));
  });

  const tAxis = $derived(timeAxisCT(N_PTS, tEnd / (N_PTS - 1)));
  const stepY = $derived(stepResponseCT(zeta, wn, tAxis));
  const impY = $derived(impulseCT(zeta, wn, tAxis));

  /**
   * 轴上限要对齐到「好读的格子」。
   * 直接给最大值×1.08，刻度会变成 1.41 / 0.92 / 0.42 这种读不出规律的数字，
   * 学生没法在两个 ζ 之间用眼睛比高低。1/2/2.5/5×10ⁿ 是纸上刻度的惯例。
   */
  const niceAxis = (lo0: number, hi0: number, ticks: number) => {
    const raw = Math.max(1e-9, (hi0 - lo0) / ticks);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    let s = 10 * mag;
    for (const k of [1, 2, 2.5, 5]) {
      if (raw <= k * mag + 1e-12) {
        s = k * mag;
        break;
      }
    }
    return { lo: Math.floor(lo0 / s + 1e-9) * s, hi: Math.ceil(hi0 / s - 1e-9) * s };
  };

  const stepLim = $derived.by(() => {
    let hi = 1;
    for (let i = 0; i < N_PTS; i++) if (stepY[i] > hi) hi = stepY[i];
    // 下界就是 0：二阶低通的阶跃响应从 0 起步、永不为负，留负空间只会压扁曲线
    return niceAxis(0, Math.max(1.05, hi * 1.05), 3);
  });

  const impLim = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < N_PTS; i++) {
      const a = Math.abs(impY[i]);
      if (a > m) m = a;
    }
    return niceAxis(-Math.max(0.05, m * 1.1), Math.max(0.05, m * 1.1), 2);
  });

  const os = $derived(overshootPct(zeta));
  const tp = $derived(peakTime(zeta, wn));
  const ts = $derived(settlingTime(zeta, wn));
  const damping = $derived(
    zeta < 0.9999 ? '欠阻尼：会振荡着回来' : zeta <= 1.0001 ? '临界阻尼：不振荡，最快的一次回来' : '过阻尼：慢慢挤回来'
  );

  const stepSeries: Series[] = $derived([
    {
      data: new Float64Array(N_PTS).fill(1),
      x: tAxis,
      color: '#5a6b85',
      width: 1,
      dash: [5, 5],
      alpha: 0.9
    },
    { data: stepY, x: tAxis, color: '#4dd2ff', width: 2.2, glow: true }
  ]);

  const stepMarkers: PlotMarker[] = $derived(
    tp < tEnd && Number.isFinite(tp)
      ? [{ x: tp, y: 1 + os / 100, color: '#ffd166', label: '最高点', vertical: true }]
      : []
  );

  const impSeries: Series[] = $derived([
    { data: impY, x: tAxis, color: '#ff6ec7', width: 2, glow: true, signedArea: true }
  ]);

  const fmtMs = (sec: number): string =>
    !Number.isFinite(sec) ? '——' : sec < 0.01 ? (sec * 1000).toFixed(2) + ' ms' : (sec * 1000).toFixed(0) + ' ms';
</script>

<div class="root">
  <div class="sliders">
    <Slider
      label="阻尼比 ζ（管冲不冲过头）"
      bind:value={zeta}
      min={0.05}
      max={2.2}
      step={0.01}
      ticks={[
        { v: 0.1, label: '0.1 直冲' },
        { v: 0.707, label: '0.707 常用' },
        { v: 1, label: '1 临界' },
        { v: 2, label: '2 迟钝' }
      ]}
    />
    <Slider
      label="自然频率 ωₙ（管快慢，rad/s）"
      bind:value={wn}
      min={1}
      max={40}
      step={0.5}
      ticks={[
        { v: 5, label: '5 慢' },
        { v: 10, label: '10' },
        { v: 30, label: '30 快' }
      ]}
    />
  </div>

  <Plot
    series={stepSeries}
    markers={stepMarkers}
    height={188}
    yMin={stepLim.lo}
    yMax={stepLim.hi}
    yTicks={3}
    xTicks={4}
    vGrid
    xLabel="时间（秒）"
    yLabel="y(t)"
    pad={{ l: 46, r: 16, t: 16, b: 40 }}
    formatX={(v) => v.toFixed(2)}
    formatY={(v) => v.toFixed(2)}
  />
  <p class="cap">阶跃响应：给一个「开关打开」的输入，系统往上爬。<span class="dim2">灰虚线 = 理想的 1（最终该停的地方）</span></p>

  <Plot
    series={impSeries}
    height={150}
    yMin={impLim.lo}
    yMax={impLim.hi}
    yTicks={2}
    xTicks={4}
    vGrid
    xLabel="时间（秒）"
    yLabel="h(t)"
    pad={{ l: 46, r: 16, t: 14, b: 38 }}
    formatX={(v) => v.toFixed(2)}
    formatY={(v) => v.toFixed(2)}
  />
  <p class="cap">冲激响应：敲一下就走开，看它自己怎么响。<span class="dim2">这就是上一课说的「系统的指纹」</span></p>

  <div class="facts">
    <div class="f">
      <span class="k">超调量（只由 ζ 决定）</span>
      <span class="v" class:hot={os > 10}>{os.toFixed(1)}%</span>
    </div>
    <div class="f"><span class="k">峰值时间</span><span class="v dim">{fmtMs(tp)}</span></div>
    <div class="f"><span class="k">调节时间（±2%）</span><span class="v dim">{fmtMs(ts)}</span></div>
    <div class="f"><span class="k">极点位置</span><span class="v mono">{pole.re.toFixed(1)} ± {Math.abs(pole.im).toFixed(1)}j</span></div>
    <div class="f"><span class="k">阻尼类型</span><span class="v small">{damping}</span></div>
  </div>

  <p class="hint">
    先把 ζ 从 0.1 拖到 2：<b>只有超调量和峰值时间在动，调节时间几乎不动</b>。
    再把 ωₙ 从 5 拖到 40：<b>三个时间量一起缩短，超调量一点都不变</b>。
    这就是两个旋钮的分工——一个管「冲过头多少」，一个管「多快」。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
  }
  .sliders {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .cap {
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--fg-mute);
    margin: -2px 0 2px;
  }
  .cap .dim2 {
    opacity: 0.66;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 18px 22px;
    margin-top: 2px;
  }
  .f {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .k {
    font-size: 12.5px;
    color: var(--fg-mute);
  }
  .v {
    font-family: var(--font-mono);
    font-size: 15.5px;
    color: var(--a1);
  }
  .v.mono {
    font-size: 14px;
  }
  .v.hot {
    color: var(--a3);
    text-shadow: 0 0 10px rgba(255, 209, 102, 0.5);
  }
  .v.small {
    font-family: var(--font-sans);
    font-size: 14px;
    color: var(--fg-dim);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14px;
  }
  .hint {
    font-size: 14px;
    line-height: 1.8;
    color: var(--fg-mute);
    margin: 0;
  }
  .hint :global(b) {
    color: var(--fg-dim);
    font-weight: 600;
  }
</style>
