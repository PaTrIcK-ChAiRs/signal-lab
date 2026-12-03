<script lang="ts">
  /**
   * 滑动重叠 —— 卷积的「慢动作」。
   *
   * 这一屏只做一件事：让「翻转、平移、重叠、求和」四个词变成四件看得见的事。
   *
   * 几个刻意的决定：
   *  1. 三张图必须同屏且列对齐。上：输入 x 和翻转后的 h 叠在一起；
   *     中：逐点乘积（就是「重叠面积」）；下：已经积累出来的输出 y。
   *     拆成三屏就失去了因果——学生要在一张图里看到一个动作的三个后果。
   *  2. h 用**矩形窗**而不是高斯/指数。矩形窗的乘积是"一段平的台阶"，
   *     「面积 = 这个值」最直观；高斯窗的乘积是钟形，"面积"要靠眼睛积分，看不出所以然。
   *     矩形的另一面是边缘不光滑（第一次进画面时会有跳变），但那是第 5 课窗函数的内容。
   *  3. 输入用**一个脉冲 + 一个方波**而不是随便一条曲线：
   *     脉冲卷矩形窗之后是矩形，学生能立刻对上「h 的形状被印出来了」；
   *     方波卷矩形窗之后边缘被削圆，对应「信号被系统磨平了」。
   *  4. 只画到 h 走完全程的一半之前……不，画完全程。但**默认位置放在中段**，
   *     一进页面就看见「重叠正在进行」，而不是一个还没开始的空图。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import type { Series } from '$ui/plot-types.ts';
  import { convFrames } from '$core/conv.ts';
  import { rectKernel, unitPeak } from '$core/kernels.ts';

  /** 输入信号的长度（时间采样点） */
  const N = 40;
  /** 矩形窗的宽度 —— 决定了"抹开"的程度，也决定了学生能看见几个采样点 */
  const K_W = 9;

  /**
   * 这里的 h 是「全 1 的矩形窗」，不是归一化过的 1/K_W。
   *
   * 这是踩过的坑：第一版用 rectKernel(K_W)（每项 1/9，总和为 1，是真正的滑动平均），
   * 结果中图那排乘积柱只有 0.11 高，在一张 ±1.3 的图里根本看不见；
   * 上图那块粉色的窗也一样，压成一条贴地的线。
   *
   * 换成峰值为 1（也就是全 1）之后：
   *   - 脉冲卷出来就是一个高 1、宽 K_W 的矩形 —— 「h 的形状原样印在输入上」这句话
   *     从"大概是这样"变成了字面意义上的真话；
   *   - 乘积柱的高度直接等于窗内 x 的值，眼睛不用换算。
   *
   * 代价是这条 h 有 K_W 倍增益（常数进去出来是 K_W 倍）。
   * 这一屏不讨论增益，所以正文里说明了"这个窗不归一化，只看形状"。
   */
  const h = unitPeak(rectKernel(K_W));

  /**
   * 两种输入：脉冲（看形状怎么被印出来）与方波（看边缘怎么被磨平）。
   * 值域都是 ±1，所以两者的输出可以直接比高度。
   */
  const makeInput = (kind: 'pulse' | 'square'): Float64Array => {
    const x = new Float64Array(N);
    if (kind === 'pulse') {
      x[10] = 1;
    } else {
      // 方波：前半段 +1，后半段 −1。周期够长，卷完之后两端都能看见
      for (let i = 0; i < N; i++) x[i] = i < 12 || (i >= 26 && i < 34) ? 1 : -1;
    }
    return x;
  };

  let kind = $state<'pulse' | 'square'>('pulse');

  const xs = $derived(makeInput(kind));
  /** 帧 i 表示 h 已经滑到下标 i，输出 y[i] 刚算完 */
  const packed = $derived(convFrames(xs, h));
  const frames = $derived(packed.frames);
  const y = $derived(packed.y);

  /** 已经产生了多少输出。初值放在「正好盖住脉冲」的位置，一进页面就看见重叠 */
  let at = $state(12);
  const maxAt = $derived(Math.max(0, frames.length - 1));

  const frame = $derived(frames[Math.min(at, maxAt)]);

  // ── 上图：x 与「翻转到当前位置的 h」──
  const seriesTop = $derived.by((): Series[] => {
    const out: Series[] = [
      { data: xs, x: Array.from({ length: N }, (_, i) => i), color: '#4dd2ff', width: 2.1, kind: 'step' },
    ];
    // 翻转后的 h：位置 i 对应 h[at - i]。画成台阶，让"矩形"这件事看得见。
    // 只在 i 落在 [at-K_W+1, at] 内有值，其余用 NaN 断开，这样它看起来是一块真的"窗户"。
    const hx: number[] = [];
    const hy: number[] = [];
    for (let i = 0; i <= maxAt + K_W; i++) {
      const j = at - i;
      const v = j >= 0 && j < K_W ? h[j] : NaN;
      hx.push(i);
      hy.push(v);
    }
    out.push({
      data: hy,
      x: hx,
      color: '#ff6ec7',
      width: 2.2,
      kind: 'step',
      alpha: 0.95,
      signedArea: false,
      area: false,
    });
    return out;
  });

  // ── 中图：逐点乘积，也就是"重叠面积"──
  /**
   * 柱子宽度必须用**数据坐标**给（`barWidth: 0.8`），不能用 Plot 的自动柱宽。
   *
   * 这是踩过的坑：Plot 的自动柱宽是「绘图区像素宽 ÷ 柱数」。
   * 中图只有 9 根乘积柱，但它们散布在 50 个时间格里，
   * 自动算出来每根柱有 50px 宽、彼此重叠，糊成一整片橙色。
   */
  const seriesMid = $derived.by((): Series[] => {
    const xsIdx: number[] = [];
    const prod: number[] = [];
    for (let m = 0; m < N; m++) {
      const j = at - m;
      if (j < 0 || j >= K_W) continue;
      xsIdx.push(m);
      prod.push(xs[m] * h[j]);
    }
    return [
      {
        data: prod,
        x: xsIdx,
        color: '#ffd166',
        width: 1.2,
        kind: 'bars',
        signedArea: true,
        barWidth: 0.78,
      },
    ];
  });

  // ── 下图：已产生的输出 ──
  const seriesBot = $derived.by((): Series[] => {
    const idx: number[] = [];
    const val: number[] = [];
    for (let i = 0; i <= maxAt; i++) {
      idx.push(i);
      // 还没算到的地方留空，让"后面的还没生成"这件事看得见
      val.push(i <= at ? y[i] : NaN);
    }
    return [{ data: val, x: idx, color: '#3ddc97', width: 2.2, kind: 'line' }];
  });

  const sumNow = $derived(frame.output);
  const xMax = $derived(maxAt + K_W);

  /**
   * 下图的纵轴必须跟着数据走，不能写死 ±1.3。
   *
   * 踩过的坑：脉冲的 y 最大是 1，但方波的是 ±K_W（=±9）——
   * 因为这条 h 是峰值归一化（全 1）而不是总和归一化，常数进去出来是 9 倍。
   * 写死 ±1.3 时方波的输出上半部分整段被裁在画面外，
   * 看起来像「波形断掉了」，而那恰恰是这一屏要展示的东西。
   *
   * 留 15% 余量，并保证下限 1.3（脉冲那种小幅度时不要把图放得过分空旷）。
   */
  const yLimit = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < y.length; i++) m = Math.max(m, Math.abs(y[i]));
    return Math.max(1.3, m * 1.15);
  });
</script>

<div class="conv">
  <div class="pick">
    <button class:on={kind === 'pulse'} onclick={() => { kind = 'pulse'; at = 12; }}>一个脉冲</button>
    <button class:on={kind === 'square'} onclick={() => { kind = 'square'; at = 12; }}>一段方波</button>
    <span class="hint">
      {kind === 'pulse'
        ? '脉冲卷上矩形窗，出来的就是一个矩形——系统的形状被原样印在了输入上。'
        : '方波卷上矩形窗，跳变处被磨圆了——信号被系统「抹平」了。'}
    </span>
  </div>

  <div class="grid">
    <div class="lane">
      <div class="cap">① 输入 x（青）与翻转后的 h（粉）</div>
      <Plot
        series={seriesTop}
        height={168}
        xMin={0}
        xMax={xMax}
        yMin={-1.3}
        yMax={1.3}
        yTicks={2}
        xTicks={0}
        pad={{ l: 40, r: 14, t: 12, b: 12 }}
      />
    </div>

    <div class="lane">
      <div class="cap">② 逐点相乘：正负各自着色，它们的和就是此刻的输出</div>
      <Plot
        series={seriesMid}
        height={132}
        xMin={0}
        xMax={xMax}
        yMin={-1.3}
        yMax={1.3}
        yTicks={2}
        xTicks={0}
        pad={{ l: 40, r: 14, t: 12, b: 12 }}
      />
    </div>

    <div class="lane">
      <div class="cap">③ 累计出来的输出 y（绿）</div>
      <Plot
        series={seriesBot}
        height={132}
        xMin={0}
        xMax={xMax}
        yMin={-yLimit}
        yMax={yLimit}
        yTicks={2}
        xTicks={4}
        xLabel="时刻 n"
        pad={{ l: 40, r: 14, t: 12, b: 30 }}
      />
    </div>
  </div>

  <Slider
    label="h 滑到第几个时刻"
    bind:value={at}
    min={0}
    max={maxAt}
    step={1}
    format={(v) => `n = ${v}`}
  />

  <div class="row">
    <span class="v mono">y[{at}] = {sumNow.toFixed(3)}</span>
    <span class="expl">
      这块乘积的面积相加，就是 y[{at}]。往右滑，h 继续走，输出继续长——
      卷积不是一次算完的，它是一格一格「长」出来的。
    </span>
  </div>
  <div class="gain">
    注意这条窗是<b>全 1</b>的（没有除以宽度），所以它把窗里的 {K_W} 个样本直接加起来：
    方波时 y 会跑到 ±{K_W}，脉冲时只有 1。<b>看形状，不要看绝对高度</b>——
    真正做滑动平均时窗要乘 1/{K_W}，那一步只改变刻度，不改变形状。
  </div>
</div>

<style>
  .conv {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
  }

  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .pick button {
    font: inherit;
    font-size: 14.5px;
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-dim);
    cursor: pointer;
    transition: all 0.15s;
  }

  .pick button:hover {
    border-color: var(--a1-24);
    color: var(--fg);
  }

  .pick button.on {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }

  .hint {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--fg-mute);
    flex: 1;
    min-width: 200px;
  }

  .grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .lane {
    border: 1px solid var(--line-soft);
    border-radius: var(--radius-sm);
    background: rgba(13, 20, 36, 0.4);
    padding: 4px 2px 0;
  }

  .cap {
    font-size: 13px;
    color: var(--fg-mute);
    padding: 5px 12px 0;
    letter-spacing: 0.01em;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 14px;
  }

  .v {
    font-size: 16px;
    color: var(--ok);
  }

  .expl {
    font-size: 13.5px;
    line-height: 1.7;
    color: var(--fg-mute);
    flex: 1;
    min-width: 220px;
  }

  .gain {
    font-size: 13.5px;
    line-height: 1.8;
    color: var(--fg-mute);
    padding: 9px 12px;
    border-left: 2px solid var(--a3);
    background: color-mix(in srgb, var(--a3) 7%, transparent);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .gain b {
    color: var(--a3);
    font-weight: 600;
  }
</style>
