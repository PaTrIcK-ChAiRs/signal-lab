<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { biquad, responseAt } from '$core/filters.ts';
  import { fft, fftOf } from '$core/fft.ts';
  import { square } from '$core/signals.ts';

  /**
   * 相位不是附赠品。
   *
   * 大部分教程讲到这里就停了：画一条 |H|，说「这条线以下被衰减」，
   * 然后默认相位不重要。这一屏专门反驳这个默认。
   *
   * 做法：拿一个方波，先做 FFT，然后拿同一个低通的幅度谱去乘它，得到两份结果——
   *   甲（粉）：连真实相位一起乘 —— 这是真实电路会做的事
   *   乙（紫）：把相位全部清零，只留幅度 —— 这是「只想看衰减」时假想的做法
   *
   * 两边的幅度谱一模一样，波形却不一样。差异就是相位。
   *
   * ── 为什么只画边沿附近一小段 ──
   * 第一版画的是完整的四个周期。问题是：整个差异只有几十个采样点的错位，
   * 摊在四周期里连十分之一格都不到，学生盯着看只会觉得「这两条线不是一样吗」。
   * 所以横轴改成「离边沿多少个采样点」，只截取 ±80 点。
   * 现在紫线提前起跳的那一小段，占了大半格，一眼就能看见。
   */
  const N = 512;
  const PERIODS = 4;
  const FS = 8000; // 这个视图只用来看形状，采样率取 8k 让方波周期好看

  // 初值刻意选 300 而不是 900：900 时截止频率高于方波大部分谐波，
  // 相位只把整段挪一点点，两条线几乎重合，学生看不出这一屏在说什么。
  let fc = $state(300);

  const src = $derived(square(N, 0.5));
  const filt = $derived(biquad('lowpass', FS, fc, 0.707));

  /** 逐 bin 算 H，然后做两个版本的逆变换 */
  const out = $derived.by(() => {
    const xr = new Float64Array(N);
    const xi = new Float64Array(N);
    for (let i = 0; i < N; i++) xr[i] = src[i];
    const X = fftOf(xr, xi);

    const ar = new Float64Array(N);
    const ai = new Float64Array(N);
    const br = new Float64Array(N);
    const bi = new Float64Array(N);

    for (let k = 0; k < N; k++) {
      const omega = (2 * Math.PI * k) / N;
      const { mag, phase } = responseAt(filt.b, filt.a, omega);
      const c = Math.cos(phase);
      const s = Math.sin(phase);
      // 甲：真实 H（幅度 × 相位）
      ar[k] = X.re[k] * mag * c - X.im[k] * mag * s;
      ai[k] = X.re[k] * mag * s + X.im[k] * mag * c;
      // 乙：只用幅度（相位归零）
      br[k] = X.re[k] * mag;
      bi[k] = X.im[k] * mag;
    }
    fft(ar, ai, true);
    fft(br, bi, true);

    // 各自归一化到峰值，让两条曲线可以直接比形状
    let peakA = 0;
    let peakB = 0;
    for (let i = 0; i < N; i++) {
      peakA = Math.max(peakA, Math.abs(ar[i]));
      peakB = Math.max(peakB, Math.abs(br[i]));
    }
    const ga = peakA > 0 ? 1 / peakA : 1;
    const gb = peakB > 0 ? 1 / peakB : 1;
    const a = new Float64Array(N);
    const b = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      a[i] = ar[i] * ga;
      b[i] = br[i] * gb;
    }
    return { a, b };
  });

  const edge = Math.floor(N / 2);

  const WIN = 80;

  /**
   * 只截边沿附近 ±WIN 点。
   *
   * 必须真的把数组切下来，不能只把 xMin/xMax 设小——Plot 不裁剪，
   * 传进去的点会一路画到画布外面去。
   */
  const slice = (x: Float64Array) => {
    const a = Math.max(0, edge - WIN);
    const b = Math.min(N, edge + WIN + 1);
    const xs = new Float64Array(b - a);
    const ys = new Float64Array(b - a);
    for (let i = a; i < b; i++) {
      xs[i - a] = i - edge;
      ys[i - a] = x[i];
    }
    return { xs, ys };
  };

  const viewSrc = $derived(slice(src));
  const viewA = $derived(slice(out.a));
  const viewB = $derived(slice(out.b));

  /**
   * 两个量从这里量出来，都是「肉眼看得见但说不清」的东西，量化之后才敢写进正文。
   *
   * 一、紫线提前量：方波要到 0 才掉，紫线在 0 左边就开始动了。
   *     拿边沿前那段平台当基准，往回找第一个「明显偏离平台」的点，差多少点就是提前量。
   *     这不是玄学，是 X 个采样点——「非因果」唯一可以被测量的样子。
   *
   * 二、粉线的过冲：真实低通的边沿被拖过去一截，会绕回来一点。
   *
   * 注意不能拿「绝对值接近 1」当判据：低通把平台压到了 0.92 左右，
   * 拿 1 当基准会在离边沿很远的地方就误判成「已经动了」。
   */
  const probe = $derived.by(() => {
    const plateau = (x: Float64Array) => {
      let s = 0;
      for (let i = edge - 100; i <= edge - 60; i++) s += x[i];
      return s / 41;
    };
    const lead = (x: Float64Array, base: number) => {
      let back = 0;
      const limit = 0.03 * Math.abs(base);
      for (let d = 1; d <= 140; d++) if (Math.abs(x[edge - d] - base) > limit) back = d;
      return back;
    };
    const baseB = plateau(out.b);
    const baseA = plateau(out.a);
    const leadZero = lead(out.b, baseB);
    let over = 0;
    for (let i = 0; i < N; i++) over = Math.max(over, out.a[i] / baseA);
    return {
      leadZero,
      leadZeroMs: (leadZero / FS) * 1000,
      over: (over - 1) * 100
    };
  });

  /** 边沿前那段平台压低了多少——用来说明「低通不只挪位置，还压了高度」 */
  const plateauDrop = $derived.by(() => {
    let s = 0;
    for (let i = edge - 100; i <= edge - 60; i++) s += out.a[i];
    return (1 - s / 41) * 100;
  });

  const marks = $derived.by(() => {
    const list = [
      {
        x: 0,
        y: 1.06,
        color: '#5a6b85',
        label: '方波在这一刻掉下去',
        vertical: true,
        labelAlign: 'left' as const
      }
    ];
    if (probe.leadZero > 1) {
      list.push({
        x: -probe.leadZero,
        // 点要落在紫线自己的曲线上，否则会孤零零悬在半空
        y: out.b[edge - probe.leadZero],
        color: '#a78bfa',
        label: '紫线从这里就开始动了',
        vertical: true,
        labelAlign: 'right' as const
      });
    }
    return list;
  });
</script>

<div class="root">
  <div class="cap">
    横轴：离边沿多少个采样点 <span class="unit">（0 = 方波掉下去的那一刻；本图只看边沿附近 ±{WIN} 点）</span>
  </div>

  <div class="cap">原来的方波（青色）——它到 0 才<strong>准时</strong>掉下去</div>
  <Plot
    height={110}
    xMin={-WIN}
    xMax={WIN}
    xTicks={4}
    yTicks={2}
    yMin={-1.2}
    yMax={1.2}
    pad={{ l: 42, r: 14, t: 10, b: 30 }}
    formatX={(v) => v.toFixed(0)}
    formatY={(v) => v.toFixed(1)}
    series={[{ data: viewSrc.ys, x: viewSrc.xs, color: '#4dd2ff', width: 1.9 }]} />

  <div class="cap">
    过同一个低通之后 · <span class="tag real">粉色：真实相位</span>
    <span class="tag zero">紫色：相位清零</span>
  </div>
  <Plot
    height={200}
    xMin={-WIN}
    xMax={WIN}
    xTicks={4}
    yTicks={2}
    yMin={-1.2}
    yMax={1.2}
    pad={{ l: 42, r: 14, t: 26, b: 30 }}
    formatX={(v) => v.toFixed(0)}
    formatY={(v) => v.toFixed(1)}
    markers={marks}
    series={[
      { data: viewA.ys, x: viewA.xs, color: '#ff6ec7', width: 2.1 },
      { data: viewB.ys, x: viewB.xs, color: '#a78bfa', width: 1.7, dash: [5, 4] }
    ]} />

  <div class="knobs">
    <Slider
      label="截止频率"
      bind:value={fc}
      min={200}
      max={3000}
      step={10}
      format={(v) => `${v} Hz`}
      ticks={[
        { v: 300, label: '很闷' },
        { v: 900, label: '中等' },
        { v: 2500, label: '很亮' }
      ]} />
  </div>

  <div class="facts">
    <div class="f">
      <span class="k">两条曲线的幅度谱</span>
      <span class="v dim">完全相同</span>
    </div>
    <div class="f bad">
      <span class="k">紫线提前起跳</span>
      <span class="v">{probe.leadZero} 点（{probe.leadZeroMs.toFixed(2)} ms）</span>
    </div>
    <div class="f good">
      <span class="k">粉线过冲</span>
      <span class="v">{probe.over.toFixed(0)}%</span>
    </div>
    <div class="f">
      <span class="k">低通把平台压低了</span>
      <span class="v dim">{plateauDrop.toFixed(0)}%</span>
    </div>
  </div>

  <p class="note">
    看两条竖线之间：紫色虚线在<strong>方波还没掉下去之前</strong>就已经开始往下弯了，
    而粉色实线在那一段纹丝不动。这就是「相位清零」做不到的原因——它要求滤波器提前知道
    即将发生的事，而电容电阻只能推迟、不能预支。
    真实电路（粉线）守规矩：先不动，到点了才掉，代价是掉过头一点（过冲
    {probe.over.toFixed(0)}%）、并且被拖慢了一截。
    把截止频率往下拉，这个差别会越来越大：<strong>幅度决定「哪些频率还在」，相位决定「它们从哪儿开始」</strong>。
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
  .cap {
    font-size: 13.5px;
    color: var(--fg-mute);
    padding-left: 2px;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .unit {
    color: var(--fg-mute);
    opacity: 0.72;
  }
  .tag {
    font-family: var(--font-mono);
    font-size: 12.5px;
    padding: 1px 6px;
    border-radius: 4px;
  }
  .tag.real {
    color: #ff6ec7;
    background: rgba(255, 110, 199, 0.1);
  }
  .tag.zero {
    color: #a78bfa;
    background: rgba(167, 139, 250, 0.1);
  }
  .knobs {
    margin-top: 2px;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    padding: 2px 0;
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
    font-size: 15.5px;
    color: var(--a3);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14.5px;
  }
  .f.bad .v {
    color: #a78bfa;
  }
  .f.good .v {
    color: #ff6ec7;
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
</style>
