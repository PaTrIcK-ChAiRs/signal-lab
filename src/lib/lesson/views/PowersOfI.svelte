<script lang="ts">
  /**
   * i 的幂 —— 「乘 i 就是转 90°」这件事的唯一证据。
   *
   * 这一屏要破掉的是一个习惯：把 i 当成一个「数」。
   * 一旦当成数，i² = −1 就开始像魔法；一旦当成「转 90°」，它就只是废话——
   * 转两次 90° 当然朝向反面。
   *
   * 所以这里刻意不写公式，只做一件事：让你按 n，看箭头一格一格转。
   * 右上角同步显示 i^n 的代数值，让两条线在脑子里接上。
   */
  import Slider from '$ui/Slider.svelte';
  import { powersOfI } from '$core/phasor.ts';

  const TWO_PI = Math.PI * 2;
  const PAD = 16;
  const H = 340;
  const VIEW_W = 620;

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(620);

  /** 当前转了几次 90°。0..8 刚好让「转回自己」这件事被看见两次 */
  let n = $state(1);

  const pts = powersOfI(9);

  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 620;
      if (w > 0) width = w;
    });
    ro.observe(host);
    return () => ro.disconnect();
  });

  let drawRaf = 0;
  const schedule = () => {
    if (drawRaf) return;
    drawRaf = requestAnimationFrame(() => {
      drawRaf = 0;
      draw();
    });
  };

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));

    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(H * dpr);
    }
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, H);

    const cs = getComputedStyle(document.documentElement);
    const a1 = cs.getPropertyValue('--a1').trim() || '#4dd2ff';
    const a2 = cs.getPropertyValue('--a2').trim() || '#ff6ec7';
    const a3 = cs.getPropertyValue('--a3').trim() || '#ffd166';
    const lineCol = cs.getPropertyValue('--line').trim() || '#1e293b';
    const muteCol = cs.getPropertyValue('--fg-mute').trim() || '#5a6b85';
    const fgCol = cs.getPropertyValue('--fg').trim() || '#e6edf7';

    const R = Math.min(H / 2 - 34, cssW * 0.3);
    const cx = cssW / 2;
    const cy = H / 2;

    // ── 坐标轴 ──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 14, cy);
    ctx.lineTo(cx + R + 14, cy);
    ctx.moveTo(cx, cy - R - 14);
    ctx.lineTo(cx, cy + R + 14);
    ctx.stroke();
    ctx.restore();

    // ── 单位圆 ──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // ── 已经走过的路（淡），再画当前的箭头 ──
    const cur = pts[n % 4];

    // 走过的轨迹：从 1 出发，每步一段弦
    ctx.save();
    ctx.strokeStyle = a2;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let k = 0; k < Math.min(n, 8); k++) {
      const p0 = pts[k];
      const p1 = pts[k + 1];
      if (k === 0) ctx.moveTo(cx + p0.re * R, cy - p0.im * R);
      ctx.lineTo(cx + p1.re * R, cy - p1.im * R);
    }
    ctx.stroke();
    ctx.restore();

    // 四个落脚点
    const labels = ['1', 'i', '−1', '−i'];
    for (let k = 0; k < 4; k++) {
      const p = pts[k];
      const px = cx + p.re * R;
      const py = cy - p.im * R;
      const active = n % 4 === k;
      ctx.save();
      ctx.fillStyle = active ? a3 : muteCol;
      ctx.shadowColor = active ? a3 : 'transparent';
      ctx.shadowBlur = active ? 10 : 0;
      ctx.beginPath();
      ctx.arc(px, py, active ? 4.4 : 2.8, 0, TWO_PI);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.font = '14px "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = active ? a3 : muteCol;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 标签往外推 16px，避免压住点
      const ox = Math.cos((k * Math.PI) / 2) * 17;
      const oy = -Math.sin((k * Math.PI) / 2) * 17;
      ctx.fillText(labels[k], px + ox, py + oy);
      ctx.restore();
    }

    // ── 主箭头 ──
    const px = cx + cur.re * R;
    const py = cy - cur.im * R;

    ctx.save();
    ctx.strokeStyle = a1;
    ctx.shadowColor = a1;
    ctx.shadowBlur = 7;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();

    const ang = Math.atan2(py - cy, px - cx);
    const head = 9;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - head * Math.cos(ang - 0.4), py - head * Math.sin(ang - 0.4));
    ctx.lineTo(px - head * Math.cos(ang + 0.4), py - head * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fillStyle = a1;
    ctx.fill();
    ctx.restore();

    // ── 箭头旁的「这一步转了 90°」弧 ──
    if (n >= 1) {
      const from = ((Math.min(n, 8) - 1) * Math.PI) / 2;
      ctx.save();
      ctx.strokeStyle = a3;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.32, -from, -from - Math.PI / 2, true);
      ctx.stroke();

      const midAng = -from - Math.PI / 4;
      ctx.font = '12.5px "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillStyle = a3;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×i', cx + Math.cos(midAng) * R * 0.46, cy + Math.sin(midAng) * R * 0.46);
      ctx.restore();
    }

    // ── 右上角：i^n 的代数值 ──
    ctx.save();
    ctx.font = '15px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = fgCol;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const shown = n % 4;
    const sup = shown === 0 ? '⁰' : shown === 1 ? '¹' : shown === 2 ? '²' : '³';
    const ang2 = (n % 4) * 90;
    ctx.globalAlpha = 0.9;
    ctx.fillText(`i${sup} = ${labels[shown] === '1' ? '1' : labels[shown]}`, 12, 10);

    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = muteCol;
    ctx.textAlign = 'right';
    ctx.fillText(`总角度 ${ang2}°`, cssW - 12, 12);
    ctx.restore();

    void a2;
  };

  $effect(() => {
    void n;
    void width;
    schedule();
  });

  const shown = $derived(n % 4);
  const label = $derived(['1', 'i', '−1', '−i'][shown]);
  const caption = $derived(
    shown === 0
      ? '转了整整 4 次 90°，回到起点——所以 i⁴ = 1'
      : shown === 2
        ? '转两次 90°，正好朝向反面——这就是 i² = −1'
        : '每转一次 90°，就乘一个 i'
  );
</script>

<div class="pow" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <Slider
    label="乘了几次 i"
    bind:value={n}
    min={0}
    max={8}
    step={1}
    format={(v) => `${v} 次（${(v % 4) * 90}°）`}
    ticks={[
      { v: 0, label: '0' },
      { v: 2, label: '2' },
      { v: 4, label: '4' },
      { v: 8, label: '8' },
    ]}
  />

  <div class="row">
    <span class="eq mono">i<sup>{['0', '1', '2', '3'][shown]}</sup> = {label}</span>
    <span class="cap">{caption}</span>
  </div>
</div>

<style>
  .pow {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 620px;
    margin: 0 auto;
    width: 100%;
  }

  canvas {
    width: 100%;
    max-width: 620px;
    display: block;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 14px;
  }

  .eq {
    font-size: 17px;
    color: var(--a3);
  }

  .eq sup {
    font-size: 0.7em;
  }

  .cap {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--fg-mute);
    flex: 1;
    min-width: 180px;
  }
</style>
