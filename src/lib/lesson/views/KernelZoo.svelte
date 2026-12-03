<script lang="ts">
  /**
   * 换一个 h，就是另一件事。
   *
   * 这一屏要建立的直觉是：卷积不是一个"知识点"，是一个**动词**。
   * 手抖、浴室、磨砂玻璃、平均——它们不是四件事，是同一件事的四次。
   *
   * 所以这里不换操作，只换指纹 h。四张卡片共用一个输入、一个操作、一套画法，
   * 差别只有 h 和它造成的结果。学生看第二遍就会开始自己预测结果。
   *
   * 声音是可选的：只有"浴室回声"那张适合听（其余是视觉现象，硬要听只是噪音）。
   */
  import Plot from '$ui/Plot.svelte';
  import type { Series } from '$ui/plot-types.ts';
  import { conv } from '$core/conv.ts';
  import {
    gaussKernel,
    echoKernel,
    rectKernel,
    expKernel,
    unitPeak,
  } from '$core/kernels.ts';
  import { playSamples } from '$core/audio.ts';

  const N = 120;

  /**
   * 输入：一段亮度剖面（左边是"照片"里的竖条），同时在右下角画成一条波形。
   * 选竖条而不是正弦，因为"模糊之后还认得出是几条"这件事只有竖条能表达。
   */
  const input = (() => {
    const x = new Float64Array(N);
    const bars = [
      { at: 18, w: 3, v: 1 },
      { at: 34, w: 2, v: 0.55 },
      { at: 52, w: 4, v: 0.9 },
      { at: 78, w: 2, v: 0.4 },
      { at: 96, w: 3, v: 0.75 },
    ];
    for (const b of bars) {
      for (let i = 0; i < b.w; i++) if (b.at + i < N) x[b.at + i] = b.v;
    }
    return x;
  })();

  type Preset = {
    id: string;
    name: string;
    /** 一件日常的事，一句话 */
    story: string;
    kernel: () => Float64Array;
    /** 结果的一句话解读 */
    result: string;
    color: string;
    /** 是否适合听 */
    audible?: boolean;
  };

  const PRESETS: Preset[] = [
    {
      id: 'shake',
      name: '手抖拍的照片',
      story: '快门开着的 1/30 秒里，相机往右挪了一点',
      kernel: () => gaussKernel(13, 4.2),
      result: '每一条竖线都被抹成一个小包。抹开的宽度 = 手抖的幅度。',
      color: '#4dd2ff',
    },
    {
      id: 'frost',
      name: '隔着磨砂玻璃',
      story: '玻璃上的颗粒把每个光点散成一小片',
      kernel: () => rectKernel(11),
      result: '矩形核让每根线变成一个平顶的方块——边缘硬，但位置全糊了。',
      color: '#a78bfa',
    },
    {
      id: 'echo',
      name: '在浴室里喊一声',
      story: '声音在墙上撞几次才散掉',
      kernel: () => echoKernel(70, [
        { delay: 9, gain: 0.55 },
        { delay: 22, gain: 0.34 },
        { delay: 38, gain: 0.2 },
        { delay: 57, gain: 0.11 },
      ]),
      result: '每根线都复制出四个越来越淡的影子，拖在右边。',
      color: '#ff6ec7',
      audible: true,
    },
    {
      id: 'rc',
      name: 'RC 电路的响应',
      story: '电容充电要时间，放电也要时间',
      kernel: () => expKernel(40, 9),
      result: '每根线右边拖一条指数尾巴——这就是「拖尾」这个词的来源。',
      color: '#3ddc97',
    },
  ];

  let picked = $state(0);
  const preset = $derived(PRESETS[picked]);

  /**
   * 卷积用的 h 与"画的" h 必须分开。
   *
   * 卷积那边要 unitSum（总和为 1，才不会把整体亮度改掉）；
   * 但画图那边必须 unitPeak（峰值为 1），否则 gaussKernel(13, 4.2) 的峰值只有 0.1 左右，
   * 画出来就是贴着零点的一条直线，看起来像"系统什么都没做"。
   *
   * 第一版就是直接用卷积核画的，截图里指纹那张图整条压成一根线，
   * 学生完全看不出它是个高斯包 —— 这是"归一化语义"导致的显示 bug，不是数据错。
   */
  const h = $derived(preset.kernel());
  const hDraw = $derived(unitPeak(h));
  const out = $derived(conv(input, h));

  const hx = $derived(Array.from({ length: hDraw.length }, (_, i) => i));
  const xIdx = $derived(Array.from({ length: N }, (_, i) => i));

  const seriesIn = $derived.by((): Series[] => [
    { data: input, x: xIdx, color: '#4dd2ff', width: 1.4, kind: 'bars', alpha: 0.85 },
  ]);

  const seriesH = $derived.by((): Series[] => [
    { data: hDraw, x: hx, color: '#ffd166', width: 2, area: true },
  ]);

  const seriesOut = $derived.by((): Series[] => [
    { data: out, x: Array.from({ length: out.length }, (_, i) => i), color: preset.color, width: 2.2 },
  ]);

  let playing = $state(false);
  const hear = async () => {
    if (playing) return;
    playing = true;
    try {
      // 干声先放一遍，湿声再放一遍——差别必须由耳朵比出来
      await playSamples({ samples: input, samplesPerSecond: 1600, gain: 0.5 });
      await new Promise((r) => setTimeout(r, 220));
      await playSamples({ samples: out, samplesPerSecond: 1600, gain: 0.5 });
    } finally {
      playing = false;
    }
  };

  const peakOut = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < out.length; i++) if (out[i] > m) m = out[i];
    return m;
  });
</script>

<div class="zoo">
  <div class="tabs">
    {#each PRESETS as p, i (p.id)}
      <button class:on={picked === i} onclick={() => (picked = i)}>
        <span class="nm">{p.name}</span>
      </button>
    {/each}
  </div>

  <p class="story">{preset.story}</p>

  <div class="lane">
    <div class="cap">输入：一列亮度条（把它想成照片里的一排窗框）</div>
    <Plot
      series={seriesIn}
      height={92}
      xMin={0}
      xMax={N}
      yMin={0}
      yMax={1.15}
      yTicks={1}
      xTicks={0}
      pad={{ l: 38, r: 12, t: 10, b: 8 }}
    />
  </div>

  <div class="lane">
    <div class="cap">系统指纹 h：这件事在时域上的样子</div>
    <Plot
      series={seriesH}
      height={84}
      xMin={0}
      xMax={Math.max(12, hDraw.length)}
      yMin={0}
      yMax={1.1}
      yTicks={1}
      xTicks={0}
      pad={{ l: 38, r: 12, t: 10, b: 8 }}
    />
  </div>

  <div class="lane">
    <div class="cap">输出：卷完之后</div>
    <Plot
      series={seriesOut}
      height={110}
      xMin={0}
      xMax={out.length}
      yMin={0}
      yMax={peakOut * 1.12}
      yTicks={2}
      xTicks={4}
      xLabel="位置"
      pad={{ l: 38, r: 12, t: 10, b: 26 }}
    />
  </div>

  <p class="result">{preset.result}</p>

  {#if preset.audible}
    <div class="listen">
      <button onclick={hear} disabled={playing}>{playing ? '正在播放…' : '▶ 先听干声，再听湿声'}</button>
      <span class="lhint">同一串点击，同一个操作，只是 h 里多了几个回声——耳朵比眼睛更早听出来。</span>
    </div>
  {/if}

  <p class="punch">
    四张卡片共用同一个输入、同一个操作。变的只有 <b>h</b>。
    所以「卷积是什么」这个问题的正确答案不是一条公式，而是：
    <span class="hl">给我系统的指纹，我就能算出它对任何输入做了什么。</span>
  </p>
</div>

<style>
  .zoo {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }

  .tabs button {
    font: inherit;
    font-size: 14px;
    padding: 6px 13px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-dim);
    cursor: pointer;
    transition: all 0.15s;
  }

  .tabs button:hover {
    border-color: var(--a1-24);
    color: var(--fg);
  }

  .tabs button.on {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }

  .story {
    margin: 2px 0 4px;
    font-size: 14.5px;
    line-height: 1.7;
    color: var(--fg-dim);
    font-style: italic;
  }

  .lane {
    border: 1px solid var(--line-soft);
    border-radius: var(--radius-sm);
    background: rgba(13, 20, 36, 0.4);
    padding: 2px 2px 0;
  }

  .cap {
    font-size: 13px;
    color: var(--fg-mute);
    padding: 5px 12px 0;
  }

  .result {
    margin: 4px 0 0;
    font-size: 14px;
    line-height: 1.75;
    color: var(--fg-dim);
  }

  .listen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 2px;
  }

  .listen button {
    font: inherit;
    font-size: 14.5px;
    padding: 7px 16px;
    border-radius: 999px;
    border: 1px solid var(--a1);
    background: var(--a1-08);
    color: var(--a1);
    cursor: pointer;
  }

  .listen button:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .lhint {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--fg-mute);
    flex: 1;
    min-width: 200px;
  }

  .punch {
    margin: 6px 0 0;
    font-size: 14.5px;
    line-height: 1.85;
    color: var(--fg-dim);
    padding-top: 8px;
    border-top: 1px solid var(--line-soft);
  }

  .punch b {
    color: var(--fg);
    font-weight: 600;
  }

  .hl {
    color: var(--a3);
  }
</style>
