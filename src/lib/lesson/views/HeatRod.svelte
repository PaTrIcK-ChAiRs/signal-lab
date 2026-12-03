<script lang="ts">
  /**
   * 热传导视图 —— 第 2 课第 2 屏。
   *
   * 这一屏的任务只有一个：让人亲眼看见「高频先死」。
   * 所以刻意只给一个旋钮（时间 t），并且把「各模式的存活量」和
   * 「杆上的温度」放在同一屏上下对照——学生不需要理解任何公式，
   * 只要看到柱子一根根塌下去、曲线随之变平，就拿到了这一课的核心直觉。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { heatProfile, cosineCoefficients, heatAt, modeAmplitudes } from '$core/heat.ts';

  const N = 220;
  const K = 40; // 参与重建的模式数
  const BARS = 16; // 柱子只显示前 16 根，多了挤成一团

  const profile = $derived(heatProfile(N, 'blob'));
  const coeffs = $derived(cosineCoefficients(profile, K));

  /*
   * 时间上限只给到 0.04，不是随手取的：
   * 最慢的一阶模式按 e^{−π²t} 衰减，t=0.04 时只剩 e^{−0.39}≈0.68；
   * 而 k=8 那根按 e^{−64π²t} 衰减，t=0.04 时已经是 1e-11。
   * 也就是说 0..0.04 这一段刚好把「高频先死」的整个过程装进来。
   * 原来给到 0.12，滑块过了一半之后什么都不会再变，等于半个滑块是死的。
   */
  let t = $state(0.004);

  const now = $derived(heatAt(N, coeffs, t));
  const amps = $derived(modeAmplitudes(coeffs, t, BARS - 1));

  /**
   * t=0 时的各模式振幅——画成灰色底柱，黄色柱是当前值。
   * 有了这层底柱，每一根缩了多少是一眼可见的；
   * 只画当前值的话，学生只能看到「有些柱子短」，看不出「它们缩得比别人快」。
   */
  const amps0 = $derived(modeAmplitudes(coeffs, 0, BARS - 1));

  const ampsMax = $derived.by(() => {
    let m = 1e-6;
    for (let i = 0; i < amps0.length; i++) if (amps0[i] > m) m = amps0[i];
    return m;
  });

  /** 用下标当横轴（0..1 的杆长），这样图上的横轴就是真实的 x */
  const xs = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = i / (N - 1);
    return a;
  });

  const barX = $derived.by(() => {
    const a = new Float64Array(BARS);
    for (let k = 0; k < BARS; k++) a[k] = k;
    return a;
  });

  /** 当前温度起伏还有多大——用来说「还剩多少结构」 */
  const spread = $derived.by(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < now.length; i++) {
      if (now[i] < lo) lo = now[i];
      if (now[i] > hi) hi = now[i];
    }
    return hi - lo;
  });
</script>

<div class="heat-view">
  <Plot
    height={200}
    yMin={-0.05}
    yMax={1.05}
    yTicks={3}
    xTicks={2}
    formatX={(v) => (v < 0.02 ? '左端' : v > 0.98 ? '右端' : `${(v * 100).toFixed(0)}%`)}
    xLabel=「杆上的位置（两端绝热）」
    yLabel=「温度」
    series={[
      { data: profile, x: xs, color: '#5a6b85', width: 1.4, glow: false, dash: [4, 5] },
      { data: now, x: xs, color: '#ff6ec7', width: 2.4, area: true },
    ]}
  />

  <div class="caption">
    <span class="dot now"></span>当前温度
    <span class="dot init"></span>初始温度
  </div>

  <Slider
    label="时间 t"
    bind:value={t}
    min={0}
    max={0.04}
    step={0.0005}
    format={(v) => v.toFixed(4)}
    ticks={[
      { v: 0, label: '刚点火' },
      { v: 0.008, label: '0.008' },
      { v: 0.04, label: '很久以后' },
    ]}
  />

  <div class="panel">
    <div class="panel-head">
      <span>各模式的存活量</span>
      <span class="mono spread">起伏 {spread.toFixed(4)}</span>
    </div>
    <Plot
      height={140}
      yMin={0}
      yMax={ampsMax * 1.08}
      yTicks={2}
      xTicks={0}
      yLabel="|cₖ|"
      formatY={(v) => v.toFixed(2)}
      series={[
        { data: amps0, x: barX, kind: 'bars', color: '#55688f', glow: false },
        { data: amps, x: barX, kind: 'bars', color: '#ffd166', glow: false },
      ]}
    />
    <p class="axis-hint">
      灰柱是刚点火时的量，黄柱是此刻剩的量。左边 k=0 是直流（永远不衰减），往右
      k=1,2,3… 是越来越细的波。
    </p>
  </div>
</div>

<style>
  .heat-view {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .caption {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--fg-mute);
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    display: inline-block;
    margin-left: 8px;
  }

  .dot.now {
    background: var(--a2);
    box-shadow: 0 0 6px var(--a2);
  }

  .dot.init {
    background: var(--fg-mute);
  }

  .dot:first-child {
    margin-left: 0;
  }

  .panel {
    margin-top: 4px;
    padding: 12px 14px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(15, 23, 42, 0.4);
  }

  .panel-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 14px;
    color: var(--fg-dim);
    margin-bottom: 6px;
  }

  .spread {
    font-size: 14px;
    color: var(--a3);
  }

  .axis-hint {
    margin: 0;
    font-size: 13px;
    line-height: 1.65;
    color: var(--fg-mute);
  }
</style>
