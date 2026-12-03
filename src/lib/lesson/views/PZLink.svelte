<script lang="ts">
  import {
    freqzFromPZ,
    logSpaced,
    type PZ
  } from '$core/filters.ts';

  /**
   * 极点和单位圆：频率响应是从哪来的。
   *
   * 这一屏要回答的是「为什么 Q 一高，某个频率就被抬起来」。
   * 答案在复平面上：H(e^{jω}) 是「从每个极点指向单位圆上那一点」的距离
   * 与「从每个零点指向那一点」的距离之比。ω 走到极点正上方时，
   * 分母那一段最短 → 比值最大 → 峰。
   *
   * 所以峰不是滤波器"想做"出来的，是极点离单位圆太近的几何后果。
   * 距离缩短一半，幅度就翻一倍——这条规律对任何二阶系统都成立，
   * 也因此第 7 课讲 z 变换时，可以直接拖极点来设计滤波器。
   *
   * 零点固定放在 z = −1（Nyquist），这是低通的标准配置：
   * 在那个位置分母被拉得很长，高频就掉下去了。
   */

  const VIEW_W = 640;
  // 322 而不是 300：横轴标题在 fy1 + 22，10.5px 的字还要再往下占 11px，
  // 300 会把标题的最后一行切掉。
  const WIDE_H = 322;
  const NARROW_H = 470;
  const PAD = 14;

  let r = $state(0.92); // 极点半径
  let theta = $state(0.31); // 极点角度（弧度，0..π）

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;
  let dragging = false;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const poles: PZ[] = [];
  const zeros: PZ[] = [];

  /** 两个共轭极点 + 一个双零点在 z = −1 */
  const pz = $derived.by(() => {
    const p: PZ[] = [
      { re: r * Math.cos(theta), im: r * Math.sin(theta) },
      { re: r * Math.cos(theta), im: -r * Math.sin(theta) }
    ];
    const z: PZ[] = [
      { re: -1, im: 0 },
      { re: -1, im: 0 }
    ];
    return { p, z };
  });

  /** 频响：归一化到 DC，所以低频永远是 1（0 dB） */
  const resp = $derived.by(() => {
    const N = 360;
    const out = freqzFromPZ(pz.p, pz.z, N, 1);
    // 归一化到 ω=0
    const dcMag = out.mag[0] || 1;
    const db = new Float64Array(N);
    let peak = 0;
    let peakAt = 0;
    for (let i = 0; i < N; i++) {
      const m = out.mag[i] / dcMag;
      db[i] = 20 * Math.log10(Math.max(m, 1e-9));
      if (db[i] > peak) {
        peak = db[i];
        peakAt = i;
      }
    }
    return { db, peak, peakAt, w: out.w };
  });

  const peakDb = $derived(resp.peak);

  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const H = narrow ? NARROW_H : WIDE_H;
    if (
      canvas.width !== Math.round(cssW * dpr) ||
      canvas.height !== Math.round(H * dpr)
    ) {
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

    // 左：复平面；右：频响。窄屏改成上下。
    const leftW = narrow ? cssW : Math.min(268, cssW * 0.42);
    const leftH = narrow ? cssW : WIDE_H;
    const pzCx = PAD + leftW / 2;
    const pzCy = narrow ? PAD + leftW / 2 : H / 2;
    const R = Math.max(58, Math.min(leftW, leftH) / 2 - 34);

    // ── 复平面 ─────────────────────────────
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pzCx - R - 16, pzCy);
    ctx.lineTo(pzCx + R + 16, pzCy);
    ctx.moveTo(pzCx, pzCy - R - 16);
    ctx.lineTo(pzCx, pzCy + R + 16);
    ctx.stroke();

    // 单位圆
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = cDim;
    ctx.beginPath();
    ctx.arc(pzCx, pzCy, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;

    // 单位圆上对应当前峰值的点
    const projA = resp.peakAt / 360 * Math.PI;
    const ux = pzCx + R * Math.cos(projA);
    const uy = pzCy - R * Math.sin(projA);

    // 从极点到单位圆那一点的连线（H 的分母长度）
    for (const p of pz.p) {
      const px = pzCx + R * p.re;
      const py = pzCy - R * p.im;
      ctx.strokeStyle = cA2;
      ctx.globalAlpha = 0.34;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ux, uy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // 零点（×）
    for (const z of pz.z) {
      const zx = pzCx + R * z.re;
      const zy = pzCy - R * z.im;
      ctx.strokeStyle = cA3;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.9;
      const s = 5;
      ctx.beginPath();
      ctx.moveTo(zx - s, zy - s);
      ctx.lineTo(zx + s, zy + s);
      ctx.moveTo(zx + s, zy - s);
      ctx.lineTo(zx - s, zy + s);
      ctx.stroke();
    }

    // 极点（实心圆）
    for (const p of pz.p) {
      const px = pzCx + R * p.re;
      const py = pzCy - R * p.im;
      ctx.fillStyle = cA2;
      ctx.shadowBlur = 10;
      ctx.shadowColor = cA2;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // 拖动提示环（上半平面那个极点外圈）
    const hx = pzCx + R * (r * Math.cos(theta));
    const hy = pzCy - R * (r * Math.sin(theta));
    ctx.strokeStyle = cA1;
    ctx.globalAlpha = dragging ? 0.85 : 0.42;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 角标文字
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('实轴', pzCx + R + 6, pzCy + 4);
    ctx.textAlign = 'left';
    ctx.fillText('虚轴', pzCx + 4, pzCy - R - 22);

    // ── 右：频响曲线 ────────────────────────
    const fx0 = narrow ? PAD + 42 : leftW + PAD + 30;
    const fx1 = cssW - PAD - 10;
    const fy0 = narrow ? leftH + 24 : 26;
    const fy1 = (narrow ? NARROW_H : WIDE_H) - 44;
    const fW = Math.max(40, fx1 - fx0);
    const fH = Math.max(40, fy1 - fy0);

    const dbLo = -40;
    const dbHi = 24;
    const yOf = (db: number): number =>
      fy1 - ((db - dbLo) / (dbHi - dbLo)) * fH;
    const xOf = (omega: number): number => fx0 + (omega / Math.PI) * fW;

    // 网格
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let db = 24; db >= dbLo; db -= 12) {
      const py = yOf(db);
      ctx.globalAlpha = db === 0 ? 0.5 : 0.26;
      ctx.beginPath();
      ctx.moveTo(fx0, py);
      ctx.lineTo(fx1, py);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = db === 0 ? cDim : cMute;
      ctx.fillText(`${db}`, fx0 - 7, py);
    }

    // 曲线
    const path = new Path2D();
    for (let i = 0; i < resp.db.length; i++) {
      const px = xOf(resp.w[i]);
      const py = yOf(Math.max(dbLo - 4, resp.db[i]));
      if (i === 0) path.moveTo(px, py);
      else path.lineTo(px, py);
    }
    ctx.strokeStyle = cA1;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 4.7;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.1;
    ctx.stroke(path);

    // 峰值标记
    if (peakDb > 1) {
      const px = xOf(resp.w[resp.peakAt]);
      const py = yOf(peakDb);
      ctx.strokeStyle = cA3;
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(px, fy0);
      ctx.lineTo(px, fy1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = cA3;
      ctx.shadowBlur = 8;
      ctx.shadowColor = cA3;
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      ctx.fillText(`+${peakDb.toFixed(1)} dB`, px + 7, py - 4);
    }

    // 横轴
    ctx.fillStyle = cMute;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    for (const [om, lab] of [
      [0, '0'],
      [Math.PI / 4, 'π/4'],
      [Math.PI / 2, 'π/2'],
      [(3 * Math.PI) / 4, '3π/4'],
      [Math.PI, 'π']
    ] as [number, string][]) {
      ctx.fillText(lab, xOf(om), fy1 + 7);
    }
    ctx.fillText('频率 ω（0 = 直流，π = Nyquist）', fx0 + fW / 2, fy1 + 22);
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

  /** 把指针位置翻译成 (r, θ)：只认上半平面那个极点附近 */
  const toPolar = (ev: PointerEvent): { rr: number; th: number } | null => {
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 560;
    const leftW = narrow ? cssW : Math.min(268, cssW * 0.42);
    const leftH = narrow ? cssW : WIDE_H;
    const cx = PAD + leftW / 2;
    const cy = narrow ? PAD + leftW / 2 : (narrow ? NARROW_H : WIDE_H) / 2;
    const R = Math.max(58, Math.min(leftW, leftH) / 2 - 34);
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const dx = (x - cx) / R;
    const dy = -(y - cy) / R;
    return { rr: Math.hypot(dx, dy), th: Math.atan2(dy, dx) };
  };

  const onDown = (ev: PointerEvent) => {
    const p = toPolar(ev);
    if (!p) return;
    const hx = r * Math.cos(theta);
    const hy = r * Math.sin(theta);
    const d = Math.hypot(p.rr * Math.cos(p.th) - hx, p.rr * Math.sin(p.th) - hy);
    if (d > 0.22) return; // 只有点在极点附近才开始拖
    dragging = true;
    canvas.setPointerCapture(ev.pointerId);
  };

  const onMove = (ev: PointerEvent) => {
    if (!dragging) return;
    const p = toPolar(ev);
    if (!p) return;
    r = Math.min(0.995, Math.max(0.35, p.rr));
    theta = Math.min(Math.PI - 0.04, Math.max(0.04, p.th));
  };

  const onUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
  };
</script>

<div class="root" bind:this={host}>
  <canvas
    bind:this={canvas}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}></canvas>

  <div class="facts">
    <div class="f">
      <span class="k">极点半径 r</span>
      <span class="v">{r.toFixed(3)}</span>
    </div>
    <div class="f">
      <span class="k">离单位圆还剩</span>
      <span class="v" class:warn={1 - r < 0.05}>{(1 - r).toFixed(3)}</span>
    </div>
    <div class="f">
      <span class="k">峰有多高</span>
      <span class="v" class:warn={peakDb > 6}>{peakDb > 0.5 ? '+' : ''}{peakDb.toFixed(1)} dB</span>
    </div>
    <div class="f">
      <span class="k">峰在这个频率</span>
      <span class="v dim">{((theta / Math.PI) * 100).toFixed(0)}% 到 Nyquist</span>
    </div>
  </div>

  <p class="hint">
    拖动单位圆里那个点。注意看两个读数：<strong>离圆越近，峰越高</strong>。r 从 0.9 挪到 0.99，
    距离只剩十分之一，峰却高了三倍多——因为 H 是距离的倒数，而 dB 又是取对数。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
  }
  canvas {
    width: 100%;
    max-width: 640px;
    display: block;
    touch-action: none;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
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
    font-size: 13px;
    color: var(--fg-mute);
  }
  .v {
    font-family: var(--font-mono);
    font-size: 16px;
    color: var(--a1);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14.5px;
  }
  .v.warn {
    color: var(--a2);
    text-shadow: 0 0 10px rgba(255, 110, 199, 0.4);
  }
  .hint {
    font-size: 14px;
    line-height: 1.78;
    color: var(--fg-mute);
    margin: 0;
  }
  .hint :global(strong) {
    color: var(--fg-dim);
    font-weight: 600;
    box-shadow: inset 0 -1px 0 0 rgba(77, 210, 255, 0.42);
  }
</style>
