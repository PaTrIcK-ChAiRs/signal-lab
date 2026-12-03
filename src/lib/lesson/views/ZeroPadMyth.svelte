<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { spectrumDb, zeroPad } from '$core/spectrum.ts';

  /**
   * 补零：它提高的是"采样密度"，不是"分辨能力"。
   *
   * 这是 DSP 课上最顽固的一条误解，而且它有很强的视觉支撑——
   * 补零之后曲线确实变光滑了，峰确实画得更准了，于是人自然地以为
   * "我把两个峰分开了"。其实没有：
   *
   *   分辨率的下限是 1/T，T 是**观测时长**。补零根本不改变 T，
   *   它只是把同一条连续谱采得更密——你在更细的格子里读同一个答案。
   *
   * 怎么让这件事一眼可见？
   *   · 除了"两个音叠起来的谱"（青色实线），再画出"两个音各自单独的谱"
   *     （两条细虚线）。读者会看到一个关键事实：两条虚线**一直都各自鼓着一个包**，
   *     从来没有少过。问题不是"有没有两个峰"，而是"这两个包叠起来以后中间还凹不凹"。
   *   · 间距 < 1/T 时，两条虚线几乎落在一处，加起来只剩一座山；
   *     间距 > 1/T 时，不补零也能看见两个包。
   *   于是"补零"这条滑块拖到天上，那座山也不会裂开。
   */

  const TWO_PI = Math.PI * 2;
  const BASE_N = 64;
  const VIEW_W = 620;

  /** 观测时长固定：64 个样本 @ 1 Hz = 64 秒 —— 分辨率 1/64 Hz */
  const OBS_SECONDS = 64;

  let gap = $state(0.008); // 0.51 格：分不开，起手就应该是'一座山'
  let padTo = $state(64);

  /**
   * 单位约定（这里踩过一次坑，写清楚免得再错）：
   *
   * gap 的单位是「周/样本」——和「1/T 周/样本」同一把尺子，
   * 所以两音能不能分开，直接比 gap 和 resolution。
   *
   * 但下面的 cos 里时间写成 i/BASE_N，也就是一整个窗口 = 1，频率单位变成
   * 「周/窗口」。两者差一个 BASE_N 倍：1 周/样本 = 64 周/窗口。
   * 第一版漏了这个 64，直接把 gap 加到 f1 上，于是滑块写着 1.28 格、
   * 实际间隔只有 0.02 格——判据说「分得开」，图上永远是一座山。
   */
  const f1 = 8; // 周/窗口
  const f2 = $derived(f1 + gap * BASE_N); // 周/窗口

  const tone1 = $derived.by(() => {
    const out = new Float64Array(BASE_N);
    for (let i = 0; i < BASE_N; i++) out[i] = 0.5 * Math.cos(TWO_PI * f1 * (i / BASE_N));
    return out;
  });

  const tone2 = $derived.by(() => {
    const out = new Float64Array(BASE_N);
    for (let i = 0; i < BASE_N; i++) out[i] = 0.5 * Math.cos(TWO_PI * f2 * (i / BASE_N));
    return out;
  });

  const signal = $derived.by(() => {
    const out = new Float64Array(BASE_N);
    for (let i = 0; i < BASE_N; i++) out[i] = tone1[i] + tone2[i];
    return out;
  });

  const padded = $derived(zeroPad(signal, padTo));
  const spec = $derived(spectrumDb(padded, -70));

  /** 各自单独存在时的谱：让学生看见"两个包一直都在"，只是叠在一起了 */
  const spec1 = $derived(spectrumDb(zeroPad(tone1, padTo), -70));
  const spec2 = $derived(spectrumDb(zeroPad(tone2, padTo), -70));

  /** 只看 f1 附近 ±90 个（补零后的）bin */
  const lo = $derived(Math.max(0, Math.round(f1 * (padTo / BASE_N)) - 90));
  const hi = $derived(Math.min(spec.length, Math.round(f1 * (padTo / BASE_N)) + 90));
  const shown = $derived(spec.subarray(lo, hi));
  const shown1 = $derived(spec1.subarray(lo, hi));
  const shown2 = $derived(spec2.subarray(lo, hi));

  /** 真正的分辨率：1/观测时长 */
  const resolution = $derived(1 / OBS_SECONDS);

  /**
   * 两座谱峰之间到底凹下去多少 dB —— 「分得开 / 分不开」最直接的度量。
   *
   * 判据换成这个之后，两件事同时变干净了：
   *   · 它与补零无关（补零只是把同一条连续谱采得更密，凹陷深度是谱本身的形状）；
   *   · 它不需要「数峰」——数峰会数出泄漏的旁瓣，第一版在补零 512 时
   *     数出 6 个峰，图上明明只有一座山。
   *
   * 固定用 1024 点密网格来量，不跟着 padTo 变：slider 拖的是「你怎么看」，
   * 不是「它是什么」。若跟着变，学生拖动补零时这个读数会动，
   * 正好强化了要破除的那个误解。
   */
  const DENSE = 1024;
  const dipDb = $derived.by(() => {
    const dense = spectrumDb(zeroPad(signal, DENSE), -70);
    const c1 = f1 * (DENSE / BASE_N);
    const c2 = f2 * (DENSE / BASE_N);
    const a = Math.round(Math.min(c1, c2));
    const b = Math.round(Math.max(c1, c2));
    let valley = 999;
    for (let i = a; i <= b; i++) if (dense[i] < valley) valley = dense[i];
    return Math.min(dense[a], dense[b]) - valley;
  });

  /** 3dB 是「能不能看出来是两座」的经验门槛（瑞利判据的量级） */
  const separated = $derived(dipDb >= 3);

  /** 频率轴统一换算成「格」：1 格 = 1/64 周每样本 */
  const toCells = (v: number) => ((lo + v) * (1 / padTo)) * OBS_SECONDS;

  const series = $derived([
    { data: shown2, kind: 'line' as const, color: '#ff6ec7', width: 1.2, dash: [4, 4], glow: false },
    { data: shown1, kind: 'line' as const, color: '#ffd166', width: 1.2, dash: [4, 4], glow: false },
    { data: shown, kind: 'line' as const, color: '#4dd2ff', width: 2.2, glow: true }
  ]);

  const marks = $derived([
    { x: f1 * (padTo / BASE_N) - lo, y: 0.6, color: '#ffd166', label: 'f₁', vertical: true, labelAlign: 'right' as const },
    { x: f2 * (padTo / BASE_N) - lo, y: 0.6, color: '#ff6ec7', label: 'f₂', vertical: true, labelAlign: 'left' as const }
  ]);
</script>

<div class="root">
  <div class="read">
    <div class="r">
      <span class="sw c-cyan"></span>
      <span><b>青色实线</b>：两个音<b>叠在一起</b>之后，你实际测到的频谱</span>
    </div>
    <div class="r">
      <span class="sw c-yellow"></span>
      <span><b>两条细虚线</b>：f₁ 和 f₂ <b>各自单独</b>时的频谱。它们一直各自鼓着一个包，从来没少过</span>
    </div>
    <div class="r">
      <span class="sw c-axis"></span>
      <span
        ><b>横轴</b>是频率，单位「格」（1 格 = 这次 64 点观测能分辨的最小间距）；<b>纵轴</b>是
        dB，0 就是图里最高的那处</span
      >
    </div>
  </div>

  <Plot
    series={series}
    markers={marks}
    height={210}
    yMin={-70}
    yMax={2}
    yTicks={4}
    xTicks={4}
    vGrid
    pad={{ l: 46, r: 16, t: 16, b: 36 }}
    xLabel="频率（格）"
    yLabel="dB"
    formatY={(v) => v.toFixed(0)}
    formatX={(v) => toCells(v).toFixed(1)}
  />

  <div class="pair">
    <Slider
      label="两个音之间差多少"
      bind:value={gap}
      min={0}
      max={0.14}
      step={0.002}
      format={(v) => (v / resolution).toFixed(2) + ' 格'}
    />
    <Slider
      label="补零到多少点（只改画得多细）"
      bind:value={padTo}
      min={64}
      max={1024}
      step={64}
      format={(v) => String(v)}
      ticks={[
        { v: 64, label: '不补' },
        { v: 512, label: '×8' },
        { v: 1024, label: '×16' }
      ]}
    />
  </div>

  <div class="facts">
    <div class="fact">
      <span class="k">观测了多久</span>
      <span class="v">{OBS_SECONDS} 个样本</span>
    </div>
    <div class="fact">
      <span class="k">分辨率（1/T）</span>
      <span class="v">{(resolution * 64).toFixed(2)} 格</span>
    </div>
    <div class="fact">
      <span class="k">两个音相距</span>
      <span class="v">{(gap / resolution).toFixed(2)} 格</span>
    </div>
    <div class="fact">
      <span class="k">两峰之间凹下去</span>
      <span class="v" class:bad={!separated}>{dipDb.toFixed(1)} dB</span>
    </div>
    <div class="fact">
      <span class="k">看得出是两座吗</span>
      <span class="v" class:bad={!separated}>{separated ? '看得出' : '看不出'}</span>
    </div>
  </div>

  <div class="found" class:good={separated}>
    <div class="ft">这一屏要发现的一件事</div>
    {#if separated}
      <p>
        间距 <b>{(gap / resolution).toFixed(2)} 格</b>，已经超过一格，两峰之间凹下去
        <b>{dipDb.toFixed(0)} dB</b>，于是裂成两座。<b>而这一步完全没有用到补零</b>——
        你现在把那根补零滑块从头拖到尾，这个数字几乎不动。
      </p>
    {:else}
      <p>
        间距只有 <b>{(gap / resolution).toFixed(2)} 格</b>，不到一格。两条虚线自己的包
        清清楚楚，可它们挨得太近，<b>叠起来以后中间只凹 {dipDb.toFixed(1)} dB</b>，
        看不出是两座。<br />
        这个凹陷的深度<b>只由间距决定</b>：你就算补到 {padTo} 点、把曲线画得像丝绸一样滑，
        也变不出一个本来就不存在的凹陷——因为「这里有两条谱线」这个信息，
        在这 {BASE_N} 个样本被采下来的那一刻就已经丢了。
      </p>
    {/if}
  </div>

  <p class="note">
    补零真正的用处是让峰顶读数更准（叫「峰值定位」）、让图更容易看。想真的分开两个音，
    唯一的办法是<b>采更久</b>——分辨率由观测时长决定，这是采样那一课留下的账。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
  }

  .root :global(canvas) {
    max-width: 620px;
  }

  .read {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.45);
    border: 1px solid var(--line-soft);
  }

  .r {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 15px;
    line-height: 1.6;
    color: var(--fg-dim);
  }

  .r b {
    color: var(--fg);
    font-weight: 600;
  }

  .sw {
    flex: none;
    width: 16px;
    height: 3px;
    border-radius: 2px;
    transform: translateY(-3px);
  }

  .c-cyan {
    background: #4dd2ff;
    box-shadow: 0 0 6px rgba(77, 210, 255, 0.55);
  }

  .c-yellow {
    background: repeating-linear-gradient(90deg, #ffd166 0 4px, transparent 4px 8px);
  }

  .c-axis {
    background: var(--fg-mute);
    opacity: 0.5;
  }

  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
  }

  .facts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .fact {
    flex: 1 1 auto;
    min-width: 92px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.5);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .k {
    font-size: 14px;
    color: var(--fg-mute);
  }

  .v {
    font-family: var(--font-mono);
    font-size: 17px;
    color: var(--fg);
  }

  .v.bad {
    color: var(--a2);
  }

  .found {
    padding: 11px 14px;
    border-left: 2px solid var(--a2);
    border-radius: 0 7px 7px 0;
    background: rgba(255, 110, 199, 0.05);
  }

  .found.good {
    border-left-color: var(--ok);
    background: rgba(61, 220, 151, 0.05);
  }

  .found .ft {
    font-size: 14.5px;
    letter-spacing: 0.04em;
    color: var(--a3);
    margin-bottom: 5px;
  }

  .found p {
    margin: 0;
    font-size: 16px;
    line-height: 1.8;
    color: var(--fg-dim);
  }

  .found :global(b) {
    color: var(--fg);
  }

  .note {
    margin: 0;
    font-size: 15px;
    color: var(--fg-mute);
    line-height: 1.72;
  }

  .note :global(b) {
    color: var(--fg-dim);
  }

  @media (max-width: 620px) {
    .pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
