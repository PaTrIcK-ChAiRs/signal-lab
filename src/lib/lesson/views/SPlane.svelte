<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import type { Series, PlotMarker } from '$ui/plot-types.ts';

  /**
   * 拖一个极点，看它长出来的那条曲线。
   *
   * 这一屏只讲一件事：**极点的实部就是包络的指数**。
   *   h(t) ∝ e^{σt} · sin(ωt)
   * 横坐标 σ 管「每一秒乘多少」，纵坐标 ω 管「一秒转几圈」。
   *
   * 所以归一化方式特意选成「除以 t=0 时刻的振幅」，让纵轴直接就是 e^{σt}：
   * 曲线被关在 ±e^{σt} 这个喇叭口里，往左拖喇叭口收，往右拖喇叭口张。
   * 不画阶跃响应——那是下一屏（ζ / ωₙ 三联）的活，这里画多了反而分散。
   *
   * 拖拽只在上半平面进行（ω 有下限 1 rad/s）：这样极点永远是共轭对里那个上半的，
   * 对应的时域一定是「振荡」，不会退化成两个指数相加——那需要另一个视角来讲。
   */

  const VIEW_W = 660;
  const H = 300;
  const PAD = 16;

  // s 平面坐标范围（rad/s）。宽高比按画布区域算，保证等比例：
  // 如果只按宽度定范围，画出来的角度会被拉扁，「ωₙ 是到原点的距离」这句话就看不出来了。
  const RE_MIN = -48;
  const RE_MAX = 16;
  const IM_MAX = 26.2;

  let sigma = $state(-1.2);
  let omega = $state(12);

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;
  let dragging = false;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

  /** 由拖动的 (σ, ω) 反推 ζ 与 ωₙ —— 就是「极点到原点的距离」和「离虚轴多远」 */
  const wn = $derived(Math.hypot(sigma, omega));
  const zeta = $derived(-sigma / wn);
  const unstable = $derived(sigma > 1e-6);
  const marginal = $derived(Math.abs(sigma) <= 1e-6);

  /** 时间窗：既要装下一个周期，又不要在已经衰减完的地方画空白 */
  const tWin = $derived.by(() => {
    const byWave = 18 / omega; // ≈ 3 个周期
    const byEnv = Math.abs(sigma) > 0.2 ? 5 / Math.abs(sigma) : 6;
    return Math.min(3, Math.max(0.12, Math.min(byWave, byEnv)));
  });

  const N_PTS = 720;
  const tAxis = $derived.by(() => {
    const t = new Float64Array(N_PTS);
    for (let i = 0; i < N_PTS; i++) t[i] = (i / (N_PTS - 1)) * tWin;
    return t;
  });

  /** 归一化冲激响应：e^{σt}·sin(ωt)。纵轴因此就是「包络 × 正弦」本身。 */
  const wave = $derived.by(() => {
    const y = new Float64Array(N_PTS);
    for (let i = 0; i < N_PTS; i++) {
      const t = tAxis[i];
      y[i] = Math.exp(sigma * t) * Math.sin(omega * t);
    }
    return y;
  });

  const env = $derived.by(() => {
    const hi = new Float64Array(N_PTS);
    const lo = new Float64Array(N_PTS);
    for (let i = 0; i < N_PTS; i++) {
      const e = Math.exp(sigma * tAxis[i]);
      hi[i] = e;
      lo[i] = -e;
    }
    return { hi, lo };
  });

  const yMax = $derived.by(() => {
    let m = 1;
    for (let i = 0; i < N_PTS; i++) {
      const a = Math.abs(wave[i]);
      if (a > m) m = a;
    }
    return m * 1.12;
  });

  const series: Series[] = $derived([
    { data: env.hi, x: tAxis, color: '#ffd166', width: 1.1, dash: [4, 4], alpha: 0.75 },
    { data: env.lo, x: tAxis, color: '#ffd166', width: 1.1, dash: [4, 4], alpha: 0.75 },
    { data: wave, x: tAxis, color: '#4dd2ff', width: 2.2, glow: true }
  ]);

  const markers: PlotMarker[] = $derived([
    { x: tAxis[N_PTS - 1], y: wave[N_PTS - 1], color: '#4dd2ff' }
  ]);

  const cycleSec = $derived((2 * Math.PI) / omega);
  const halfLife = $derived(Math.abs(sigma) > 1e-6 ? Math.LN2 / Math.abs(sigma) : Infinity);

  // ---------- s 平面绘制 ----------
  const sx = (re: number, x0: number, scale: number): number => x0 + (re - RE_MIN) * scale;
  const sy = (im: number, cy: number, scale: number): number => cy - im * scale;

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const planeW = narrow ? cssW - PAD * 2 : Math.min(300, cssW * 0.46);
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
    const cFgDim = cssVar('--fg-dim', '#8b9ab3');
    const cMute = cssVar('--fg-mute', '#5a6b85');

    const boxW = narrow ? planeW : Math.min(300, cssW * 0.46);
    const boxH = boxW * 0.82;
    const x0 = PAD;
    const y0 = PAD + (cssH - boxH) / 2;
    const scale = boxW / (RE_MAX - RE_MIN);
    const cx = sx(0, x0, scale);
    const cy = sy(0, y0 + boxH / 2, scale);
    const topY = y0;
    const botY = y0 + boxH;

    // 左半平面阴影：这是「稳定区」，也是整站一直在说的那个「圆内」的连续版
    ctx.fillStyle = 'rgba(77,210,255,0.055)';
    ctx.fillRect(x0, topY, cx - x0, boxH);
    // 右半平面：不稳定区
    ctx.fillStyle = 'rgba(255,110,199,0.06)';
    ctx.fillRect(cx, topY, x0 + boxW - cx, boxH);

    // 坐标轴
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + boxW, cy);
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, botY);
    ctx.stroke();

    // 单位圆？不画。s 平面没有单位圆，这是它和 z 平面最大的外观差别——
    // 稳定性在这里是「左半平面」，不是一个圆。下一屏的映射动画会把这件事接上。

    // 刻度
    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const re of [-40, -20, 20]) {
      const px = sx(re, x0, scale);
      if (px < x0 + 8 || px > x0 + boxW - 8) continue;
      ctx.fillText(String(re), px, cy + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const polePy = sy(omega, cy, scale);
    for (const im of [-20, -10, 10, 20]) {
      const py = sy(im, cy, scale);
      if (py < topY + 6 || py > botY - 6) continue;
      // 刻度短线：即使数字被让开，轴上也还留着一个记号，读数不会断档
      ctx.save();
      ctx.strokeStyle = 'rgba(139,154,179,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 1, py);
      ctx.lineTo(cx - 7, py);
      ctx.stroke();
      ctx.restore();
      // 极点拖着圆环走，正好压在某个刻度上时把那个数字让开——
      // 字被圆盖住半截，比缺一个刻度更像渲染坏了
      if (Math.abs(py - polePy) < 16) continue;
      ctx.fillText(String(im), cx - 9, py);
    }

    // 轴名
    ctx.fillStyle = cFgDim;
    ctx.font = '12.5px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('σ（实部：每秒钟的衰减或增长）', x0 + 4, cy - 9);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('jω', cx + 5, topY + 2);
    ctx.fillStyle = cMute;
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    // 两个半平面各自的底色区域宽度差很多（左 48 右 16），长标签会横跨分界线，
    // 看起来像是贴错了区域。只留两个字，正好各自落在自己的底色里。
    ctx.fillText('衰减', x0 + 6, botY - 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,110,199,0.85)';
    ctx.fillText('发散', x0 + boxW - 6, botY - 20);

    // 半径线（ωₙ）与角度弧（ζ）
    const px = sx(sigma, x0, scale);
    const py = sy(omega, cy, scale);
    ctx.strokeStyle = 'rgba(255,209,102,0.55)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);
    // 到虚轴的投影：这一段就是 σ
    ctx.strokeStyle = 'rgba(255,110,199,0.5)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(cx, py);
    ctx.stroke();

    // 共轭极点（下半平面那个是镜像，画淡一点）
    ctx.fillStyle = 'rgba(77,210,255,0.35)';
    ctx.beginPath();
    ctx.arc(px, sy(-omega, cy, scale), 3.4, 0, Math.PI * 2);
    ctx.fill();

    // 当前极点
    ctx.save();
    ctx.shadowColor = unstable ? cA2 : cA1;
    ctx.shadowBlur = 14;
    ctx.fillStyle = unstable ? cA2 : cA1;
    ctx.beginPath();
    ctx.arc(px, py, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = unstable ? cA2 : cA1;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;


    // 右侧（宽屏）：把 t=0 的振幅、包络指数直接写在图旁边
    if (!narrow) {
      const tx = x0 + boxW + 22;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = cFgDim;
      ctx.font = '13px "Microsoft YaHei", sans-serif';
      ctx.fillText('时域长这样：', tx, topY + 6);
      ctx.fillStyle = cA3;
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      // canvas 不做上标，只能手动缩一号再抬高——直接写 e^σt 会看起来像漏了渲染
      ctx.fillText('h(t) = e', tx, topY + 30);
      const wBase = ctx.measureText('h(t) = e').width;
      ctx.font = '9.5px "Cascadia Mono", Consolas, monospace';
      ctx.fillText('σt', tx + wBase + 1, topY + 25);
      const wSup = ctx.measureText('σt').width;
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      ctx.fillText('· sin(ωt)', tx + wBase + wSup + 3, topY + 30);
      ctx.fillStyle = cMute;
      ctx.font = '12.5px "Microsoft YaHei", sans-serif';
      ctx.fillText('（除以了 t=0 的振幅，', tx, topY + 56);
      ctx.fillText('  所以纵轴就是包络本身）', tx, topY + 76);
      ctx.fillStyle = unstable ? cA2 : cA1;
      ctx.font = '14px "Cascadia Mono", Consolas, monospace';
      ctx.fillText(`σ = ${sigma.toFixed(1)}`, tx, topY + 110);
      ctx.fillText(`ω = ${omega.toFixed(1)}`, tx, topY + 134);
      ctx.fillStyle = cFgDim;
      ctx.font = '12.5px "Microsoft YaHei", sans-serif';
      ctx.fillText(unstable ? 'σ > 0：包络在涨' : marginal ? 'σ = 0：包络是常数' : 'σ < 0：包络在收', tx, topY + 164);
    }
  };

  const toData = (ev: PointerEvent): { s: number; w: number } => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / Math.max(1, Math.min(width, VIEW_W));
    const px = (ev.clientX - rect.left) / scaleX;
    const py = (ev.clientY - rect.top) / scaleX;
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const boxW = narrow ? cssW - PAD * 2 : Math.min(300, cssW * 0.46);
    const boxH = boxW * 0.82;
    const x0 = PAD;
    const y0 = PAD + (H - boxH) / 2;
    const scale = boxW / (RE_MAX - RE_MIN);
    const cx = x0 + (0 - RE_MIN) * scale;
    const cy = y0 + boxH / 2;
    return {
      s: clamp(RE_MIN + ((px - x0) / scale), RE_MIN, RE_MAX),
      w: clamp((cy - py) / scale, 1, IM_MAX)
    };
  };

  const hitPole = (ev: PointerEvent): boolean => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / Math.max(1, Math.min(width, VIEW_W));
    const px = (ev.clientX - rect.left) / scaleX;
    const py = (ev.clientY - rect.top) / scaleX;
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const boxW = narrow ? cssW - PAD * 2 : Math.min(300, cssW * 0.46);
    const boxH = boxW * 0.82;
    const x0 = PAD;
    const y0 = PAD + (H - boxH) / 2;
    const scale = boxW / (RE_MAX - RE_MIN);
    const cx = x0 + (0 - RE_MIN) * scale;
    const cy = y0 + boxH / 2;
    const poleX = x0 + (sigma - RE_MIN) * scale;
    const poleY = cy - omega * scale;
    return Math.hypot(px - poleX, py - poleY) < 26;
  };

  const onDown = (ev: PointerEvent) => {
    if (!hitPole(ev)) return;
    dragging = true;
    canvas.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  };

  const onMove = (ev: PointerEvent) => {
    if (!dragging) return;
    const d = toData(ev);
    sigma = Math.round(d.s * 10) / 10;
    omega = Math.round(d.w * 10) / 10;
  };

  const onUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      /* 指针已经不在画布上时 release 会抛，忽略即可 */
    }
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
    void sigma;
    void omega;
    void width;
    schedule();
  });
</script>

<div class="root" bind:this={host}>
  <canvas
    bind:this={canvas}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}
  ></canvas>

  <Plot
    series={series}
    markers={markers}
    height={186}
    yMin={-yMax}
    yMax={yMax}
    yTicks={2}
    xTicks={4}
    vGrid
    xLabel="时间（秒）"
    yLabel="h(t)"
    pad={{ l: 48, r: 16, t: 14, b: 40 }}
    formatX={(v) => v.toFixed(2)}
    formatY={(v) => v.toFixed(1)}
  />

  <p class="legend">
    <span class="sw c1"></span>青色 = 归一化冲激响应
    <span class="sw c2"></span>黄色虚线 = 包络 ±e<sup>σt</sup>
  </p>

  <div class="facts">
    <div class="f"><span class="k">实部 σ</span><span class="v" class:bad={unstable}>{sigma.toFixed(1)}</span></div>
    <div class="f"><span class="k">虚部 ω</span><span class="v">{omega.toFixed(1)}</span></div>
    <div class="f"><span class="k">到原点的距离 ωₙ</span><span class="v">{wn.toFixed(1)}</span></div>
    <div class="f"><span class="k">阻尼比 ζ = −σ/ωₙ</span><span class="v">{zeta.toFixed(2)}</span></div>
    <div class="f"><span class="k">一个周期</span><span class="v dim">{cycleSec.toFixed(2)} s</span></div>
    <div class="f">
      <span class="k">包络减半要多久</span>
      <span class="v dim">{halfLife === Infinity ? '永远不减（σ = 0）' : halfLife.toFixed(2) + ' s'}</span>
    </div>
    <div class="f">
      <span class="k">稳定性</span>
      <span class="v small" class:bad={unstable}>{unstable ? '会发散（在右半平面）' : marginal ? '等幅振荡（在虚轴上）' : '会衰减（在左半平面）'}</span>
    </div>
  </div>

  <p class="hint">
    拖左边那张图里的圆点。上下拖动改变 <b>振荡多快</b>，左右拖动改变 <b>衰减多快</b>。
    两条黄色虚线之间的喇叭口就是包络，它的指数正好是极点的横坐标 σ。
    把点拖过竖轴试试——包络会从一开始就往外张。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 100%;
    max-width: 660px;
    margin: 0 auto;
  }
  canvas {
    width: 100%;
    max-width: 660px;
    display: block;
    touch-action: none;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
  }
  .legend {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
    font-size: 13px;
    color: var(--fg-mute);
    margin: 0;
  }
  .sw {
    width: 16px;
    height: 2px;
    border-radius: 2px;
    display: inline-block;
  }
  .sw.c1 {
    background: var(--a1);
    box-shadow: 0 0 6px rgba(77, 210, 255, 0.5);
  }
  .sw.c2 {
    background: var(--a3);
    opacity: 0.8;
  }
  /* 上标不能撑开行高，否则图例这一行会比别处松 */
  .legend :global(sup) {
    font-size: 0.72em;
    line-height: 0;
    position: relative;
    top: -0.42em;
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
  .v.small {
    font-family: var(--font-sans);
    font-size: 14px;
    color: var(--fg-dim);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14px;
  }
  .v.bad,
  .v.small.bad {
    color: var(--a2);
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
  @media (max-width: 560px) {
    .facts {
      gap: 14px;
    }
  }
</style>
