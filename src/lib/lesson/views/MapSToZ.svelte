<script lang="ts">
  import Slider from '$ui/Slider.svelte';
  import { mapSToZ } from '$core/laplace.ts';

  /**
   * 这一屏是整站的收口：z = e^{sT}。
   *
   * 前七课一直在离散世界里，第 7 课的稳定性判据是「极点在单位圆内」。
   * 这一课把连续世界接上来，它的判据是「极点在 s 平面的左半平面」。
   * 两种说法必须能对上，桥就是这个映射。
   *
   * 动画要讲的事只有一件，所以全屏只围绕它：
   *   **s 平面上无穷高的竖条（ω 从 −∞ 到 +∞）被卷成了一个圆。**
   * 具体说：ω 每走 2π/T，z 就绕完一圈回到原处。
   * 所以图上把 s 平面切成一条条高 2π/T 的横带（这里用 u = ωT/π 表示，
   * 每 2 个单位一条带），每条带都卷成**同一个** z 平面。
   *
   * 不画渐变式的「卷曲」形变——那种动画好看但看不清哪一点去了哪。
   * 改成「一个亮点在 s 平面往上走，另一个亮点在 z 平面上绕圈」，
   * 走完一条带、绕完一圈，关系立刻可数。
   */

  const VIEW_W = 660;
  const PAD = 14;

  // s 平面横轴（σ）的可视范围，单位 rad/s
  const SIG_MIN = -46;
  const SIG_MAX = 10;

  let sigma = $state(-6);
  let T = $state(0.02);
  let u = $state(0); // ω 的位置，单位 π/T：u=1 就表示 ω = π/T
  let playing = $state(false);
  let raf = 0;
  let last = 0;

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const ang = $derived(u * Math.PI); // 该点对应的 z 平面角度（弧度）
  const radius = $derived(Math.exp(sigma * T)); // 该点对应的 z 平面半径
  const zPt = $derived(mapSToZ({ re: sigma, im: (u * Math.PI) / T }, T));
  const laps = $derived(u / 2); // 已经绕了几圈

  /** 横向的 σ 轴在 z 平面变成「半径方向」：σ<0 收进圆内，σ>0 涨出圆外 */
  const radiusLabel = $derived(
    radius < 0.999 ? '落进圆内' : radius > 1.001 ? '涨到圆外' : '正好落在圆上'
  );

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const narrow = cssW < 580;

    const gap = 22;
    const boxW = narrow ? cssW - PAD * 2 : (cssW - PAD * 2 - gap) / 2;
    const sBoxH = narrow ? boxW * 0.82 : 300;
    const zBoxH = narrow ? boxW * 0.86 : 300;
    // 下方留给滑块与读数的空间由 DOM 处理，这里只管 canvas 自己的高度
    const H = narrow ? PAD + sBoxH + gap + zBoxH + PAD : PAD * 2 + Math.max(sBoxH, zBoxH);

    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(H * dpr);
    }
    canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, H);

    const cA1 = cssVar('--a1', '#4dd2ff');
    const cA2 = cssVar('--a2', '#ff6ec7');
    const cA3 = cssVar('--a3', '#ffd166');
    const cLine = cssVar('--line', '#1e293b');
    const cFgDim = cssVar('--fg-dim', '#8b9ab3');
    const cMute = cssVar('--fg-mute', '#5a6b85');

    // ---------- 左：s 平面 ----------
    const sx0 = PAD;
    const sy0 = narrow ? PAD : PAD;
    const sW = boxW;
    const sH = sBoxH;

    // 三条带，每条高 2 个 u 单位（= 2π/T 的 ω 跨度）
    const uToY = (uu: number): number => sy0 + sH / 2 - (uu / 3) * (sH / 2);
    const uLim = 3;

    // 带底纹：中间那条高亮，表示「这一条就够覆盖整个 z 平面」
    ctx.fillStyle = 'rgba(77,210,255,0.09)';
    ctx.fillRect(sx0, uToY(1), sW, uToY(-1) - uToY(1));
    ctx.fillStyle = 'rgba(255,209,102,0.045)';
    ctx.fillRect(sx0, uToY(3), sW, uToY(1) - uToY(3));
    ctx.fillRect(sx0, uToY(-1), sW, uToY(-3) - uToY(-1));

    // 带的分界线
    ctx.strokeStyle = 'rgba(77,210,255,0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const uu of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx0, uToY(uu));
      ctx.lineTo(sx0 + sW, uToY(uu));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 坐标轴：竖轴是 jω（x=0 处），横轴是 σ
    const sigmaToX = (sg: number): number => sx0 + ((sg - SIG_MIN) / (SIG_MAX - SIG_MIN)) * sW;
    const xZero = sigmaToX(0);
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx0, uToY(0));
    ctx.lineTo(sx0 + sW, uToY(0));
    ctx.moveTo(xZero, sy0);
    ctx.lineTo(xZero, sy0 + sH);
    ctx.stroke();

    // 左半平面淡淡的色块（稳定区）
    ctx.fillStyle = 'rgba(77,210,255,0.05)';
    ctx.fillRect(sx0, sy0, xZero - sx0, sH);
    ctx.fillStyle = 'rgba(255,110,199,0.055)';
    ctx.fillRect(xZero, sy0, sx0 + sW - xZero, sH);

    // 当前 σ 的竖线（也就是「沿着这条线往上走」）
    const xCur = sigmaToX(sigma);
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(xCur, sy0);
    ctx.lineTo(xCur, sy0 + sH);
    ctx.stroke();
    ctx.setLineDash([]);

    // 带上的采样点：每 0.5 个 u 一个点，点在 z 平面会重合
    ctx.fillStyle = 'rgba(139,154,179,0.5)';
    for (let uu = -uLim; uu <= uLim + 1e-9; uu += 0.5) {
      const yy = uToY(uu);
      if (yy < sy0 + 3 || yy > sy0 + sH - 3) continue;
      ctx.beginPath();
      ctx.arc(xCur, yy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前点
    const curY = uToY(u);
    ctx.save();
    ctx.shadowColor = cA3;
    ctx.shadowBlur = 14;
    ctx.fillStyle = cA3;
    ctx.beginPath();
    ctx.arc(xCur, curY, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // s 平面文字
    ctx.fillStyle = cFgDim;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('s 平面：连续世界', sx0 + sW / 2, sy0 + 2);
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'left';
    ctx.fillText('σ', sx0 + sW - 14, uToY(0) + 6);
    ctx.textAlign = 'left';
    ctx.fillText('jω', xZero + 5, sy0 + 20);
    ctx.fillStyle = 'rgba(77,210,255,0.9)';
    ctx.textAlign = 'left';
    // 往左让开中线：带的正中是那条竖虚线，字压上去会被采样点的圆点糊掉
    ctx.fillText('这条带 = 一整个 z 平面', sx0 + 12, uToY(0) + 10);
    ctx.fillStyle = cMute;
    ctx.fillText('每条带高 2π/T', sx0 + sW / 2, sy0 + sH - 18);

    // ---------- 右：z 平面 ----------
    const zx0 = narrow ? PAD : PAD + boxW + gap;
    const zy0 = narrow ? PAD + sBoxH + gap : PAD;
    const zW = boxW;
    const zH = zBoxH;
    const zcx = zx0 + zW / 2;
    const zcy = zy0 + zH / 2 + 6;
    const R = Math.min(zW, zH) * 0.36;

    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(zx0 + 8, zcy);
    ctx.lineTo(zx0 + zW - 8, zcy);
    ctx.moveTo(zcx, zy0 + 18);
    ctx.lineTo(zcx, zy0 + zH - 8);
    ctx.stroke();

    // 单位圆
    ctx.strokeStyle = 'rgba(77,210,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(zcx, zcy, R, 0, Math.PI * 2);
    ctx.stroke();

    // 当前半径圆（e^{σT}）
    const rr = Math.min(R * 3.2, R * radius);
    ctx.strokeStyle = 'rgba(255,209,102,0.45)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(zcx, zcy, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 所有带上的点在 z 平面的像：u 与 u+2 落在同一点，所以看起来是重合的亮点
    for (let uu = -uLim; uu <= uLim + 1e-9; uu += 0.5) {
      const a = uu * Math.PI;
      const px = zcx + rr * Math.cos(-a);
      const py = zcy + rr * Math.sin(-a);
      ctx.fillStyle = 'rgba(139,154,179,0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前点在 z 平面
    const zpx = zcx + rr * Math.cos(-ang);
    const zpy = zcy + rr * Math.sin(-ang);
    // 从圆心到该点的半径线 + 角度弧
    ctx.strokeStyle = cA2;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(zcx, zcy);
    ctx.lineTo(zpx, zpy);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.shadowColor = cA2;
    ctx.shadowBlur = 15;
    ctx.fillStyle = cA2;
    ctx.beginPath();
    ctx.arc(zpx, zpy, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = cFgDim;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('z 平面：离散世界', zx0 + zW / 2, zy0 + 2);
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'left';
    ctx.fillText('单位圆', zcx + R - 46, zcy - R - 14);
  };

  const schedule = () => {
    if (drawRaf) return;
    drawRaf = requestAnimationFrame(() => {
      drawRaf = 0;
      draw();
    });
  };

  const tick = (ts: number) => {
    if (!playing) return;
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    // 走完 ±3 个 u 单位大约 9 秒，然后回到 -3 重新开始
    u += dt * 0.68;
    if (u > 3) u = -3;
    raf = requestAnimationFrame(tick);
  };

  const toggle = () => {
    if (playing) {
      playing = false;
      cancelAnimationFrame(raf);
      last = 0;
    } else {
      if (u >= 3 - 1e-6) u = -3;
      playing = true;
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };

  $effect(() => () => cancelAnimationFrame(raf));

  $effect(() => {
    const ro = new ResizeObserver(() => {
      width = host.clientWidth;
    });
    ro.observe(host);
    return () => ro.disconnect();
  });

  $effect(() => {
    void sigma;
    void T;
    void u;
    void width;
    schedule();
  });

  const fmt = (v: number): string => (Math.abs(v) < 1e-9 ? '0.000' : v.toFixed(3));
  const setSigma = (v: number) => {
    sigma = v;
  };
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="sliders">
    <Slider
      label="s 平面上沿哪条竖线往上走（σ）"
      value={sigma}
      oninput={setSigma}
      min={-40}
      max={8}
      step={0.5}
      ticks={[
        { v: -30, label: '−30 收进圆内' },
        { v: 0, label: '0 虚轴上' },
        { v: 6, label: '6 涨出圆外' }
      ]}
    />
    <Slider
      label="每两个样本之间隔多久（T，秒）"
      bind:value={T}
      min={0.002}
      max={0.06}
      step={0.001}
      ticks={[
        { v: 0.005, label: '0.005 密' },
        { v: 0.02, label: '0.02' },
        { v: 0.05, label: '0.05 疏' }
      ]}
    />
    <Slider
      label="走到 s 平面的哪个高度（ω = u·π/T）"
      bind:value={u}
      min={-3}
      max={3}
      step={0.01}
      ticks={[
        { v: -1, label: '−π/T' },
        { v: 0, label: '0' },
        { v: 1, label: 'π/T' }
      ]}
    />
  </div>

  <div class="row">
    <button class="play" class:on={playing} onclick={toggle}>
      {playing ? '■ 停' : '▶ 让点往上走'}
    </button>
    <span class="laps">已经绕了 <b>{laps.toFixed(2)}</b> 圈</span>
  </div>

  <div class="facts">
    <div class="f"><span class="k">s 平面上走到</span><span class="v mono">{sigma.toFixed(1)} + {fmt((u * Math.PI) / T)}j</span></div>
    <div class="f"><span class="k">z 平面上落在</span><span class="v mono">{fmt(zPt.re)} + {fmt(zPt.im)}j</span></div>
    <div class="f"><span class="k">离圆心的距离</span><span class="v">{radius.toFixed(3)}<span class="dim2">（{radiusLabel}）</span></span></div>
    <div class="f"><span class="k">转过的角度</span><span class="v dim">{((u * 180) % 360).toFixed(0)}°</span></div>
  </div>

  <p class="hint">
    让点往上走。<b>s 平面上的高度（ω）决定 z 平面转多少度，σ 决定离圆心多远。</b>
    走到 u = 1 时它正好绕完一圈：再往上走，画的还是同一圈——
    这就是「s 平面无穷高的竖条被卷成一个圆」。
    把 T 调大，同一个 σ 会落到更外面的圆上（对齐更疏，每步走得更远）。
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
  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }
  .play {
    background: var(--a1-12);
    border: 1px solid rgba(77, 210, 255, 0.35);
    color: var(--a1);
    font-family: var(--font-sans);
    font-size: 14px;
    padding: 7px 16px;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }
  .play:hover {
    background: var(--a1-24);
  }
  .play.on {
    background: rgba(255, 110, 199, 0.12);
    border-color: rgba(255, 110, 199, 0.4);
    color: var(--a2);
  }
  .laps {
    font-size: 13.5px;
    color: var(--fg-mute);
  }
  .laps b {
    color: var(--a3);
    font-family: var(--font-mono);
    font-weight: 500;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 16px 22px;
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
    font-size: 15px;
    color: var(--a1);
  }
  .v.mono {
    font-size: 14px;
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14px;
  }
  .dim2 {
    font-family: var(--font-sans);
    font-size: 12.5px;
    color: var(--fg-mute);
    margin-left: 5px;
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
