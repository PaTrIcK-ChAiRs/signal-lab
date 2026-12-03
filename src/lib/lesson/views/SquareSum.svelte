<script lang="ts">
  /**
   * 方波叠加视图 —— 第 2 课的主角。
   *
   * 交互设计要点：
   *  - 只有两个旋钮（N 与「显示谐波」），符合蓝图的一条硬约束；
   *  - N 增大时目标方波保持不动，学生看到的是「逼近」而不是「变形」；
   *  - 频谱柱与波形共用同一组系数，避免「图和数据对不上」。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { squarePartialSum, square, squareCoefficient } from '$core/signals.ts';

  /** 采样点数。2048 才能在 N=199 时把 Gibbs 的尖刺采出来（尖刺宽度约 1/N 个周期）。 */
  const N_SAMPLES = 2048;

  let harmonics = $state(11);
  let showTarget = $state(true);
  let showBars = $state(true);

  /**
   * 把波形整体转动 1/4 个周期。
   *
   * 数学上这是"换一个时间窗口"，不改任何结论；但原始采样里两次跳变
   * 分别落在 i=0 与 i=N/2，前者正好在画面边缘会被裁掉——
   * 而左边缘被裁掉的那次跳变，恰恰是学生第一眼看到的地方。
   * 转完之后两次跳变都在画面内部。
   */
  const rotate = (x: Float64Array, by: number): Float64Array => {
    const n = x.length;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = x[(i + by) % n];
    return out;
  };

  const SHIFT = N_SAMPLES / 4;

  // 只取奇次谐波：偶次系数为 0
  const partial = $derived(rotate(squarePartialSum(N_SAMPLES, harmonics), SHIFT));
  const target = $derived(rotate(square(N_SAMPLES, 0.5), SHIFT));

  /** 频谱柱：只显示前 31 次，避免柱子挤成一团 */
  const barCount = 31;
  const spectrum = $derived.by(() => {
    const arr = new Float64Array(barCount);
    for (let k = 1; k < barCount; k++) {
      arr[k] = Math.abs(squareCoefficient(k));
    }
    return arr;
  });

  const peak = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < partial.length; i++) m = Math.max(m, Math.abs(partial[i]));
    return m;
  });
</script>

<div class="square-view">
  <Plot
    height={300}
    yMin={-1.45}
    yMax={1.45}
    yTicks={4}
    xLabel="时间 t（一个周期）"
    yLabel="x(t)"
    series={[
      ...(showTarget
        ? [{ data: target, color: '#5a6b85', width: 1.6, glow: false, dash: [4, 5] }]
        : []),
      { data: partial, color: '#4dd2ff', width: 2.2 },
    ]}
  />

  <div class="controls">
    <Slider
      label="谐波项数 N"
      bind:value={harmonics}
      min={1}
      max={199}
      step={2}
      ticks={[
        { v: 1, label: '1' },
        { v: 11, label: '11' },
        { v: 51, label: '51' },
        { v: 199, label: '199' },
      ]}
    />

    <div class="toggles">
      <label>
        <input type="checkbox" bind:checked={showTarget} />
        <span>显示理想方波</span>
      </label>
      <label>
        <input type="checkbox" bind:checked={showBars} />
        <span>显示频谱</span>
      </label>
    </div>
  </div>

  <div class="readout">
    <span class="metric">
      <span class="k">当前峰值</span>
      <span class="v mono">{peak.toFixed(4)}</span>
    </span>
    <span class="metric">
      <span class="k">理论极限</span>
      <span class="v mono">1.1790</span>
    </span>
    <span class="hint">
      过冲是 1 + 0.08949 × 2，注意跳变幅度是 2 —— 这是最容易算错的地方
    </span>
  </div>

  {#if showBars}
    <Plot
      height={150}
      yMin={0}
      yMax={1.35}
      yTicks={2}
      xLabel="谐波次数 k（偶次全为零）"
      yLabel="|cₖ|"
      formatY={(v) => v.toFixed(1)}
      series={[{ data: spectrum, kind: 'bars', color: '#ffd166', glow: false }]}
    />
  {/if}
</div>

<style>
  .square-view {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 4px 2px;
  }

  .toggles {
    display: flex;
    gap: 20px;
    flex-wrap: wrap;
  }

  .toggles label {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 15px;
    color: var(--fg-dim);
    cursor: pointer;
  }

  .toggles input {
    accent-color: var(--a1);
    width: 14px;
    height: 14px;
    cursor: pointer;
  }

  .readout {
    display: flex;
    align-items: baseline;
    gap: 18px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border-left: 2px solid var(--a1-24);
    background: var(--a1-08);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .metric {
    display: flex;
    align-items: baseline;
    gap: 7px;
    white-space: nowrap;
  }

  .metric .k {
    font-size: 14px;
    color: var(--fg-mute);
  }

  .metric .v {
    font-size: 16px;
    color: var(--a1);
  }

  .hint {
    font-size: 14px;
    color: var(--fg-mute);
    flex: 1 1 100%;
    line-height: 1.65;
  }
</style>
