<script lang="ts">
  /**
   * 海底电缆 —— 卷积的历史出生地。
   *
   * 1855 年开尔文在铺第一条跨大西洋电缆时遇到一个怪事：
   * 发报员在这头按下电键，那头收到的是「一坨」而不是一个清楚的「滴」。
   * 按得越快，收到的越像连续的嗡嗡声，根本分不出点和划。
   *
   * 这件事的本质就是卷积：电缆是一个系统，它的指纹（脉冲响应）
   * 是一个被拉长、被抹开的包。任何输入进去，出来都是「指纹」按输入的时间
   * 逐个复制、平移、叠加的结果。输入本身的时间结构被系统的时间结构给"糊"了。
   *
   * 这张图刻意做两件事：
   *  1. 脉冲间隔可调 —— 间隔够大时两个包分得开，间隔一小就并成一坨。
   *     这就是码间串扰（ISI），第 4 课采样时会再碰到它。
   *  2. 指纹本身单独画出来 —— 让学生看见"知道了指纹，就能预测任何输入的输出"。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import type { Series } from '$ui/plot-types.ts';
  import { conv } from '$core/conv.ts';
  import { cableResponse, sumOfKernel } from '$core/kernels.ts';

  /** 电缆指纹的长度 —— 够长才能看出"拖尾" */
  const IR_N = 160;
  const SENT_N = 420;

  /** 指纹：峰值到达时刻与抹开的宽窄。故意做得像开尔文那条真实电缆那样"糊" */
  let delay = $state(46);
  let sigma = $state(15);

  const ir = $derived(cableResponse(IR_N, delay, sigma));

  /** 两次按键之间的间隔（采样点） */
  let spacing = $state(56);
  /** 发了几个脉冲 */
  let count = $state(3);

  const input = $derived.by(() => {
    const x = new Float64Array(SENT_N);
    for (let k = 0; k < count; k++) {
      const at = 20 + k * spacing;
      if (at < SENT_N) x[at] = 1;
    }
    return x;
  });

  /** 实际收到的信号 = 输入 * 指纹 */
  const received = $derived(conv(input, ir));

  const irPeak = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < ir.length; i++) if (ir[i] > m) m = ir[i];
    return m;
  });

  /**
   * ③ 那张图的纵轴上限必须**按实际叠加出来的峰值**算，不能猜。
   *
   * 第一版写的是 `irPeak * (merged ? 2 : 1.15)` —— 它假设「最多两个包叠在一起」。
   * 但按键间隔拉到最小时（spacing = 8 而指纹宽 160），
   * count / sigma / delay 三个旋钮一起转，可能有七八个包同时堆在一处，
   * 叠加高度远超 2 倍，波形上半部分整段被裁在画面外。
   *
   * 所以直接扫一遍 received 取真实峰值。留 12% 余量，
   * 下限给 1.15 倍 irPeak —— 只有一次按键时曲线不该贴满整个画框。
   */
  const outPeak = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < received.length; i++) {
      const v = Math.abs(received[i]);
      if (v > m) m = v;
    }
    return Math.max(m * 1.12, irPeak * 1.15);
  });

  const seriesTop = $derived.by((): Series[] => [
    {
      data: input,
      x: Array.from({ length: input.length }, (_, i) => i),
      color: '#4dd2ff',
      width: 2,
      kind: 'bars',
    },
  ]);

  const seriesIR = $derived.by((): Series[] => [
    {
      data: ir,
      x: Array.from({ length: ir.length }, (_, i) => i),
      color: '#ffd166',
      width: 2.2,
      area: true,
    },
  ]);

  const seriesOut = $derived.by((): Series[] => [
    {
      data: received,
      x: Array.from({ length: received.length }, (_, i) => i),
      color: '#3ddc97',
      width: 2.2,
    },
  ]);

  /**
   * 判断这几个包还分不分得开：
   * 在相邻两个峰之间找最低点，如果它没掉到峰值的一半以下，就是糊在一起了。
   */
  const merged = $derived.by(() => {
    if (count < 2) return false;
    const p1 = 20 + Math.round(delay);
    const p2 = p1 + spacing;
    if (p2 >= received.length) return false;
    const peak = Math.max(received[p1], received[p2]);
    let valley = peak;
    for (let i = p1 + 2; i < p2 - 2; i++) valley = Math.min(valley, received[i]);
    return valley > peak * 0.55;
  });

  // 分隔线：把「间隔」这个量画出来，让人一眼知道在调什么
  const marks = $derived.by(() => {
    const out: { x: number; y: number; color?: string; label?: string; draggable?: boolean }[] = [];
    for (let k = 0; k < count; k++) {
      const at = 20 + k * spacing;
      out.push({ x: at, y: 1.05, color: '#4dd2ff', label: k === 0 ? '按下' : '', draggable: false });
    }
    return out;
  });
</script>

<div class="cable">
  <div class="lane">
    <div class="cap">① 这头按下电键（每个柱是一次「滴」）</div>
    <Plot
      series={seriesTop}
      markers={marks}
      height={104}
      xMin={0}
      xMax={SENT_N}
      yMin={0}
      yMax={1.35}
      yTicks={1}
      xTicks={0}
      pad={{ l: 34, r: 12, t: 14, b: 10 }}
    />
  </div>

  <div class="lane">
    <div class="cap">② 电缆的指纹：一个脉冲进去，出来是这个形状（峰值归一化后画）</div>
    <Plot
      series={seriesIR}
      height={116}
      xMin={0}
      xMax={IR_N}
      yMin={0}
      yMax={irPeak * 1.15}
      yTicks={2}
      xTicks={0}
      pad={{ l: 34, r: 12, t: 12, b: 10 }}
    />
  </div>

  <div class="lane">
    <div class="cap">③ 那头收到的：指纹按输入的节拍复制、平移、叠起来　<span class="note">纵轴随叠加高度自动缩放，看刻度</span></div>
    <Plot
      series={seriesOut}
      height={128}
      xMin={0}
      xMax={SENT_N}
      yMin={0}
      yMax={outPeak}
      yTicks={2}
      xTicks={4}
      xLabel="时间（采样点）"
      pad={{ l: 34, r: 12, t: 12, b: 28 }}
    />
  </div>

  <div class="knobs">
    <Slider label="按键间隔" bind:value={spacing} min={8} max={140} step={2} unit=" 采样点" />
    <Slider label="指纹的延迟" bind:value={delay} min={10} max={90} step={2} unit=" 采样点" />
    <Slider label="指纹的抹开程度" bind:value={sigma} min={4} max={34} step={1} unit=" 采样点" />
  </div>

  <div class="row">
    <span class="tag" class:bad={merged}>{merged ? '两个包并成了一坨' : '两个包还分得开'}</span>
    <span class="expl">
      {merged
        ? '间隔小于指纹的宽度，前一个的尾巴盖住了后一个的头——这就是码间串扰，接收端再也分不出原来是几下。'
        : '间隔比指纹宽，每个脉冲的响应各自独立。开尔文当年就是靠「放慢发报速度」解决了这个问题。'}
    </span>
  </div>

  <div class="foot">
    注意上面三张图的关系：中间那张是电缆的<b>指纹</b>（脉冲响应），
    下面是它按输入的节拍复制平移后的<span class="hl">叠加</span>。
    换个说法——只要知道指纹，任何输入的输出就都定了。
    这个「复制、平移、叠加」的操作，就是卷积。
  </div>
</div>

<style>
  .cable {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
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

  .cap .note {
    color: var(--fg-mute);
    opacity: 0.62;
  }

  .knobs {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 12px;
  }

  .tag {
    font-size: 14px;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--ok);
    color: var(--ok);
    background: rgba(61, 220, 151, 0.08);
    white-space: nowrap;
  }

  .tag.bad {
    border-color: var(--a2);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.08);
  }

  .expl {
    font-size: 13.5px;
    line-height: 1.7;
    color: var(--fg-mute);
    flex: 1;
    min-width: 220px;
  }

  .foot {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    padding-top: 4px;
    border-top: 1px solid var(--line-soft);
  }

  .foot b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  .hl {
    color: var(--a3);
  }
</style>
