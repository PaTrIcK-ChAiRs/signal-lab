<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { poleSequence, beatsPerCycle } from '$core/zplane.ts';

  /**
   * 一对共轭极点长出来的序列：rⁿ·cos(θn)。
   *
   * 这一屏补上上一屏缺的那一半。反馈系数是负数时会翻符号，但翻出来的
   * 是「+1, −0.5, +0.25…」这种越来越小的锯齿，不是真正的振荡。
   * 真正的振荡需要一对共轭极点：它们的实部是衰减包络，虚部是旋转。
   *
   * 关键是让人看到两个旋钮各管一件事：
   *   r（离圆心多远）只决定「衰减多快」，也就是包络；
   *   θ（转了多少度）只决定「一拍摆多远」，也就是音高。
   * 而且这两个旋钮互不干扰 —— 这正是为什么设计滤波器时可以分开调。
   *
   * 包络线（虚线）单独画出来，是因为学生常常只盯着振荡曲线看形状，
   * 看不出「它在衰减」。有了包络，r < 1 是「曲线被关进一个越来越窄的管子」，
   * r > 1 是「管子越来越宽」，一眼就分辨得出来。
   */

  const VIEW_W = 660;
  const H_WIDE = 214;
  // 窄屏是上下排：圆在上面（cy=106、R≈76，圆底在 182），波形在下面。
  // 波形区的标题画在 ty0−8，而圆底那行「单位圆」画在 189 —— 320 高时两者差不到 7px，
  // 实测直接叠在一起。所以高度加到 420，并把波形区整体下移到 234 起，
  // 让「单位圆」「x[n] = …」两行之间留出 20px 以上的空气。
  const H_NARROW = 420;
  const PAD = 14;
  const N = 48;

  let r = $state(0.93);
  let theta = $state(0.42);
  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const seq = $derived(poleSequence(r, theta, N));

  /** 包络：±rⁿ */
  const envelope = $derived.by(() => {
    const hi = new Float64Array(N);
    const lo = new Float64Array(N);
    let v = 1;
    for (let i = 0; i < N; i++) {
      hi[i] = v;
      lo[i] = -v;
      v *= r;
    }
    return { hi, lo };
  });

  const yBound = $derived(Math.max(1.05, Math.pow(r, N - 1)) * 1.1);
  const cycle = $derived(beatsPerCycle(theta));
  const stable = $derived(r < 1);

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

    const pzW = narrow ? cssW : Math.min(250, cssW * 0.38);
    const cx = PAD + pzW / 2;
    const cy = narrow ? 106 : H / 2;
    const R = narrow ? Math.min(76, (H - 150) / 2) : Math.min(62, H / 2 - 26);

    // 复平面
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 14, cy);
    ctx.lineTo(cx + R + 14, cy);
    ctx.moveTo(cx, cy - R - 14);
    ctx.lineTo(cx, cy + R + 14);
    ctx.stroke();

    // 单位圆
    ctx.globalAlpha = 0.66;
    ctx.strokeStyle = cDim;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 从原点到极点的半径（标出 r 与 θ）
    const pr = r * R;
    const p1x = cx + pr * Math.cos(theta);
    const p1y = cy - pr * Math.sin(theta);
    const p2x = cx + pr * Math.cos(theta);
    const p2y = cy + pr * Math.sin(theta);

    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = cA3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p1x, p1y);
    ctx.stroke();
    // 角度弧
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.3, 0, -theta, true);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 两个极点
    for (const [px, py] of [
      [p1x, p1y],
      [p2x, p2y]
    ]) {
      ctx.fillStyle = cA2;
      ctx.shadowBlur = 11;
      ctx.shadowColor = cA2;
      ctx.beginPath();
      ctx.arc(px, py, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    // 窄屏时圆底那行会被下面波形区的标题压住（两者相距不到 10px），
    // 所以窄屏把它收进圆里贴着左下角画，宽屏维持原来的圆外下方。
    if (narrow) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('单位圆', cx - R + 10, cy + R - 6);
    } else {
      ctx.fillText('单位圆', cx - R + 22, cy + R + 7);
    }
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = cA3;
    ctx.textAlign = 'left';
    ctx.fillText('θ', cx + R * 0.32, cy - 6);
    ctx.fillStyle = cA2;
    ctx.textAlign = 'center';
    ctx.fillText(`r = ${r.toFixed(2)}`, cx, cy - R - 6);

    // ── 右边：时域 ──────────────────────────
    const tx0 = narrow ? PAD + 44 : pzW + PAD + 26;
    const tx1 = cssW - PAD - 12;
    const ty0 = narrow ? 214 : 24;
    const ty1 = (narrow ? H_NARROW : H_WIDE) - 42;
    const tW = Math.max(50, tx1 - tx0);
    const tH = Math.max(40, ty1 - ty0);
    const yOf = (v: number): number => ty1 - ((v + yBound) / (2 * yBound)) * tH;
    const xOf = (i: number): number => tx0 + (i / (N - 1)) * tW;

    // 零线
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx0, yOf(0));
    ctx.lineTo(tx1, yOf(0));
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 包络（虚线）
    ctx.strokeStyle = cA3;
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.1;
    for (const arr of [envelope.hi, envelope.lo]) {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const px = xOf(i);
        const py = yOf(arr[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 序列（正负分色，用柱更清楚）
    const bw = Math.max(2, (tW / N) * 0.56);
    for (let i = 0; i < N; i++) {
      const v = seq[i];
      const y0 = yOf(0);
      const y1 = yOf(v);
      ctx.fillStyle = stable ? cA1 : cA2;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(xOf(i) - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0));
    }
    ctx.globalAlpha = 1;

    // 鼓包连线（画在柱子上，标出振动的轮廓）
    ctx.strokeStyle = stable ? cA1 : cA2;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const px = xOf(i);
      const py = yOf(seq[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = cMute;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('x[n] = rⁿ·cos(θn)', tx0, ty0 - 8);
    ctx.fillStyle = cA3;
    ctx.textAlign = 'right';
    ctx.fillText('虚线 = 包络 ±rⁿ', tx1, ty0 - 8);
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
    void r;
    void theta;
    void width;
    schedule();
  });
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="sliders">
    <Slider label="离圆心多远 r（管衰减）" bind:value={r} min={0.7} max={1.06} step={0.005}
      ticks={[{ v: 0.8, label: '0.8' }, { v: 0.95, label: '0.95' }, { v: 1, label: '1（边缘）' }]} />
    <Slider label="转了多少度 θ（管音高）" bind:value={theta} min={0.08} max={3.05} step={0.01}
      ticks={[{ v: 0.5, label: '慢' }, { v: 1.57, label: 'π/2' }, { v: 3.05, label: '快' }]} />
  </div>

  <div class="facts">
    <div class="f"><span class="k">一个周期几拍</span><span class="v">{cycle === Infinity ? '——' : cycle.toFixed(1)}</span></div>
    <div class="f"><span class="k">10 拍之后还剩</span><span class="v dim">{(Math.pow(r, 10) * 100).toFixed(1)}%</span></div>
    <div class="f"><span class="k">稳定性</span><span class="v small" class:warn={!stable}>{stable ? '会衰减（极点在圆内）' : '会发散（极点出了圆）'}</span></div>
  </div>

  <p class="hint">
    两个旋钮各管一件事：<b>r 决定包络，θ 决定音高</b>，互不干扰。
    把 r 拖到 1 以上，注意包络从「越收越紧」变成「越张越开」——
    曲子里的啸叫就是这么来的。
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
  }
  .sliders {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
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
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14px;
  }
  .v.warn {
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
</style>
