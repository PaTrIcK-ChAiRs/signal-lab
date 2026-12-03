<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { WINDOW_CATALOG, makeWindow, type WindowKind } from '$core/window.ts';
  import { windowSpectrumDb, windowTransformDb } from '$core/spectrum.ts';

  /**
   * 四种窗的对照：旁瓣压下去了，主瓣就胖起来——这是一笔没法赖掉的对冲。
   *
   * 上一屏讲过"截断不整周期就漏"，这一屏讲唯一的解药：
   * 在两端把信号**慢慢掐断**，让接缝不是一个跳变。
   *
   * 三个固定事实（可以让孩子自己数出来）：
   *   1. 矩形窗的旁瓣在 −13dB，只比主峰低二十倍——远处一根 0dB 的弱信号
   *      会被旁边一根强信号漏出来的尾巴彻底盖住；
   *   2. Hann 把旁瓣压到 −31dB，代价是主瓣宽了一倍——两个靠得近的频率分不开了；
   *   3. 越是压得狠的窗（Blackman / 平顶）主瓣越胖，没有免费的。
   */

  const TWO_PI = Math.PI * 2;
  const N = 256;
  const VIEW_W = 620;

  let kind = $state<WindowKind>('hann');
  let cycles = $state(8.5);

  const win = $derived(makeWindow(kind, N));

  const xs = $derived.by(() => {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) out[i] = Math.cos((TWO_PI * cycles * i) / N);
    return out;
  });

  const shaped = $derived.by(() => {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) out[i] = xs[i] * win[i];
    return out;
  });

  /** 未加窗的谱（灰线，用来对比"泄漏被压下去多少"） */
  const rawSpec = $derived(windowSpectrumDb('rect', N, cycles, -80).subarray(0, 41));
  const winSpec = $derived(windowSpectrumDb(kind, N, cycles, -80).subarray(0, 41));

  const info = $derived(WINDOW_CATALOG.find((w) => w.id === kind) ?? WINDOW_CATALOG[0]);

  /**
   * 实测的第一旁瓣，**必须从连续谱量**。
   *
   * 第一版这里直接喂了上面那两张图的数据（对加窗信号做 256 点 DFT），
   * 于是 Hann 量出来是 −80dB——那是 dB 地板，不是旁瓣。原因就是它下一段
   * 那句 note 说的：整数 bin 上的采样未必踩在旁瓣峰上，Hann 的旁瓣峰在这里
   * 恰好落在两根谱线之间，那一段是单调下降的，量到的"最大值"是最后的噪音。
   *
   * 改成 windowTransformDb（把窗本身补零到 8192 再 FFT）之后量到的才是真峰，
   * 和表里的标称值对得上（Hann ≈ −31.5）。
   */
  const measuredSide = $derived.by(() => {
    const dense = windowTransformDb(kind, N, 8192, -200);
    let peakIdx = 0;
    for (let i = 1; i < dense.length; i++) if (dense[i] > dense[peakIdx]) peakIdx = i;
    // 主峰在 DC（下标 0）：往右走到谱不再单调下降，之后就进入旁瓣区
    let j = peakIdx;
    while (j + 1 < dense.length && dense[j + 1] < dense[j]) j++;
    let worst = -1000;
    for (let i = j; i < Math.min(dense.length, j + 2000); i++) if (dense[i] > worst) worst = dense[i];
    return worst;
  });

  const series = $derived([
    { data: xs, kind: 'line' as const, color: '#5a6b85', width: 1.2, dash: [4, 4] },
    { data: shaped, kind: 'line' as const, color: '#4dd2ff', width: 2, glow: true },
    { data: win, kind: 'line' as const, color: '#ffd166', width: 1.5, alpha: 0.7 },
  ]);

  const specSeries = $derived([
    // 两条柱并排比较（灰=没加窗、青=加了窗）。barBase = -80 让柱子从轴底往上长，
    // 不然 dB 图上所有柱子会从 0 掉到底、看起来一样长。
    { data: rawSpec, kind: 'bars' as const, color: '#5a6b85', barWidth: 0.34, alpha: 0.65, barBase: -80 },
    { data: winSpec, kind: 'bars' as const, color: '#4dd2ff', barWidth: 0.34, alpha: 0.95, barBase: -80 },
  ]);
</script>

<div class="root">
  <div class="picker">
    {#each WINDOW_CATALOG as w (w.id)}
      <button class:on={kind === w.id} onclick={() => (kind = w.id)}>{w.name}</button>
    {/each}
  </div>

  <Slider
    label="这一段里装了几个整周期（8.5 = 故意不对齐）"
    bind:value={cycles}
    min={7}
    max={10}
    step={0.05}
    format={(v) => v.toFixed(2) + ' 周期'}
    ticks={[
      { v: 8, label: '8（对齐）' },
      { v: 8.5, label: '8.5' },
      { v: 9.5, label: '9.5' },
    ]}
  />

  <div class="pair">
    <div class="pane">
      <Plot
        series={series}
        height={160}
        yMin={-1.15}
        yMax={1.15}
        yTicks={2}
        xTicks={0}
        pad={{ l: 38, r: 12, t: 12, b: 16 }}
        formatY={(v) => v.toFixed(1)}
      />
      <p class="cap">灰虚线 = 原始信号　黄 = 窗　青 = 乘完的结果</p>
    </div>
    <div class="pane">
      <Plot
        series={specSeries}
        height={160}
        yMin={-80}
        yMax={2}
        yTicks={4}
        xTicks={4}
        vGrid
        pad={{ l: 40, r: 12, t: 12, b: 30 }}
        xLabel="bin"
        formatY={(v) => v.toFixed(0)}
        formatX={(v) => v.toFixed(0)}
      />
      <p class="cap">灰 = 没加窗　青 = 加窗后</p>
    </div>
  </div>

  <div class="facts">
    <div class="fact">
      <span class="k">主瓣宽度</span>
      <span class="v">{info.mainLobe} bin</span>
    </div>
    <div class="fact">
      <span class="k">旁瓣（标称）</span>
      <span class="v">{info.sideLobeDb} dB</span>
    </div>
    <div class="fact">
      <span class="k">这一段实测</span>
      <span class="v" class:bad={measuredSide > info.sideLobeDb + 8}>
        {measuredSide.toFixed(1)} dB
      </span>
    </div>
  </div>

  <p class="use">{info.useFor}</p>

  <p class="verdict">
    {#if kind === 'rect'}
      矩形窗 = 不加工。旁瓣只低 13dB，也就是说一个 0dB 的强信号会在旁边
      留下相当于<b>信号本身 1/20 高</b>的尾巴——那点尾巴足以把旁边一根 −20dB
      的弱信号彻底埋掉。
    {:else if kind === 'flat-top'}
      平顶窗的主瓣胖到 10 个 bin，两个相隔不远的频率会被糊成一根。
      它存在的理由只有一个：<b>测幅度最准</b>（主瓣顶上真的是平的），
      所以校准仪器用它，分辨频率不用它。
    {:else}
      {info.name}把旁瓣压到约 {info.sideLobeDb} dB，代价是主瓣从 2 个 bin 涨到
      {info.mainLobe} 个。你把「远处的干扰」压得越狠，「近处的两个峰」就越分不开——
      这笔对冲没有第三个选项，选窗就是在这两者之间表态。
    {/if}
  </p>

  <p class="note">
    第三格「实测」是从窗的<b>连续</b>频率响应上量的（把窗补零到 8192 再变换），所以它和标称值基本一致。
    如果你在图里直接读那两根柱子——读不出来：整数 bin 上的采样未必正好踩在旁瓣峰上，
    同一段谱换个周期数就能差几十 dB。左边那张图里能看的是「藏到地板下」，不是精确高度。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .picker {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }

  .picker button {
    padding: 6px 12px;
    font-size: 14.5px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-dim);
    cursor: pointer;
  }

  .picker button:hover {
    border-color: var(--a1);
    color: var(--a1);
  }

  .picker button.on {
    border-color: var(--a1);
    background: var(--a1-12);
    color: var(--a1);
  }

  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
  }

  .cap {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--fg-mute);
    text-align: center;
    line-height: 1.5;
  }

  .facts {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .fact {
    flex: 1 1 auto;
    min-width: 104px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.5);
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
    color: var(--fg);
  }

  .v.bad {
    color: var(--a2);
  }

  .use {
    margin: 0;
    font-size: 14.5px;
    color: var(--fg-dim);
    line-height: 1.7;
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

  @media (max-width: 720px) {
    .pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
