<script lang="ts">
  /**
   * 采样在频域里做的事：把频谱原样复制一份又一份，间隔 fs。
   *
   * ── 这一屏是全课的解释层，不是类比层 ──
   * 前面两屏让人"看见"了混叠，但看见不等于理解。
   * 真正的机制是：采样 = 乘一个冲激串；冲激串的频谱还是冲激串。
   * 时域相乘 ⇒ 频域卷积 ⇒ 把原频谱搬到每个 k·fs 的位置各放一份。
   *
   * ── 每一份的形状为什么必须跟着 f_max 走 ──
   * 这条信号最高的成分是 f_max，所以它的频谱占满 [−f_max, f_max]，
   * 一条边正好压在 f_max 上。副本是同一块形状搬过去，最近的那一份占
   * [fs − f_max, fs + f_max]。于是「两条边贴上」这个视觉事件，
   * 恰好就是 fs = 2·f_max 这个数学条件——图和公式是同一条线。
   *
   * 早先版本给每份谱画了一个固定宽度的三角形（底宽 2.6），
   * 结果图上"贴上了"发生在 fs = 2f_max + 2.6，跟定理差一截，
   * 学生会以为自己算错了。宽度必须是 f_max 本身，不能是常数。
   *
   * ── 为什么必须用"有宽度的形状"而不是"针" ──
   * 画成一根针的话，副本来回扫过时看不出"互相压住"这件事。
   * 有宽度才看得出重叠、才看得出缝被填满。
   */
  import Slider from '$ui/Slider.svelte';
  import Plot from '$ui/Plot.svelte';
  import type { Series } from '$ui/plot-types.ts';

  /** 原始信号里最高的那根频率 */
  let fMax = $state(3.2);
  /** 采样率 */
  let fs = $state(10);
  /** 副本画几份（每边）。画到轴外的会被裁掉，不用管 */
  const COPIES = 3;
  const SAMPLES = 900;

  /**
   * 固定的横轴：动画时轴不能跟着缩放，否则看起来像整幅图在漂。
   *
   * 取 30 而不是 27：这样横轴刻度每隔 5 Hz 一根（-30, -25, … , 30），
   * 正好落在 fs = 10 的副本中心（±10、±20、±30）上，读图时能直接对着刻度数，
   * 不用在脑子里换算。
   */
  const X_MAX = 30;

  const nyquist = $derived(fs / 2);
  const safe = $derived(fMax < nyquist - 1e-9);
  /** 原始频谱的右边缘到最近副本左边缘之间的空档（负 = 已经压上） */
  const gap = $derived(fs - 2 * fMax);
  /** 最近的那一份副本，它的内边缘在哪 */
  const nearEdge = $derived(fs - fMax);

  /**
   * 一份谱的形状：中心 center，半宽 half，高 1。
   * half 就是 f_max —— 这块形状代表"信号占用的频带"。
   */
  const bandAt = (f: number, center: number, half: number): number => {
    const d = Math.abs(f - center);
    return d >= half ? 0 : 1 - d / half;
  };

  const xs = $derived.by(() => {
    const out = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) out[i] = -X_MAX + (2 * X_MAX * i) / SAMPLES;
    return out;
  });

  const total = $derived.by(() => {
    const out = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      let v = 0;
      for (let k = -COPIES; k <= COPIES; k++) v += bandAt(xs[i], k * fs, fMax);
      out[i] = v;
    }
    return out;
  });

  /** 只有 k = 0 那一份，也就是信号自己 */
  const original = $derived.by(() => {
    const out = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) out[i] = bandAt(xs[i], 0, fMax);
    return out;
  });

  /** 副本（k≠0）单独一条，用另一个颜色 */
  const copies = $derived.by(() => {
    const out = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      let v = 0;
      for (let k = -COPIES; k <= COPIES; k++) {
        if (k === 0) continue;
        v += bandAt(xs[i], k * fs, fMax);
      }
      out[i] = v;
    }
    return out;
  });

  /**
   * 「压上了」的那一块：总量 = 原始 + 副本，所以在两者都非零的地方，
   * 多出来的那一份恰好等于 min(原始, 副本)。把它单独填色，比画一条「总和曲线」干净得多。
   *
   * 为什么不用总和曲线（已经试掉三版，全被截图证伪）：
   *   v1 黄虚线画在最上 → 精确压在青色上，青色被盖住，像「青色没画」
   *   v2 黄填充画在最下 → 副本下面那半截与紫色完全重合，被彻底盖住，等于没画
   *   v3 宽光带描总和 → 总和在**每一条副本**上都不为零，于是每座紫山都被描了一圈米色边
   * 根因是同一个：总和在绝大多数位置就等于某一条分量本身，画出来只会重复别人。
   * 只有「两者都非零」的那一小块才是新信息——那不是重叠，那是**相加之后再也拆不开**。
   */
  const overlap = $derived.by(() => {
    const out = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      const o = original[i];
      const c = copies[i];
      out[i] = o > 1e-6 && c > 1e-6 ? Math.min(o, c) : NaN;
    }
    return out;
  });

  const series = $derived.by((): Series[] => [
    { data: copies, x: xs, color: '#a78bfa', width: 1.7, area: true, alpha: 0.75 },
    { data: original, x: xs, color: '#4dd2ff', width: 2.5, area: true },
    { data: overlap, x: xs, color: '#ff6ec7', width: 0, area: true, fillAlpha: 0.62 },
  ]);

  /**
   * 总和最高能到多少：副本全压上来时可以叠好几层，所以纵轴不能写死
   * （写死就会出现「高出去那一截自己也出了画面」，而那一截正是这一屏要讲的东西）。
   * 上限封 4：再高的话未混叠时的形状会被压成扁平的小丘，反而不好看。
   * 取整到 0.5 的倍数，纵轴刻度才是 0 / 0.5 / 1 / 1.5 这样整齐的数。
   */
  const totalMax = $derived.by(() => {
    let m = 0;
    for (let i = 0; i < total.length; i++) if (total[i] > m) m = total[i];
    return m;
  });

  const yMax = $derived(Math.min(4, Math.max(1.4, Math.ceil(totalMax * 1.08 * 2) / 2)));

  /**
   * 竖线：绿线是 fs/2（Nyquist），青线是原始频谱的右边缘 f_max，
   * 黄线是最近那一份副本的左边缘 fs − f_max。
   * 青线和黄线之间那段空白就是「缝」。三条线高度错开，标签才不会叠在一起。
   *
   * `vertical: true` 让每条线真的挂下来贯穿绘图区——只画一个圆点的话，
   * 「这条线以内 / 以外」这层意思读不出来，而这一屏全靠「缝在两条线之间」。
   */
  const marks = $derived([
    { x: nyquist, y: yMax * 0.97, color: '#3ddc97', label: `fs/2 = ${nyquist.toFixed(1)}`, vertical: true },
    { x: -nyquist, y: yMax * 0.97, color: '#3ddc97', vertical: true },
    { x: fMax, y: yMax * 0.86, color: '#4dd2ff', label: 'fₘₐₓ', vertical: true, labelAlign: 'right' },
    { x: -fMax, y: yMax * 0.86, color: '#4dd2ff', vertical: true },
    { x: nearEdge, y: yMax * 0.75, color: '#ffd166', label: '最近的副本', vertical: true },
    { x: -nearEdge, y: yMax * 0.75, color: '#ffd166', vertical: true },
  ]);

  /** 副本落点，写成一行让学生能拿笔核对（只列前两份） */
  const copyList = $derived(
    (() => {
      const pos: number[] = [];
      for (let k = 1; k <= 2; k++) pos.push(k * fs);
      const parts = pos.map((p) => `±${p.toFixed(1)}`);
      return parts.join('、') + (COPIES > 2 ? ' …' : '');
    })()
  );

  /* ── 让 fs 慢慢降下来：一眼看懂"混叠是怎么发生的" ── */
  let animating = $state(false);
  let animRaf = 0;
  let animFs = 18;
  let lastT = 0;

  const stopAnim = (): void => {
    if (animRaf) cancelAnimationFrame(animRaf);
    animRaf = 0;
    animating = false;
  };

  const toggleAnim = (): void => {
    if (animating) {
      stopAnim();
      return;
    }
    animating = true;
    animFs = 18;
    fs = 18;
    lastT = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      animFs -= dt * 2.4;
      if (animFs <= 4) {
        fs = 4;
        stopAnim();
        return;
      }
      // 吸附到滑块自己的步长，读数才不抖
      fs = Math.round(animFs * 2) / 2;
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
  };

  $effect(() => () => {
    if (animRaf) cancelAnimationFrame(animRaf);
  });

  /** 三个阶段，用一句话说清此刻在发生什么 */
  const stage = $derived(gap > 6 ? 0 : gap > 0 ? 1 : 2);
</script>

<div class="comb">
  <Plot
    series={series}
    markers={marks}
    height={250}
    xMin={-X_MAX}
    xMax={X_MAX}
    yMin={0}
    yMax={yMax}
    yTicks={3}
    xTicks={6}
    vGrid
    xLabel="频率（Hz）"
    yLabel="幅度"
    pad={{ l: 46, r: 18, t: 30, b: 42 }}
    formatX={(v) => v.toFixed(0)}
  />

  <div class="case">
    <div class="cell">
      <span class="k">信号占用的频带</span>
      <span class="v c1">−{fMax.toFixed(1)} … +{fMax.toFixed(1)} Hz</span>
    </div>
    <div class="cell">
      <span class="k">每份副本相隔</span>
      <span class="v c2">fs = {fs.toFixed(1)} Hz</span>
    </div>
    <div class="cell">
      <span class="k">副本中心落在</span>
      <span class="v c2">{copyList}</span>
    </div>
    <div class="cell">
      <span class="k">最近副本的内边缘</span>
      <span class="v c3">{nearEdge.toFixed(1)} Hz</span>
    </div>
    <div class="cell">
      <span class="k">两者之间的空档</span>
      <span class="v" class:good={safe} class:bad={!safe}>
        {safe ? `${gap.toFixed(1)} Hz` : `重叠 ${Math.abs(gap).toFixed(1)} Hz`}
      </span>
    </div>
  </div>

  <div class="knobs">
    <Slider
      label="信号最高频率 f_max"
      value={fMax}
      min={0.6}
      max={9}
      step={0.1}
      unit=" Hz"
      format={(v) => v.toFixed(1)}
      oninput={(v) => {
        fMax = v;
        stopAnim();
      }}
    />
    <Slider
      label="采样率 fs"
      value={fs}
      min={4}
      max={18}
      step={0.5}
      unit=" Hz"
      format={(v) => v.toFixed(1)}
      oninput={(v) => {
        fs = v;
        stopAnim();
      }}
    />
  </div>

  <div class="row">
    <button class="play" class:on={animating} onclick={toggleAnim}>
      {animating ? '■ 停' : '▶ 让 fs 慢慢降下来'}
    </button>
    <span class="tag" class:bad={!safe}>
      {#if safe}
        空档还有 {gap.toFixed(1)} Hz，切得出来
      {:else}
        已经重叠 {Math.abs(gap).toFixed(1)} Hz，切不出来了
      {/if}
    </span>
  </div>

  <div class="stage" class:bad={!safe}>
    {#if stage === 0}
      副本还离得很远。这时候就算把采样率再砍掉一半，青色那块也照样能完整切回来。
    {:else if stage === 1}
      副本已经挪到 fs/2 附近了。注意<b>黄色那根线</b>——它就是最近一份副本的边缘，
      正一步一步贴近青色。空档还在，但越来越窄。
    {:else}
      黄色那条线已经钻到青色里面了。<b>粉色就是重叠的那一块</b>：
      两份数据在这里被加成了一个数，从此再也分不开。
    {/if}
  </div>

  <div class="legend">
    <div class="item">
      <span class="dot c1"></span>
      <div>
        <b>青色：原始频谱</b>
        <span>信号自己那一份。最高的成分是 f<sub>max</sub>，所以它的边正好压在 ±f<sub>max</sub> 上。</span>
      </div>
    </div>
    <div class="item">
      <span class="dot c2"></span>
      <div>
        <b>紫色：采样生出来的副本</b>
        <span>每隔 fs 一份，无穷多份。它们不是噪声，是采样这个动作本身带来的。</span>
      </div>
    </div>
    <div class="item">
      <span class="dot c4"></span>
      <div>
        <b>黄色：离得最近的那一份的边缘（fs − f_max）</b>
        <span>副本有一大串，但只有这一份会先压上来。盯住它就够了。</span>
      </div>
    </div>
    <div class="item">
      <span class="dot c3"></span>
      <div>
        <b>粉色：重叠的那一块</b>
        <span>
          两条谱都非零的地方，就是相加之后再也拆不开的地方——粉色一出现，这一刀就切不干净了。
          空档还在时它整片消失。
        </span>
      </div>
    </div>
  </div>
</div>

<style>
  .comb {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .case {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(148px, 1fr));
    gap: 6px 14px;
    padding: 9px 12px;
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.55);
    border: 1px solid var(--line-soft);
  }

  .cell {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .cell .k {
    font-size: 12.5px;
    color: var(--fg-mute);
    line-height: 1.4;
  }

  .cell .v {
    font-size: 14px;
    font-family: var(--font-mono);
    color: var(--fg-dim);
    font-variant-numeric: tabular-nums;
    line-height: 1.5;
  }

  .cell .v.c1 {
    color: #4dd2ff;
  }

  .cell .v.c2 {
    color: #a78bfa;
  }

  .cell .v.c3 {
    color: #ffd166;
  }

  .cell .v.good {
    color: var(--ok);
  }

  .cell .v.bad {
    color: var(--a2);
  }

  .knobs {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .play {
    font: inherit;
    font-size: 14px;
    padding: 7px 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: rgba(19, 28, 49, 0.7);
    color: var(--fg-dim);
    cursor: pointer;
    transition: border-color 0.15s, color 0.15s, background 0.15s;
  }

  .play:hover {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }

  .play.on {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-12);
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

  .stage {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    padding-left: 10px;
    border-left: 2px solid var(--a3);
  }

  .stage.bad {
    border-left-color: var(--a2);
  }

  .stage b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  .legend {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 9px;
    border-top: 1px solid var(--line-soft);
  }

  .item {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 9px;
    align-items: start;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-top: 6px;
  }

  .dot.c1 {
    background: #4dd2ff;
    box-shadow: 0 0 7px #4dd2ff;
  }

  .dot.c2 {
    background: #a78bfa;
    box-shadow: 0 0 7px #a78bfa;
  }

  .dot.c3 {
    background: #ff6ec7;
    box-shadow: 0 0 7px #ff6ec7;
  }

  .dot.c4 {
    background: #ffd166;
    box-shadow: 0 0 7px #ffd166;
  }

  .item b {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--fg-dim);
    line-height: 1.6;
  }

  .item span {
    font-size: 13.5px;
    line-height: 1.7;
    color: var(--fg-mute);
  }

  @media (max-width: 560px) {
    .row {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }
  }
</style>
