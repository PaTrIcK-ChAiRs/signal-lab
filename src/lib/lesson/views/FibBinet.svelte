<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { PHI, PSI, binetTerms } from '$core/zplane.ts';

  /**
   * 斐波那契的两个根，为什么一个就够了。
   *
   * 这一屏要破的是「闭式公式凭什么成立」这个疑问。课本给出
   *   F(n) = (Φⁿ − ψⁿ)/√5
   * 然后说「代入验证即可」。但学生心里真正的问题是：
   * 为什么是两个根？为什么其中一个可以扔掉？扔掉之后为什么还能四舍五入？
   *
   * 所以这里把三个量分开画：
   *   · 复平面：两个根一个在单位圆外（Φ≈1.618），一个在圆内（ψ≈−0.618）
   *   · 右边窄条：圆内那个根的贡献，单独用自己的刻度画，并标出 ±0.5 的两道线
   *   · 下面：真实的 F(n) 与「只留圆外那个根」的曲线
   *
   * 学生滑一下就会看到：两条曲线始终重合，而右边那个贡献从来没碰到过 0.5。
   * 重合 + 不到 0.5 = 四舍五入一定对。这就是「扔掉一个根」的全部理由。
   *
   * 为什么放在第 7 课开头：这是「极点决定长期行为」最便宜的一次验证。
   * 数列是他早就会算的，根是能一分钟解出来的，两者对上了，后面才敢推广。
   */

  const VIEW_W = 680;
  const H_WIDE = 210;
  // 窄屏是上下排：上面复平面、下面窄条。两块之间必须留够 30px，
  // 否则「两个根都在实轴上」这行图注会和窄条的标题挤在同一行（实测重叠）。
  const H_NARROW = 360;
  const PAD = 16;

  let n = $state(14);
  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const terms = $derived(binetTerms(n));

  /** 第 n 项的读数（下标 n−1，因为数列从 F(1) 开始） */
  const cur = $derived.by(() => {
    const i = Math.min(n - 1, terms.exact.length - 1);
    return {
      exact: terms.exact[i],
      main: terms.main[i],
      tail: terms.tail[i],
      i
    };
  });

  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const H = narrow ? H_NARROW : H_WIDE;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(H * dpr);
    }
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, H);

    const cA1 = cssVar('--a1', '#4dd2ff');
    const cA2 = cssVar('--a2', '#ff6ec7');
    const cA3 = cssVar('--a3', '#ffd166');
    const cLine = cssVar('--line', '#1e293b');
    const cDim = cssVar('--fg-dim', '#8b9ab3');
    const cMute = cssVar('--fg-mute', '#5a6b85');

    // 布局：宽屏左右并排，窄屏上下
    const zW = narrow ? cssW : Math.min(340, cssW * 0.5);
    const zH = narrow ? 150 : H;
    const tailX0 = narrow ? PAD + 12 : zW + 26;
    const tailX1 = cssW - PAD - 8;
    // 窄屏时两块之间的间距必须 ≥ 26：上面那块的图注占在 zH−12 起的一行，
    // 下面那块的标题占在 tailY0−8 起的一行，间距给小了这两行会叠在一起。
    const tailY0 = narrow ? zH + 26 : 44;
    const tailY1 = narrow ? H - 24 : H - 26;

    // ── 左：复平面 ─────────────────────────
    const cx = PAD + zW / 2;
    const cy = zH / 2 + (narrow ? 0 : 0);
    // 横轴要装下 Φ ≈ 1.618，再留一点余量
    const R = Math.min((zW / 2 - PAD) / 2.15, (zH / 2 - 30) / 1.2);

    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R * 2.05, cy);
    ctx.lineTo(cx + R * 2.05, cy);
    ctx.moveTo(cx, cy - R * 1.15);
    ctx.lineTo(cx, cy + R * 1.15);
    ctx.stroke();

    // 单位圆
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = cDim;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // 圆外那段横轴做淡色高亮：那是「系统不稳定」的那一半
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = cA2;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx + R, cy);
    ctx.lineTo(cx + R * 2.05, cy);
    ctx.moveTo(cx - R * 2.05, cy);
    ctx.lineTo(cx - R, cy);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;

    const px1 = cx + R * PHI;
    const px2 = cx + R * PSI;

    // Φ（圆外）
    ctx.fillStyle = cA2;
    ctx.shadowBlur = 12;
    ctx.shadowColor = cA2;
    ctx.beginPath();
    ctx.arc(px1, cy, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cA2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Φ ≈ 1.618', px1, cy - 9);
    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('圆外：越来越大', px1, cy + 9);

    // ψ（圆内）
    ctx.fillStyle = cA3;
    ctx.shadowBlur = 10;
    ctx.shadowColor = cA3;
    ctx.beginPath();
    ctx.arc(px2, cy, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cA3;
    ctx.textBaseline = 'bottom';
    ctx.fillText('ψ ≈ −0.618', px2, cy - 9);
    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('圆内：越来越小', px2, cy + 9);

    // 轴注
    // 「单位圆」这条标注只能放在圆的顶上。放到右边会和 Φ 的标签打架 ——
    // 因为 Φ 只比单位圆远 0.618R，两者水平距离不到 20px。
    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('|z| = 1（单位圆）', cx, cy - R - 7);
    ctx.textBaseline = 'top';
    ctx.fillText('两个根都在实轴上——所以斐波那契不振荡', cx, zH - 12);

    // ── 右：圆内那个根的贡献 ───────────────
    const tW = Math.max(60, tailX1 - tailX0);
    const tH = Math.max(30, tailY1 - tailY0);
    const half = 0.5;
    const yOf = (v: number): number => tailY1 - ((v + half) / (2 * half)) * tH;
    const xOf = (i: number): number => tailX0 + (i / Math.max(1, n - 1)) * tW;

    // ±0.5 两道线：只要贡献不越过去，四舍五入就安全
    ctx.strokeStyle = cA2;
    ctx.globalAlpha = 0.34;
    ctx.setLineDash([3, 4]);
    for (const v of [half, -half]) {
      ctx.beginPath();
      ctx.moveTo(tailX0, yOf(v));
      ctx.lineTo(tailX1, yOf(v));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 零线
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(tailX0, yOf(0));
    ctx.lineTo(tailX1, yOf(0));
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 一根一根的柱，正负分色
    const bw = Math.max(2, (tW / Math.max(1, n)) * 0.62);
    for (let i = 0; i < n; i++) {
      const v = terms.tail[i];
      const y0 = yOf(0);
      const y1 = yOf(v);
      ctx.fillStyle = v >= 0 ? cA2 : cA1;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(xOf(i) - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0));
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('圆内那个根每步的贡献（它自己一支笔的刻度）', tailX0, tailY0 - 8);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cA2;
    ctx.globalAlpha = 0.72;
    ctx.fillText('+0.5', tailX0 - 5, yOf(half));
    ctx.fillText('−0.5', tailX0 - 5, yOf(-half));
    ctx.globalAlpha = 1;
  };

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
    return () => ro.disconnect();
  });

  $effect(() => {
    void n;
    void width;
    schedule();
  });

  const exactPts = $derived(terms.exact);
  const mainPts = $derived(terms.main);
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <Plot
    height={168}
    yMin={0}
    yTicks={3}
    xTicks={4}
    xLabel="第几项 n"
    yLabel="F(n)"
    pad={{ l: 52, r: 16, t: 14, b: 32 }}
    formatX={(v) => v.toFixed(0)}
    formatY={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0))}
    series={[
      { data: mainPts, color: '#ffd166', width: 2, glow: true },
      { data: exactPts, color: '#4dd2ff', kind: 'dots', width: 3.4 }
    ]} />

  <div class="legend">
    <span class="dot c1"></span><span>真实数列 <b>F(n)</b>（算出来的）</span>
    <span class="dot c2"></span><span>只留圆外那个根 <b>Φⁿ/√5</b></span>
  </div>

  <Slider label="看到第几项" bind:value={n} min={4} max={22} step={1} ticks={[{ v: 6, label: '6' }, { v: 14, label: '14' }, { v: 22, label: '22' }]} />

  <div class="facts">
    <div class="f"><span class="k">F({n})</span><span class="v">{cur.exact.toFixed(0)}</span></div>
    <div class="f"><span class="k">Φⁿ/√5</span><span class="v">{cur.main.toFixed(4)}</span></div>
    <div class="f"><span class="k">圆内根的贡献</span><span class="v dim">{cur.tail.toFixed(6)}</span></div>
    <div class="f"><span class="k">四舍五入后</span><span class="v ok">{Math.round(cur.main) === Math.round(cur.exact) ? '和真值一致 ✓' : '对不上'}</span></div>
  </div>

  <p class="hint">
    两条曲线始终贴在一起，因为右边那一格里的贡献从来没超过 0.5 ——
    而一个数只要被扰动不到 0.5，四舍五入的结果就不会变。
    所以<b>圆外那个根决定了长期行为，圆内那个根只是在凑零头</b>。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 100%;
    max-width: 680px;
    margin: 0 auto;
  }
  canvas {
    width: 100%;
    max-width: 680px;
    display: block;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 16px;
    font-size: 13.5px;
    color: var(--fg-mute);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
    margin-right: -8px;
  }
  .c1 {
    background: #4dd2ff;
    box-shadow: 0 0 8px rgba(77, 210, 255, 0.6);
  }
  .c2 {
    background: #ffd166;
    box-shadow: 0 0 8px rgba(255, 209, 102, 0.6);
  }
  .legend b {
    color: var(--fg-dim);
    font-weight: 600;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
  }
  .f {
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
    color: var(--a1);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14px;
  }
  .v.ok {
    color: var(--ok);
    font-size: 14px;
  }
  .hint {
    font-size: 14px;
    line-height: 1.8;
    color: var(--fg-mute);
    margin: 0;
  }
  .hint :global(b) {
    color: var(--fg-dim);
    font-weight: 600;
  }
</style>
