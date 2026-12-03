<script lang="ts">
  /**
   * 那个翻转到底为什么存在。
   *
   * 这是第 3 课唯一一个「学生以为自己懂了、其实没懂」的地方。
   * 教材写 "flip, shift, multiply, sum"，四个动词并列，
   * 于是大家以为「翻转」是一条规定，考试时记住就行。
   *
   * 但把话说破以后它其实很朴素：**同一个窗口，h 是正着读还是倒着读。**
   *  - 倒着读 = 卷积（公式里那个 n−k 已经替你翻了）
   *  - 正着读 = 相关（很多人凭直觉画出来的那个错东西）
   *
   * 这一屏把两者并排放，窗口跨度完全相同，只有 h 的读法相反，
   * 输出立刻变成镜像 —— 差别肉眼可见，不用讲道理。
   *
   * 关键设计：h 必须**不对称**。对称的 h 翻不翻转结果一样，
   * 这个演示就废了（这也是为什么很多人一辈子没发现自己在算相关）。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import type { Series } from '$ui/plot-types.ts';

  const N_X = 26;
  const N_H = 5;

  /**
   * 刻意不对称，而且峰值**偏在左边**（下标 1）。
   * 峰值放中间的话，反转数组后峰值还在原位，两个结果会被巧合地对齐，
   * 这一屏要展示的差别就藏起来了 —— 第一版就是这么踩的。
   */
  const H: readonly number[] = [0.1, 0.9, 0.5, 0.3, 0.15];

  const x = (() => {
    const a = new Float64Array(N_X);
    a[5] = 0.8;
    a[11] = 1;
    a[16] = 0.6;
    a[21] = 0.35;
    return a;
  })();

  const outLen = N_X + N_H - 1;

  /**
   * 初值 17 是**试出来的**：这一刻卷积窗口正好压住 x[16] 的峰，而相关窗口压的是它的尾巴，
   * 两边读数差 3 倍。初值 13 时两者碰巧都是 0.5000，一进页面就看不见差别。
   */
  let n = $state(17);
  const maxN = outLen - 1;

  /**
   * 两种读法，窗口跨度完全一样：都盖住 [n−4, n]。
   *   卷积：位置 k 取 h[n − k]  —— 左端是 h 的最后一项
   *   相关：位置 k 取 h[k − (n−4)] —— 左端是 h 的第一项
   */
  const convAt = (k: number) => {
    const j = n - k;
    return j >= 0 && j < N_H ? H[j] : NaN;
  };
  const corrAt = (k: number) => {
    const j = k - (n - (N_H - 1));
    return j >= 0 && j < N_H ? H[j] : NaN;
  };

  const yConv = $derived.by(() => {
    const a = new Float64Array(outLen);
    for (let m = 0; m < outLen; m++) {
      let s = 0;
      for (let j = 0; j < N_H; j++) if (m - j >= 0 && m - j < N_X) s += x[m - j] * H[j];
      a[m] = s;
    }
    return a;
  });

  const yCorr = $derived.by(() => {
    const a = new Float64Array(outLen);
    for (let m = 0; m < outLen; m++) {
      let s = 0;
      for (let j = 0; j < N_H; j++) {
        const i = m - (N_H - 1) + j;
        if (i >= 0 && i < N_X) s += x[i] * H[j];
      }
      a[m] = s;
    }
    return a;
  });

  const xSeries = [{ data: x, x: Array.from({ length: N_X }, (_, i) => i), color: '#4dd2ff', width: 1.4, kind: 'bars' as const, alpha: 0.55 }];

  const buildWindow = (reader: (k: number) => number, color: string) =>
    Array.from({ length: outLen }, (_, k) => {
      const v = reader(k);
      return { data: [v], x: [k], color, width: 1, kind: 'bars' as const, alpha: 0.95 };
    });

  const convSeries = $derived([
    ...xSeries,
    { data: Array.from({ length: outLen }, (_, k) => convAt(k)), x: Array.from({ length: outLen }, (_, k) => k), color: '#ff6ec7', kind: 'bars' as const, alpha: 0.9 },
  ]);

  const corrSeries = $derived([
    ...xSeries,
    { data: Array.from({ length: outLen }, (_, k) => corrAt(k)), x: Array.from({ length: outLen }, (_, k) => k), color: '#a78bfa', kind: 'bars' as const, alpha: 0.9 },
  ]);

  /** h 的每个柱子上标它自己的下标，这是全图的关键 */
  const idxAxis = Array.from({ length: outLen }, (_, i) => i);

  const yIdx = Array.from({ length: outLen }, (_, i) => i);
  const convOutSeries = $derived([
    { data: Array.from(yConv).map((v, i) => (i <= n ? v : NaN)), x: yIdx, color: '#3ddc97', width: 2.4 },
  ]);
  const corrOutSeries = $derived([
    { data: Array.from(yCorr).map((v, i) => (i <= n ? v : NaN)), x: yIdx, color: '#a78bfa', width: 2.4, dash: [5, 4] },
  ]);

  // 这两个必须跟着 n 走：`same` 比的是「此刻」那一格，n 一动就得重算。
  // 写成普通 const 只会捕获初始值，拖滑块时判语会说上一格的话（Svelte 也会警告）。
  const yMax = $derived(Math.max(...yConv, ...yCorr) * 1.25);
  const same = $derived(Math.abs(yConv[n] - yCorr[n]) < 1e-9);

  /** 整条曲线是否完全相同 —— 只有 h 完全对称时才会发生 */
  const identical = $derived(Array.from(yConv).every((v, i) => Math.abs(v - yCorr[i]) < 1e-9));

  const verdict = $derived(
    identical
      ? '两条曲线完全重合 —— 因为这条 h 左右对称，翻不翻都一样'
      : same
        ? '这一刻只是碰巧相等，拖动滑块看别的时刻'
        : '两个结果不一样，而且整个形状是镜像的'
  );

  void buildWindow;
  void idxAxis;
</script>

<div class="flip">
  <p class="lead">
    两张图里的 <b>h 内容一模一样</b>，窗口盖住的位置也一模一样。
    唯一的差别：<span class="hl">h 是从哪一头开始读的</span>。
  </p>

  <div class="pair">
    <div class="half">
      <div class="cap"><b>倒着读 = 卷积</b>（教材的写法）</div>
      <Plot series={convSeries} height={132} xMin={0} xMax={outLen} yMin={0} yMax={1.05} yTicks={2} xTicks={0} pad={{ l: 34, r: 10, t: 10, b: 8 }} />
      <div class="note">窗口里从左到右是 <span class="mono">h₄ h₃ h₂ h₁ h₀</span> —— 倒着。</div>
    </div>
    <div class="half">
      <div class="cap"><b>正着读 = 相关</b>（凭直觉容易画成的那个）</div>
      <Plot series={corrSeries} height={132} xMin={0} xMax={outLen} yMin={0} yMax={1.05} yTicks={2} xTicks={0} pad={{ l: 34, r: 10, t: 10, b: 8 }} />
      <div class="note">窗口里从左到右是 <span class="mono">h₀ h₁ h₂ h₃ h₄</span> —— 正着。</div>
    </div>
  </div>

  <Slider label="输出算到哪一刻" bind:value={n} min={0} max={maxN} step={1} format={(v) => `n = ${v}`} />

  <div class="outs">
    <div class="ocol">
      <div class="ocap">卷积的结果</div>
      <Plot series={convOutSeries} height={120} xMin={0} xMax={outLen} yMin={0} yMax={yMax} yTicks={2} xTicks={0} pad={{ l: 34, r: 10, t: 10, b: 8 }} />
    </div>
    <div class="ocol">
      <div class="ocap">相关的结果</div>
      <Plot series={corrOutSeries} height={120} xMin={0} xMax={outLen} yMin={0} yMax={yMax} yTicks={2} xTicks={4} xLabel="时刻 n" pad={{ l: 34, r: 10, t: 10, b: 26 }} />
    </div>
  </div>

  <div class="readout">
    <span class="mono good">y[{n}] = {yConv[n].toFixed(4)}</span>
    <span class="mono bad">r[{n}] = {yCorr[n].toFixed(4)}</span>
    <span class="verdict">{verdict}</span>
  </div>

  <p class="punch">
    <b>卷积里那个「翻转」不是一个额外动作，是公式里 <span class="mono">n−k</span> 的那个负号。</b>
    它在说：h 的<em>时间</em>是被倒着量的。因为 h 描述的是「过去对现在的影响」——
    越久远的过去，下标越靠后，而屏幕上的时间从左往右走，于是它自然就倒过来了。
    <br /><br />
    把 h 先在纸上倒着抄一遍，公式就成了顺读的版本；不抄，就得在滑动时手动翻。
    两种做法算出来的东西完全一样，只是一个是「写」的活，一个是「读」的活。
  </p>
</div>

<style>
  .flip { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .lead { margin: 0; font-size: 14.5px; line-height: 1.8; color: var(--fg-dim); }
  .hl { color: var(--a3); }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .outs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  @media (max-width: 720px) { .pair, .outs { grid-template-columns: minmax(0, 1fr); } }
  .half, .ocol {
    border: 1px solid var(--line-soft); border-radius: var(--radius-sm);
    background: rgba(13, 20, 36, 0.4); padding: 2px 2px 6px;
  }
  .cap, .ocap { font-size: 13.5px; line-height: 1.6; color: var(--fg-dim); padding: 6px 12px 2px; }
  .cap b, .ocap b { color: var(--fg); font-weight: 600; }
  .ocap { color: var(--fg-mute); font-size: 13px; }
  .note { font-size: 13px; line-height: 1.6; color: var(--fg-mute); padding: 3px 12px 0; }
  .mono { font-family: var(--font-mono); font-size: 14px; }
  .readout { display: flex; flex-wrap: wrap; align-items: baseline; gap: 14px; }
  .good { color: var(--ok); font-size: 15px; }
  .bad { color: #a78bfa; font-size: 15px; }
  .verdict { font-size: 13.5px; color: var(--fg-mute); flex: 1; min-width: 200px; }
  .punch {
    margin: 2px 0 0; font-size: 14.5px; line-height: 1.9; color: var(--fg-dim);
    padding-top: 9px; border-top: 1px solid var(--line-soft);
  }
  .punch b { color: var(--fg); font-weight: 600; }
  .punch em { color: var(--a3); font-style: normal; }
</style>
