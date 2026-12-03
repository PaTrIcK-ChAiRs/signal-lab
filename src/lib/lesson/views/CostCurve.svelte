<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';

  /**
   * 为什么 FFT 是"二十世纪最重要的算法之一"——把增长曲线画出来就够了。
   *
   * 这一屏是历史层的落点：1965 年 Cooley 与 Tukey 那份 8 页备忘录
   * 之所以能改写一个产业，不是因为它聪明，而是因为它把一条 2 次曲线
   * 换成了 1.02 次曲线。学生只要把滑块拖到 N=2¹⁶ 看一眼两边的数字，
   * 「复杂度」这个词就再也不是背下来的。
   *
   * 刻意画在对数纵轴上：如果画线性，N 小的时候两条线挤在一起看不出来，
   * N 大的时候 DFT 那条会顶穿画面——对数坐标是唯一能同时看见两段的画法。
   */

  /** 乘法次数：朴素 DFT = N²，FFT = (N/2)·log₂N */
  const dftCost = (n: number) => n * n;
  const fftCost = (n: number) => (n / 2) * Math.log2(n);

  let exp = $state(10);
  const n = $derived(2 ** exp);

  const xs = $state<number[]>([]);
  const ysDft: number[] = [];
  const ysFft: number[] = [];
  for (let e = 4; e <= 22; e++) {
    const m = 2 ** e;
    xs.push(e);
    ysDft.push(Math.log10(dftCost(m)));
    ysFft.push(Math.log10(fftCost(m)));
  }

  const curDft = $derived(dftCost(n));
  const curFft = $derived(fftCost(n));
  const ratio = $derived(curDft / curFft);

  /** 假设每秒一亿次乘法（2010 年代的手机），折算成时间 */
  const seconds = (ops: number) => {
    const s = ops / 1e8;
    if (s < 1e-3) return (s * 1e6).toFixed(1) + ' 微秒';
    if (s < 1) return (s * 1e3).toFixed(1) + ' 毫秒';
    if (s < 120) return s.toFixed(1) + ' 秒';
    if (s < 7200) return (s / 60).toFixed(1) + ' 分钟';
    if (s < 86400 * 2) return (s / 3600).toFixed(1) + ' 小时';
    return (s / 86400).toFixed(0) + ' 天';
  };

  const series = $derived([
    {
      data: ysDft,
      x: xs,
      kind: 'line' as const,
      color: '#ff6ec7',
      width: 2.1,
      glow: true,
    },
    {
      data: ysFft,
      x: xs,
      kind: 'line' as const,
      color: '#4dd2ff',
      width: 2.1,
      glow: true,
    },
  ]);

  const markers = $derived([
    {
      x: exp,
      y: Math.log10(curDft),
      color: '#ff6ec7',
      label: 'DFT',
    },
    {
      x: exp,
      y: Math.log10(curFft),
      color: '#4dd2ff',
      label: 'FFT',
    },
  ]);
</script>

<div class="root">
  <div class="legend">
    <span class="li"><i class="d1"></i>朴素 DFT　N² 次乘法</span>
    <span class="li"><i class="d2"></i>FFT　(N/2)·log₂N 次乘法</span>
  </div>

  <Plot
    series={series}
    markers={markers}
    height={210}
    yMin={1}
    yMax={14}
    yTicks={4}
    xTicks={4}
    vGrid
    pad={{ l: 46, r: 16, t: 16, b: 36 }}
    xLabel="点数 N（对数刻度：4 → 22 表示 2⁴ 到 2²²）"
    yLabel="log₁₀ 乘法次数"
    formatY={(v) => '10^' + v.toFixed(0)}
    formatX={(v) => '2^' + v.toFixed(0)}
  />

  <Slider
    label="点数 N"
    bind:value={exp}
    min={4}
    max={22}
    step={1}
    format={(v) => `2^${v} = ${(2 ** v).toLocaleString('en-US')}`}
    ticks={[
      { v: 10, label: '1024' },
      { v: 16, label: '65536' },
      { v: 20, label: '约 100 万' },
    ]}
  />

  <div class="facts">
    <div class="fact dft">
      <span class="k">朴素 DFT</span>
      <span class="v">{curDft.toExponential(2)}</span>
      <span class="t">{seconds(curDft)}</span>
    </div>
    <div class="fact fft">
      <span class="k">FFT</span>
      <span class="v">{curFft.toExponential(2)}</span>
      <span class="t">{seconds(curFft)}</span>
    </div>
    <div class="fact ratio">
      <span class="k">快多少倍</span>
      <span class="v">{ratio < 10 ? ratio.toFixed(1) : Math.round(ratio).toLocaleString('en-US')}×</span>
      <span class="t">同一次变换</span>
    </div>
  </div>

  <p class="verdict">
    两条线在图上都是直线——因为纵轴取了 log，而它们都是幂函数。
    斜率不同：粉的是 <b>2.0</b>，青的是 <b>≈1.02</b>。斜率就是「指数」，
    指数差一点，N 一大就天差地别。
    {#if exp >= 16}
      N = 2^{exp} 的时候差 <b>{Math.round(ratio).toLocaleString('en-US')} 倍</b>——
      这正是为什么地震勘探、医学成像、5G、WiFi 这些「每秒都要变换几百万次」的东西，
      只有等到 1965 年那份备忘录才可能出现。
    {/if}
  </p>

  <p class="note">
    时间是按「每秒一亿次乘法」粗估的，只为给你个量级感，不是精确测量。
    真实实现里还有加法、内存访问和缓存，但数量级的差距不会因为常数因子而消失。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .root :global(canvas) {
    max-width: 620px;
  }

  .legend {
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13.5px;
    color: var(--fg-dim);
  }

  i {
    width: 14px;
    height: 3px;
    border-radius: 2px;
    display: inline-block;
  }

  i.d1 {
    background: #ff6ec7;
    box-shadow: 0 0 6px #ff6ec7;
  }

  i.d2 {
    background: #4dd2ff;
    box-shadow: 0 0 6px #4dd2ff;
  }

  .facts {
    display: flex;
    gap: 9px;
    flex-wrap: wrap;
  }

  .fact {
    flex: 1 1 auto;
    min-width: 108px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.5);
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .fact.dft {
    border-left: 2px solid #ff6ec7;
  }

  .fact.fft {
    border-left: 2px solid #4dd2ff;
  }

  .fact.ratio {
    border-left: 2px solid var(--a3);
  }

  .k {
    font-size: 12.5px;
    color: var(--fg-mute);
  }

  .v {
    font-family: var(--font-mono);
    font-size: 15px;
    color: var(--fg);
  }

  .t {
    font-size: 12.5px;
    color: var(--fg-mute);
  }

  .verdict {
    margin: 0;
    font-size: 15px;
    line-height: 1.78;
    color: var(--fg-dim);
    padding: 9px 12px;
    border-left: 2px solid var(--a1);
    border-radius: 0 6px 6px 0;
    background: rgba(77, 210, 255, 0.05);
  }

  .verdict :global(b) {
    color: var(--fg);
  }

  .note {
    margin: 0;
    font-size: 13.5px;
    color: var(--fg-mute);
    line-height: 1.7;
  }
</style>
