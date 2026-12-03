<script lang="ts">
  /**
   * 卷积定理：时域卷积 = 频域相乘。
   *
   * 这一屏要做的不是「证明」，是让人**用眼睛看见**：
   * 左边把 h 拉宽，右边那几根柱子一根接一根塌掉，
   * 而且塌的顺序恰好是从高频到低频。
   *
   * ── 一次踩坑记录（2026-11-23）──
   * 第一版把 |X| 归一化到 bin 1 的幅度，但这条信号在 bin 1 上**没有成分**，
   * 算出来的是 1e-15 量级的浮点噪声，`|| 1` 兜不住非零的极小值。
   * 于是 |X| 被放大 1e16 倍，所有柱子顶到画面上沿，
   * 看起来就像「青色那条曲线根本没画出来」。
   *
   * 正确的归一化基准是**可见频段内的最大幅度**（|X| 的峰在 k=3）。
   * 这也顺带定下这一屏的读法：三张频谱共用一把尺，
   * 所以 |Y| 的柱子高度可以直接和 |X| 比 —— 「还剩多少」是看出来的，不是算出来的。
   */
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import type { Series } from '$ui/plot-types.ts';
  import { gaussKernel } from '$core/kernels.ts';
  import { fftOf } from '$core/fft.ts';

  const N = 512;
  const SHOW_BINS = 64;

  /** 四个成分，频率与幅度都不同 —— 频谱上就是四根高度不同的柱子 */
  const COMPS = [
    { k: 3, amp: 1.0 },
    { k: 9, amp: 0.7 },
    { k: 17, amp: 0.45 },
    { k: 31, amp: 0.28 },
  ] as const;

  const x = (() => {
    const a = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const t = i / N;
      let v = 0;
      for (const c of COMPS) v += c.amp * Math.sin(2 * Math.PI * c.k * t);
      a[i] = v;
    }
    return a;
  })();

  let sigma = $state(4);

  /** h 的长度随 σ 变，但总和恒为 1 —— 否则「变暗变亮」是假象 */
  const h = $derived(gaussKernel(Math.max(9, Math.round(sigma * 4) + 5), sigma));

  /**
   * 输出必须和输入**一样长**，否则两张谱的频率轴对不上。
   *
   * ── 第二次踩坑 ──
   * 第一版用 `conv(x, h)`，得到 533 个点（512 + 21 − 1）。
   * 对它做 512 点 FFT 时被补零到 1024，于是 |Y| 的第 k 根柱子对应频率 k/1024，
   * 而 |X| 的第 k 根对应 k/512 —— **差了一倍**。
   * 结果 |Y| 上看到的全是被错位之后的泄漏，四根真正的柱子一个都对不上。
   *
   * 改用时域**循环卷积**：y[i] = Σⱼ x[(i−j) mod N] · h[j]，长度恒为 N。
   * 它和线性卷积只差在首尾的绕回，中间段完全一致，而频谱严格对齐。
   * 「补零才能得到线性卷积」这件事在最后一段 legend 里说明。
   */
  const y = $derived.by(() => {
    const out = new Float64Array(N);
    const nh = h.length;
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < nh; j++) s += x[(i - j + N) % N] * h[j];
      out[i] = s;
    }
    return out;
  });

  /**
   * 三条频谱共用一把尺：都除以 **|X| 在可见频段内的最大值**。
   * 这样 |X| 最高的那根柱子高度是 1，|Y| 的柱子高度直接就是「还剩多少」。
   */
  const spec = $derived.by(() => {
    const X = fftOf(x);
    /**
     * h 必须先补零到 N 再做 FFT。
     *
     * ── 第三次踩坑（和上面 y 的长度问题同源）──
     * `fftOf(h)` 里 h 只有 22 个点，FFT 得到的频率格是 k/22；
     * 而 x 有 512 个点，格是 k/512。两者差 23 倍，
     * 于是 |H| 画出来是几根毫不相干的孤柱，怎么都对不上 |X| 的峰。
     *
     * 补零到 N 不改变 h 的频谱内容（补零不等于插值，但在已有采样点上是同一个连续谱），
     * 只是把它放到和 x 同一张频率网格上。这一步和「FFT 加速卷积要先补零」是同一个道理。
     */
    const hPadded = new Float64Array(N);
    hPadded.set(h.subarray(0, Math.min(h.length, N)));
    const H = fftOf(hPadded);
    const Y = fftOf(y);
    const mag = (r: number, i: number) => Math.hypot(r, i);

    // 先用原始幅度找峰值
    const rawX: number[] = [];
    const rawH: number[] = [];
    const rawY: number[] = [];
    for (let k = 0; k <= SHOW_BINS; k++) {
      rawX.push(mag(X.re[k], X.im[k]));
      rawH.push(mag(H.re[k], H.im[k]));
      rawY.push(mag(Y.re[k], Y.im[k]));
    }
    const scaleX = Math.max(...rawX) || 1;
    const scaleH = Math.max(...rawH) || 1;

    return {
      x: rawX.map((v) => v / scaleX),
      h: rawH.map((v) => v / scaleH),
      y: rawY.map((v) => v / scaleX),
      /* |Y| 与 |X| 用同一把尺：比值就是 h 在这根柱子上的透过率 */
      trans: rawX.map((v, k) => (v > 1e-9 ? rawY[k] / rawX[k] : rawH[k] / scaleH)),
    };
  });

  const bins = $derived(Array.from({ length: SHOW_BINS + 1 }, (_, i) => i));
  /** 时域里把信号的起点转到画面中间，否则正弦的相位让两端的跳变很难看 */
  const tidx = $derived(Array.from({ length: N }, (_, i) => i));

  const xSeries = $derived.by((): Series[] => [
    { data: x, x: tidx, color: '#4dd2ff', width: 1.4 },
  ]);
  const hSeries = $derived.by((): Series[] => [
    {
      data: h,
      x: Array.from({ length: h.length }, (_, i) => i - Math.floor(h.length / 2)),
      color: '#ffd166',
      width: 2,
      area: true,
    },
  ]);
  const ySeries = $derived.by((): Series[] => [
    { data: y, x: tidx, color: '#3ddc97', width: 2 },
  ]);

  const specX = $derived.by((): Series[] => [
    { data: spec.x, x: bins, color: '#4dd2ff', width: 1.8, kind: 'bars', alpha: 0.85, barWidth: 0.72 },
  ]);
  const specH = $derived.by((): Series[] => [
    { data: spec.h, x: bins, color: '#ffd166', width: 2, kind: 'bars', alpha: 0.85, barWidth: 0.72 },
  ]);
  const specY = $derived.by((): Series[] => [
    { data: spec.y, x: bins, color: '#3ddc97', width: 1.8, kind: 'bars', alpha: 0.85, barWidth: 0.72 },
  ]);

  /** 四根柱子各自还剩多少 —— 用来验证「谁先死」 */
  const alive = $derived.by(() =>
    COMPS.map((c) => {
      const g = spec.h[c.k] ?? 0;
      return { k: c.k, g, pct: Math.round(g * 100) };
    })
  );

  /** 最先塌掉的是最高频那根，最后才是低频 —— 用来自动选一条结论句 */
  const deadCount = $derived(alive.filter((a) => a.g < 0.15).length);
</script>

<div class="thm">
  <p class="lead">
    把同一件事放到频率轴上看：<b>时域里「滑动求和」那段苦活，在频域只是一个乘法。</b>
    下面左右两列是同一次运算的两种长相。左边拉宽 h，右边四根柱子会一根接一根塌掉，
    而且<span class="hl">高频先塌、低频最后塌</span>。
  </p>

  <div class="pair">
    <!-- ── 左列：时域 ── -->
    <div class="col">
      <div class="gt">时域：它们卷在一起</div>

      <div class="lane">
        <div class="cap"><b>x</b>（青）· 四个正弦叠出来的信号</div>
        <Plot series={xSeries} height={68} xMin={0} xMax={N} yTicks={1} xTicks={0} pad={{ l: 26, r: 10, t: 8, b: 6 }} />
      </div>

      <div class="lane">
        <div class="cap"><b>h</b>（黄）· 拖右侧滑块改变它的宽度 σ</div>
        <Plot series={hSeries} height={60} yMin={0} yTicks={1} xTicks={0} pad={{ l: 26, r: 10, t: 8, b: 6 }} />
      </div>

      <div class="lane">
        <div class="cap"><b>y = x ∗ h</b>（绿）· 卷完的结果：波形变圆滑了</div>
        <Plot series={ySeries} height={72} xMin={0} xMax={N} yTicks={1} xTicks={0} pad={{ l: 26, r: 10, t: 8, b: 6 }} />
      </div>

      <div class="exp">
        左三张图的纵轴都是<b>同一个振幅刻度</b>。把 σ 拖大，h 变胖，y 的毛刺就一点点被磨平——
        但看不出「是哪一部分被磨掉的」，因为所有频率都挤在同一条曲线上。
      </div>
    </div>

    <!-- ── 右列：频域 ── -->
    <div class="col">
      <div class="gt">频域：它们各自站着，然后相乘</div>

      <div class="lane">
        <div class="cap"><b>|X|</b>（青）· x 里有哪几个频率</div>
        <Plot series={specX} height={68} yMin={0} yMax={1.12} xMin={0} xMax={SHOW_BINS} yTicks={1} xTicks={0} pad={{ l: 26, r: 10, t: 8, b: 6 }} />
      </div>

      <div class="lane">
        <div class="cap"><b>|H|</b>（黄）· h 对每个频率的透过率</div>
        <Plot series={specH} height={60} yMin={0} yMax={1.12} xMin={0} xMax={SHOW_BINS} yTicks={1} xTicks={0} pad={{ l: 26, r: 10, t: 8, b: 6 }} />
      </div>

      <div class="lane">
        <div class="cap"><b>|Y| = |X| × |H|</b>（绿）· 卷完还剩什么</div>
        <Plot series={specY} height={72} yMin={0} yMax={1.12} xMin={0} xMax={SHOW_BINS} yTicks={1} xTicks={3} xLabel="频率 bin（横轴数字越大 = 变化越快）" formatX={(v) => v.toFixed(0)} pad={{ l: 26, r: 10, t: 8, b: 24 }} />
      </div>

      <div class="exp">
        右三张图的纵轴是<b>同一把尺</b>（|X| 的最高峰 = 1），所以 |Y| 的柱子高度直接就是
        「这个频率还剩百分之多少」。|H| 单独归一化过——它本来就是个比例，
        绝对高度没有意义，<b>形状</b>才有。
      </div>
    </div>
  </div>

  <Slider label="h 的宽度 σ（越大 = 模糊得越狠）" bind:value={sigma} min={1} max={20} step={0.5} format={(v) => v.toFixed(1)} ticks={[{ v: 1, label: '细' }, { v: 10, label: '中' }, { v: 20, label: '粗' }]} />

  <div class="row">
    {#each alive as a (a.k)}
      <div class="chip" class:dead={a.g < 0.15}>
        <span class="k">bin {a.k}</span>
        <span class="v">{a.pct}%</span>
      </div>
    {/each}
    <span class="hint">
      每根柱子「还剩多少」——{deadCount === 0 ? '现在还没塌' : deadCount === 4 ? '全塌了，信号已经糊成一条平线' : `已经有 ${deadCount} 根塌到 15% 以下`}
    </span>
  </div>

  <div class="legend">
    <h4>这三张频谱分别在说什么</h4>
    <div class="lg">
      <div class="lk"><span class="dot c1"></span><b>|X| 是「问题」</b></div>
      <div class="lt">
        原始信号里到底有哪几个频率、各自多强。这里能看到四根柱子：bin 3 / 9 / 17 / 31，
        高度 1 / 0.7 / 0.45 / 0.28。横轴数字越大，代表这个成分在时域里<b>振荡得越快</b>。
      </div>

      <div class="lk"><span class="dot c2"></span><b>|H| 是「规则」</b></div>
      <div class="lt">
        系统 h 对每一个频率放行到什么程度。高斯核的曲线在这个窗口里一直是往下掉的，
        所以它是一个<b>低通滤波器</b>：低频几乎原样通过，高频被压得只剩一点。
        σ 越大，这条曲线掉得越快——「模糊」在频域上就是「高频衰减得更狠」。
      </div>

      <div class="lk"><span class="dot c3"></span><b>|Y| 是「答案」</b></div>
      <div class="lt">
        把前两者<b>逐点相乘</b>就是输出里还剩什么。它回答「卷完之后的信号里，哪些频率活下来了」——
        而这件事在时域那张图上根本看不出来，因为所有频率糊在同一条线里。
      </div>
    </div>
  </div>

  <div class="legend">
    <h4>为什么「相乘」比「卷积」好用</h4>
    <div class="lg">
      <div class="lk"><span class="dot c3"></span><b>时域卷一下 = 频域乘一下</b></div>
      <div class="lt">
        左边那张 y 要算 N 个时刻、每个时刻再叠 σ 个点，一共 N·σ 次乘加。
        而右边只需要 N 次乘法，因为每个频率独立处理、互不干扰。
        这就是<b>解耦</b>——和第 2 课那个「热传导里每根柱子各死各的」是同一件事。
      </div>

      <div class="lk"><span class="dot c2"></span><b>所以滤波器都在频域设计</b></div>
      <div class="lt">
        你想「砍掉某个频率」，在时域里得反推「什么样的 h 能做到」，很难；
        在频域里直接<b>把 |H| 那一根压到零</b>就行，再变换回时域自动得到一个卷积核。
        第 6 课会看到这一步反着用：给定想要的频响，反推 h。
      </div>

      <div class="lk"><span class="dot c1"></span><b>但它有代价</b></div>
      <div class="lt">
        频域相乘对应的是<b>循环卷积</b>，不是我们想要的线性卷积。
        要得到线性卷积，必须先把两边都补零到 N+M−1 长——这就是 FFT 加速卷积时那个「补零」的来历。
        不补零时，尾巴会绕回开头，看起来像回声。
      </div>
    </div>
  </div>
</div>

<style>
  .thm { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .lead { margin: 0; font-size: 14.5px; line-height: 1.85; color: var(--fg-dim); }
  .lead b { color: var(--fg); font-weight: 600; }
  .hl { color: var(--a3); }

  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  @media (max-width: 760px) { .pair { grid-template-columns: minmax(0, 1fr); } }

  .col { display: flex; flex-direction: column; gap: 5px; }

  .gt {
    font-size: 13.5px; color: var(--a1); letter-spacing: 0.02em;
    padding-bottom: 2px; border-bottom: 1px solid var(--line-soft);
  }

  .lane {
    border: 1px solid var(--line-soft); border-radius: var(--radius-sm);
    background: rgba(13, 20, 36, 0.4); padding: 2px 2px 0;
  }

  .cap { font-size: 12.5px; color: var(--fg-mute); padding: 4px 10px 0; line-height: 1.6; }
  .cap b { color: var(--fg-dim); font-weight: 600; font-family: var(--font-mono); }

  .exp {
    font-size: 12.5px; line-height: 1.85; color: var(--fg-mute);
    padding: 6px 10px; border-left: 2px solid var(--line);
    background: rgba(13, 20, 36, 0.28);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }
  .exp b { color: var(--fg-dim); font-weight: 600; }

  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }

  .chip {
    display: flex; align-items: baseline; gap: 6px; font-size: 13.5px;
    padding: 3px 10px; border-radius: 999px; border: 1px solid var(--line);
    color: var(--fg-dim); transition: all 0.2s;
  }
  .chip.dead { border-color: var(--line-soft); color: var(--fg-mute); opacity: 0.55; }
  .chip .k { font-family: var(--font-mono); font-size: 12.5px; }
  .chip .v { color: var(--ok); font-family: var(--font-mono); }
  .chip.dead .v { color: var(--fg-mute); }
  .hint { font-size: 13px; color: var(--fg-mute); flex: 1; min-width: 180px; }

  .legend {
    padding: 11px 14px;
    border: 1px solid var(--line-soft);
    border-radius: var(--radius-sm);
    background: rgba(13, 20, 36, 0.4);
  }

  .legend h4 {
    margin: 0 0 9px; font-size: 14px; font-weight: 600;
    color: var(--a1); letter-spacing: 0.02em;
  }

  .lg { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 7px 12px; align-items: start; }

  .lk { display: flex; align-items: center; gap: 7px; font-size: 13.5px; color: var(--fg-dim); white-space: nowrap; }
  .lk b { font-weight: 600; color: var(--fg); }

  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .c1 { background: #4dd2ff; box-shadow: 0 0 6px #4dd2ff; }
  .c2 { background: #ffd166; box-shadow: 0 0 6px #ffd166; }
  .c3 { background: #3ddc97; box-shadow: 0 0 6px #3ddc97; }

  .lt { font-size: 13.5px; line-height: 1.9; color: var(--fg-mute); }
  .lt b { color: var(--fg-dim); font-weight: 600; }

  @media (max-width: 560px) {
    .lg { grid-template-columns: minmax(0, 1fr); gap: 3px; }
    .lt { margin-bottom: 8px; }
  }
</style>
