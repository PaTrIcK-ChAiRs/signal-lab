<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { binContributions, dftBin } from '$core/spectrum.ts';

  /**
   * 根指针与箭头链：第 5 课最核心的一张图。
   *
   * 要讲清的唯一一件事：X[k] 不是一个抽象积分，它是「N 个箭头首尾相接，终点在哪里」。
   *
   * 信号取复指数 x[t] = e^{i2π·K0·t/N}（第 1 课那个匀速转的点），**不是**随便一条实信号。
   * 这一点很关键，第一版用实信号时图上箭头链是歪的，文案却说「全部朝同一方向」——
   * 因为实信号由两个反向旋转的复指数拼成，箭头链里总有一半在绕圈，永远看不到干净的对齐，
   * 幅度也只能到 N/2。用复指数之后两个结论是精确的：
   *   · k = K0：12 根箭头全部朝一个方向，首尾相接成一条直线，长度正好 N；
   *   · k ≠ K0：每根箭头多转一点，接满 N 根刚好绕回原点，合起来是干净的 0。
   * 实信号那种「永远只剩半截」的情形放在图下方的说明里讲，不塞进图里。
   */

  const TWO_PI = Math.PI * 2;
  const N = 12;
  const K0 = 3; // 信号自己的频率，正好落在第 3 个 bin 上
  const VIEW_W = 620;
  const PAD = 18;
  // 高度只留够「扇子张开」用的量：箭头链最长时是一条直线（占满宽度），
  // 最散时是 12 边形的一圈（纵向跨度约 2 个箭头长）。按宽度定缩放，
  // 高度再大就全是空白。
  const H = 268;

  // 复指数信号：实部余弦、虚部正弦，模恒为 1（所以每根箭头一样长）
  const xs = new Float64Array(N);
  const ims = new Float64Array(N);
  for (let t = 0; t < N; t++) {
    const a = (TWO_PI * K0 * t) / N;
    xs[t] = Math.cos(a);
    ims[t] = Math.sin(a);
  }

  let k = $state(K0);
  let upto = $state(N);
  let playing = $state(false);

  const arrows = $derived(binContributions(xs, k, ims));
  const total = $derived(dftBin(xs, k, ims));
  const mag = $derived(Math.hypot(total.re, total.im));
  const phaseDeg = $derived((Math.atan2(total.im, total.re) * 180) / Math.PI);

  const shown = $derived(Math.min(upto, N));
  const done = $derived(shown >= N);
  const aligned = $derived(k === K0);
  const nearZero = $derived(mag < 0.02);

  /** 部分和：pts[i] = 前 i 根箭头的和，pts[0] 是原点 */
  const pts = $derived.by(() => {
    const out: { re: number; im: number }[] = [{ re: 0, im: 0 }];
    let re = 0;
    let im = 0;
    for (let i = 0; i < shown; i++) {
      re += arrows[i].re;
      im += arrows[i].im;
      out.push({ re, im });
    }
    return out;
  });

  /**
   * 缩放与居中用「全部 N 根接完」的轨迹算，不用部分和。
   * 否则「一根一根接上」的动画里，每接一根轴就自动缩一次，线看起来永远一样长，
   * 动画想表达的「越接越长」就没了。
   */
  const frame = $derived.by(() => {
    let minR = 0;
    let maxR = 0;
    let minI = 0;
    let maxI = 0;
    let re = 0;
    let im = 0;
    for (let i = 0; i < N; i++) {
      re += arrows[i].re;
      im += arrows[i].im;
      if (re < minR) minR = re;
      if (re > maxR) maxR = re;
      if (im < minI) minI = im;
      if (im > maxI) maxI = im;
    }
    return { minR, maxR, minI, maxI, sumR: re, sumI: im };
  });

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);

  const cssVar = (name: string, fallback: string) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  };

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const cssH = H;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const cA1 = cssVar('--a1', '#4dd2ff');
    const cA2 = cssVar('--a2', '#ff6ec7');
    const cA3 = cssVar('--a3', '#ffd166');
    const cLine = cssVar('--line', '#1e293b');
    const cMute = cssVar('--fg-mute', '#5a6b85');
    const cDim = cssVar('--fg-dim', '#8b9ab3');

    const availW = cssW - PAD * 2 - 84; // 右侧给角标留位置
    const availH = cssH - PAD * 2 - 22;

    const spanR = Math.max(frame.maxR - frame.minR, 1e-6);
    const spanI = Math.max(frame.maxI - frame.minI, 1e-6);
    const scale = Math.min(availW / spanR, availH / spanI) * 0.8;

    const cR = (frame.minR + frame.maxR) / 2;
    const cI = (frame.minI + frame.maxI) / 2;
    const cx = PAD + availW / 2;
    const cy = PAD + 8 + availH / 2;
    const toPx = (p: { re: number; im: number }) => ({
      x: cx + (p.re - cR) * scale,
      y: cy - (p.im - cI) * scale,
    });

    const arrowHead = (x0: number, y0: number, x1: number, y1: number, color: string, head: number) => {
      const a = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(a - 0.42), y1 - head * Math.sin(a - 0.42));
      ctx.lineTo(x1 - head * Math.cos(a + 0.42), y1 - head * Math.sin(a + 0.42));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    // ── 主视图：箭头链 ──
    const o = toPx({ re: 0, im: 0 });

    // 原点十字
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(o.x - 5, o.y);
    ctx.lineTo(o.x + 5, o.y);
    ctx.moveTo(o.x, o.y - 5);
    ctx.lineTo(o.x, o.y + 5);
    ctx.stroke();

    // 每一根箭头
    for (let i = 0; i < pts.length - 1; i++) {
      const a = toPx(pts[i]);
      const b = toPx(pts[i + 1]);
      const isLast = i === pts.length - 2;
      const col = isLast && !done ? cA3 : cA1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      arrowHead(a.x, a.y, b.x, b.y, col, 7);
      // 接头的小圆点：对齐时它们会串成一排，看得出「12 根一根压一根接过来」
      if (i < pts.length - 2) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.2, 0, TWO_PI);
        ctx.fillStyle = cA1;
        ctx.fill();
      }
    }

    // 合向量：原点 → 终点。
    // 画得比箭头链**细**：对齐时它和链完全重合，若画粗就会把 12 根箭头盖成一根，
    // 「这是 12 段接起来的」这个信息就没了。细线套在粗链里，反而正好说明
    // 「合向量就是这条链的起点到终点」。
    if (pts.length > 1) {
      const tip = toPx(pts[pts.length - 1]);
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.shadowColor = cA2;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = cA2;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
      arrowHead(o.x, o.y, tip.x, tip.y, cA2, 9);
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.6, 0, TWO_PI);
      ctx.fillStyle = cA2;
      ctx.shadowColor = cA2;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // ── 角标：这 N 根箭头分别朝哪个方向 ──
    const rIn = 32;
    const ix = cssW - PAD - rIn - 6;
    const iy = PAD + rIn + 14;
    ctx.beginPath();
    ctx.roundRect(ix - rIn - 8, iy - rIn - 8, rIn * 2 + 16, rIn * 2 + 24, 10);
    ctx.fillStyle = 'rgba(7,11,20,0.82)';
    ctx.fill();
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ix, iy, rIn, 0, TWO_PI);
    ctx.strokeStyle = cLine;
    ctx.stroke();

    for (let t = 0; t < shown; t++) {
      const ang = (TWO_PI * (K0 - k) * t) / N;
      const ex = ix + rIn * Math.cos(ang);
      const ey = iy - rIn * Math.sin(ang);
      const isLast = t === shown - 1;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = isLast ? cA3 : cA1;
      ctx.globalAlpha = isLast ? 1 : 0.34;
      ctx.lineWidth = isLast ? 2 : 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.globalAlpha = 1;
    ctx.font = '11.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('箭头朝哪', ix, iy + rIn + 12);
    ctx.fillText(`第 ${Math.max(0, shown - 1)} 根`, ix, iy - rIn - 15);

    // ── 左上角读数 ──
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cDim;
    ctx.fillText(`k = ${k}    已接 ${shown} / ${N} 根`, PAD, PAD - 8);
    ctx.font = '14.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = aligned ? cA2 : cA1;
    ctx.fillText(`|X| = ${mag.toFixed(3)}    ∠X = ${phaseDeg.toFixed(1)}°`, PAD, PAD + 8);
  };

  let drawRaf = 0;
  const schedule = () => {
    if (drawRaf) return;
    drawRaf = requestAnimationFrame(() => {
      drawRaf = 0;
      draw();
    });
  };

  $effect(() => {
    const ro = new ResizeObserver(() => {
      width = host.clientWidth;
    });
    ro.observe(host);
    width = host.clientWidth;
    return () => ro.disconnect();
  });

  $effect(() => {
    void k;
    void upto;
    void width;
    schedule();
  });

  // 一步一步接上的动画
  $effect(() => {
    if (!playing) return;
    if (upto >= N) {
      playing = false;
      return;
    }
    const id = setTimeout(() => {
      upto += 1;
    }, 150);
    return () => clearTimeout(id);
  });

  const restart = () => {
    upto = 0;
    playing = true;
  };

  // 选 k 时直接给接完的状态，不然每次调滑块都要再点一次按钮
  const pick = (v: number) => {
    k = v;
    upto = N;
    playing = false;
  };

  const tAxis = new Float64Array(N);
  for (let t = 0; t < N; t++) tAxis[t] = t;

  const reCurve = $derived([
    {
      data: xs,
      x: tAxis,
      color: '#4dd2ff',
      width: 1.8,
      kind: 'line' as const,
    },
    {
      data: ims,
      x: tAxis,
      color: '#ff6ec7',
      width: 1.8,
      kind: 'line' as const,
    },
  ]);

  const waveMarks = $derived(
    shown > 0 ? [{ x: shown - 1, y: xs[shown - 1], color: '#ffd166' }] : []
  );
</script>

<div class="root" bind:this={host}>
  <div class="chain">
    <canvas bind:this={canvas}></canvas>
  </div>

  <div class="sig">
    <Plot
      series={reCurve}
      markers={waveMarks}
      height={116}
      yMin={-1.15}
      yMax={1.15}
      yTicks={2}
      xTicks={0}
      pad={{ l: 34, r: 10, t: 10, b: 14 }}
      formatY={(v) => v.toFixed(1)}
    />
    <p class="cap">
      信号 <span class="mono">x[t] = e<sup>i2π·3t/12</sup></span> ——
      青色是实部、粉色是虚部，两条都是正弦形，模恒为 1，所以 12 根箭头一样长
    </p>
  </div>

  <div class="controls">
    <Slider
      label="要量第几个频率（k）"
      value={k}
      min={0}
      max={N / 2}
      step={1}
      oninput={pick}
      ticks={[
        { v: 0, label: 'DC' },
        { v: 1, label: 'k=1' },
        { v: 3, label: 'k=3' },
        { v: 6, label: 'Nyquist' },
      ]}
    />
    <button class="go" class:on={playing} onclick={restart}>
      {playing ? `正在接第 ${shown + 1} 根…` : '↻ 从原点开始接'}
    </button>
  </div>

  <p class="verdict" class:hit={aligned}>
    {#if aligned}
      <b>全部对齐。</b>{N} 根箭头每一根都朝着正右方（角度全是 0），首尾相接成一条直线，
      长度正好是 {N}。这就是 X[3] = {N}——信号里第 3 个频率的成分，被这样「接」了出来。
    {:else if nearZero}
      <b>绕回原点。</b>每根箭头比上一根多转 2π×{Math.abs(K0 - k)}/{N}，
      接满 {N} 根刚好转完整数圈、回到起点，合起来正好是 <b>0</b>。
      这个频率上什么都没有——不是「很小」，是数学上的零。
    {:else}
      合起来是 {mag.toFixed(2)}。箭头没有整齐排开，也没有干净地绕回原点，是介于两者之间的情况
      （信号里这个频率的成分存在，但不完整）。
    {/if}
  </p>

  <p class="aside">
    右边的角标画的是<b>这 {N} 根箭头各自朝着哪个方向</b>：对齐时它们叠成一根粗线，
    对不上时散成一把扇子。真实的信号是实数，而实信号由<b>两个反向旋转的复指数</b>拼成
    （第 1 课那条 <span class="mono">cos θ = (e<sup>iθ</sup> + e<sup>−iθ</sup>)/2</span>），
    所以实信号的箭头链里总有一半在绕圈、另一半才对齐——这就是为什么实信号的幅度只能到
    <span class="mono">N/2</span> 而不是 <span class="mono">N</span>。这一屏先用最干净的复指数，
    把「对齐」这件事本身看清。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .chain canvas {
    width: 100%;
    max-width: 620px;
    display: block;
    margin: 0 auto;
  }

  .sig :global(canvas) {
    max-width: 620px;
  }

  .cap {
    margin: 2px 0 0;
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--fg-mute);
    text-align: center;
  }

  .mono {
    font-family: var(--font-mono);
    color: var(--fg-dim);
  }

  /* 上标压小一点、别顶开行高（同 LessonView 里那条规则） */
  .mono :global(sup) {
    font-size: 0.72em;
    line-height: 0;
    position: relative;
    top: -0.42em;
  }

  .controls {
    display: flex;
    align-items: flex-end;
    gap: 14px;
    max-width: 620px;
    margin: 0 auto;
    width: 100%;
  }

  .go {
    flex: none;
    padding: 8px 13px;
    font-size: 14.5px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--fg-dim);
    cursor: pointer;
    white-space: nowrap;
  }

  .go:hover,
  .go.on {
    border-color: var(--a1);
    color: var(--a1);
  }

  .verdict {
    margin: 0;
    font-size: 15px;
    line-height: 1.78;
    color: var(--fg-dim);
    padding: 9px 12px;
    border-left: 2px solid var(--line);
    border-radius: 0 6px 6px 0;
    background: rgba(77, 210, 255, 0.04);
  }

  .verdict.hit {
    border-left-color: var(--a2);
    background: rgba(255, 110, 199, 0.06);
  }

  .verdict :global(b) {
    color: var(--fg);
  }

  .aside {
    margin: 0;
    font-size: 14px;
    line-height: 1.72;
    color: var(--fg-mute);
    padding-left: 12px;
    border-left: 2px solid var(--line-soft);
  }

  .aside :global(b) {
    color: var(--fg-dim);
    font-weight: 600;
  }

  @media (max-width: 560px) {
    .controls {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
