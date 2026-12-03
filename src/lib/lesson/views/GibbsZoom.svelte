<script lang="ts">
  /**
   * Gibbs 放大镜 —— 第 2 课「那个甩不掉的尖刺」那一屏。
   *
   * 为什么单独做一个视图：正课里那张全周期波形图看不清过冲，
   * 因为过冲区域又窄又挤。而 Gibbs 的全部说服力都在「放大之后」——
   * 你得让人亲手把 N 从 1 拖到 199，亲眼看到：
   *   尖刺的高度几乎不变，宽度越来越窄。
   * 这一屏如果画不出来，整课最重要的论点就落空了。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { squarePartialSum, GIBBS_PEAK } from '$core/signals.ts';

  const N = 4000;
  /** 只看跳变附近 ±0.06 个周期 */
  const HALF = 0.06;

  let k = $state(21);

  const xs = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = -HALF + (2 * HALF * i) / (N - 1);
    return a;
  });

  /** squarePartialSum 的横轴是 [0,1)，所以直接把 t 平移到跳变处（t=1 ≡ t=0） */
  const sum = $derived.by(() => {
    const full = squarePartialSum(N, k, 1);
    // 期望的 t 值范围是 [-HALF, HALF]，对应 1-HALF..1 与 0..HALF
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let t = xs[i];
      if (t < 0) t += 1;
      const j = Math.round(t * (N - 1));
      a[i] = full[Math.min(N - 1, Math.max(0, j))];
    }
    return a;
  });

  /** 理想方波：跳变在 t=0，从 -1 跳到 +1 */
  const ideal = $derived.by(() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) a[i] = xs[i] < 0 ? -1 : 1;
    return a;
  });

  /** 实测峰值：这一屏的核心读数 */
  const peakInfo = $derived.by(() => {
    let m = -Infinity;
    let at = 0;
    for (let i = 0; i < N; i++) if (sum[i] > m) { m = sum[i]; at = xs[i]; }
    return { m, at };
  });

  const excess = $derived(((peakInfo.m - 1) / 2) * 100); // 相对跳变量 2 的百分比
</script>

<div class="gibbs">
  <Plot
    height={220}
    yMin={-1.42}
    yMax={1.42}
    yTicks={4}
    xTicks={4}
    /*
     * 必须显式给 xMin——Plot 默认 xMin=0，而这里横轴是 -0.06..+0.06，
     * 不给的话左半边被整段裁掉，跳变点会被顶到画面最左边，
     * 「冲过头再绕回来」的形状就完全看不见了（踩过）。
     */
    xMin={-HALF}
    xMax={HALF}
    xLabel="时间（放大了 12 倍，只看跳变前后）"
    formatX={(v) => (Math.abs(v) < 1e-9 ? '跳变点' : v.toFixed(2))}
    formatY={(v) => v.toFixed(1)}
    series={[
      { data: ideal, x: xs, color: '#5a6b85', width: 1.3, glow: false, dash: [4, 5], kind: 'step' },
      { data: sum, x: xs, color: '#4dd2ff', width: 2.2 },
    ]}
    markers={[{ x: peakInfo.at, y: peakInfo.m, color: '#ff6ec7', label: '最高点' }]}
  />

  <Slider
    label="谐波项数 N"
    bind:value={k}
    min={1}
    max={199}
    step={2}
    ticks={[
      { v: 1, label: '1' },
      { v: 21, label: '21' },
      { v: 99, label: '99' },
      { v: 199, label: '199' },
    ]}
  />

  <div class="stats">
    <div class="stat">
      <span class="k">实测峰值</span>
      <span class="v mono" class:hot={peakInfo.m > 1.15}>{peakInfo.m.toFixed(4)}</span>
    </div>
    <div class="stat">
      <span class="k">过冲（相对跳变幅度 2）</span>
      <span class="v mono" class:hot={excess > 8}>{excess.toFixed(2)}%</span>
    </div>
    <div class="stat">
      <span class="k">理论极限</span>
      <span class="v mono dim2">{GIBBS_PEAK.toFixed(4)}</span>
    </div>
  </div>

  <p class="verdict">
    把 N 从 1 拖到 199：<strong>过冲的高度纹丝不动</strong>，只是越挤越窄。
    这不是程序没算对，是数学本身不允许。
  </p>
</div>

<style>
  .gibbs {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .stats {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .stat {
    flex: 1 1 130px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(15, 23, 42, 0.5);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .stat .k {
    font-size: 12px;
    color: var(--fg-mute);
    letter-spacing: 0.02em;
  }

  .stat .v {
    font-size: 18px;
    color: var(--fg-dim);
  }

  .stat .v.hot {
    color: var(--a2);
    text-shadow: 0 0 10px color-mix(in srgb, var(--a2) 45%, transparent);
  }

  .stat .v.dim2 {
    color: var(--fg-mute);
  }

  .verdict {
    margin: 0;
    font-size: 14px;
    line-height: 1.8;
    color: var(--fg-dim);
    padding-left: 10px;
    border-left: 2px solid var(--a2);
  }

  .verdict strong {
    color: var(--a2);
    font-weight: 600;
  }
</style>
