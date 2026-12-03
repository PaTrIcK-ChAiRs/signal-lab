<script lang="ts">
  /**
   * 单位圆转盘 —— 第 1 课的主视图。
   *
   * 这一屏要让人亲眼看见一件事：**一个点在圆上匀速转，两个投影就是 cos 和 sin**。
   *
   * 关键实现决定：
   *  1. 全画在一张 canvas 上。拆成两个组件的话，圆和波形之间的关系就断了，
   *     而「影子和曲线是同一个东西」正是这一屏的全部证据。
   *  2. 波形振幅严格等于圆半径（`R` 同时是两个尺度）。差一点点也不行——
   *     学生会用眼睛比对高度，尺度不一致等于在骗人。
   *  3. 半径由「两条波形道叠起来还剩多少高度」**倒推**，不是先定圆再塞波形。
   *     反过来的话窄屏上波形会被压成一条线（第一版就踩了这个坑：
   *     原来写 `Math.min(H*0.19, W*0.13)`，结果 R 只有 62px，圆小得像个句号）。
   *  4. 不画「从圆里的点斜拉到波形」的长虚线。试过，视觉上像故障；
   *     改用「两条波形道各有一个随角度移动的亮点 + 一条贯穿的竖线」表达同步。
   */
  import Slider from '$ui/Slider.svelte';

  const TWO_PI = Math.PI * 2;
  const PAD = 16;
  /** 宽屏时的画布高度。窄屏改纵向布局，高度由 draw() 按实际宽度算 */
  const H_WIDE = 560;
  /** 内容最宽只排到这么宽，再宽就靠居中的留白，避免大屏上圆和波形拉得太开 */
  const VIEW_W = 820;

  /** 波形道离圆心多远（以 R 为单位）。1.08 让波形峰值与圆顶部留一点缝 */
  const LANE = 1.08;

  /**
   * 半径 R 与画布高度 H 都在 draw() 里算，因为窄屏要换一套布局。
   *
   * 宽屏（≥560px）：圆在左、波形在右，R = (H_WIDE/2 − 40) / (LANE + 1)，
   * 即半径由「两条波形道叠起来还剩多少高度」倒推，不是先定圆再塞波形。
   *
   * 窄屏（<560px）：横向放不下——430px 手机上圆吃 139px、左边距 70px，
   * 留给一个完整周期的只剩 26px，波形被压成两条竖线（真实发生过）。
   * 改成纵向：圆在上、两条波形在下，波形拿到整行宽度，画布跟着变高。
   *
   * 两套布局共享同一条铁律：**R 同时是圆的半径和波形的振幅**。
   * 差一点点也不行——学生会用眼睛比对高度，尺度不一致等于在骗人。
   */

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(640);

  let theta = $state(0.9);
  let playing = $state(false);

  let rafId = 0;
  let prevT = 0;

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - prevT) / 1000);
    prevT = now;
    let next = theta + dt * 1.15;
    if (next > Math.PI) next -= TWO_PI;
    theta = next;
    rafId = requestAnimationFrame(tick);
  };

  const toggle = () => {
    if (playing) {
      playing = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else {
      playing = true;
      prevT = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  $effect(() => () => {
    if (rafId) cancelAnimationFrame(rafId);
  });

  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 640;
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
    /**
     * 关键：后备像素宽度必须等于**显示宽度**，不是容器宽度。
     *
     * 第一版这里写的是 `width`（容器宽度），而 CSS 里 canvas 是 `width:100%` +
     * `max-width:820px`——容器 2200px 时后备像素按 2200 画，显示却被压到 820，
     * 于是圆被横向压扁成一个椭圆。canvas 的像素宽和显示宽不一致就一定会变形。
     */
    const cssW = Math.max(1, Math.min(width, VIEW_W));

    // ── 布局：宽屏左右排，窄屏上下排 ──
    // 阈值 560 来自实测：430px 手机上横向排布时波形只剩 26px 宽。
    const narrow = cssW < 560;
    let H: number;
    let R: number;
    let cx: number;
    let cy: number;
    let x0: number;
    let x1: number;
    let cosY: number;
    let sinY: number;

    if (narrow) {
      R = Math.max(64, Math.min(112, cssW * 0.26));
      cy = PAD + R + 18;
      cx = cssW / 2;
      x0 = PAD + 14;
      x1 = cssW - PAD - 6;
      cosY = cy + R + 24 + R;
      sinY = cosY + R * 2 + 40;
      H = sinY + R + 26;
    } else {
      H = H_WIDE;
      R = (H / 2 - 40) / (LANE + 1);
      cy = H / 2;
      cx = PAD + R + 8;
      x0 = cx + R + 54;
      x1 = cssW - PAD - 6;
      cosY = cy - LANE * R;
      sinY = cy + LANE * R;
    }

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
    const dimCol = cs.getPropertyValue('--fg-dim').trim() || '#8b9ab3';
    const fgCol = cs.getPropertyValue('--fg').trim() || '#e6edf7';

    const px = cx + R * Math.cos(theta);
    const py = cy - R * Math.sin(theta);
    const curX = x0 + ((x1 - x0) * ((theta + TWO_PI) % TWO_PI)) / TWO_PI;

    // ── 两条道的零线 ──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    for (const ly of [cosY, sinY]) {
      ctx.beginPath();
      ctx.moveTo(x0, Math.round(ly) + 0.5);
      ctx.lineTo(x1, Math.round(ly) + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // ── 圆的坐标轴（极淡，不画边框）──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 10, cy);
    ctx.lineTo(cx + R + 10, cy);
    ctx.moveTo(cx, cy - R - 10);
    ctx.lineTo(cx, cy + R + 10);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // ── 两条波形：θ 从 0 走到 2π ──
    const N = Math.max(160, Math.round((x1 - x0) / 1.4));
    const buildWave = (fn: (th: number) => number, laneY: number) => {
      const out = new Float64Array(N + 1);
      for (let i = 0; i <= N; i++) out[i] = laneY - R * fn((TWO_PI * i) / N);
      return out;
    };
    const cosWave = buildWave(Math.cos, cosY);
    const sinWave = buildWave(Math.sin, sinY);

    const strokeCurve = (ys: Float64Array, col: string) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = x0 + ((x1 - x0) * i) / N;
        if (i === 0) ctx.moveTo(x, ys[0]);
        else ctx.lineTo(x, ys[i]);
      }
      // 辉光：4px / 0.32（糊掉的辉光会吃掉振荡细节，是功能性参数）
      ctx.shadowColor = col;
      ctx.shadowBlur = 4;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 2.1 + 2.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      ctx.restore();
    };
    strokeCurve(cosWave, a1);
    strokeCurve(sinWave, a2);

    // ── 贯穿两条道的当前时刻竖线 ──
    ctx.save();
    ctx.strokeStyle = fgCol;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(curX, cosY - R - 10);
    ctx.lineTo(curX, sinY + R + 10);
    ctx.stroke();
    ctx.restore();

    // ── 圆内的两个投影（短、干净，不斜拉）──
    ctx.save();
    ctx.strokeStyle = a3;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(cx, py);
    ctx.moveTo(px, py);
    ctx.lineTo(px, cy);
    ctx.stroke();
    ctx.restore();

    // 投影落点的小刻度
    ctx.save();
    ctx.fillStyle = a3;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(cx - 3, py - 0.5, 6, 1.5);
    ctx.fillRect(px - 0.75, cy - 3, 1.5, 6);
    ctx.restore();

    // ── 两条道上的当前点 ──
    for (const [wy, col] of [
      [cosY - R * Math.cos(theta), a1],
      [sinY - R * Math.sin(theta), a2],
    ] as const) {
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(curX, wy, 3.6, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // ── 角度弧 ──
    ctx.save();
    ctx.strokeStyle = a3;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.26, 0, -theta, theta > 0);
    ctx.stroke();
    ctx.restore();

    // ── 相量箭头 ──
    ctx.save();
    ctx.strokeStyle = a1;
    ctx.shadowColor = a1;
    ctx.shadowBlur = 7;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();

    const ang = Math.atan2(py - cy, px - cx);
    const head = 8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - head * Math.cos(ang - 0.38), py - head * Math.sin(ang - 0.38));
    ctx.lineTo(px - head * Math.cos(ang + 0.38), py - head * Math.sin(ang + 0.38));
    ctx.closePath();
    ctx.fillStyle = a1;
    ctx.fill();
    ctx.restore();

    // 旋转中的点
    ctx.save();
    ctx.fillStyle = a1;
    ctx.shadowColor = a1;
    ctx.shadowBlur = 13;
    ctx.beginPath();
    ctx.arc(px, py, 4.7, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // ── 文字 ──
    ctx.save();
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = muteCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('1', cx + R, cy + 7);
    ctx.fillText('−1', cx - R, cy + 7);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('i', cx - 7, cy - R);
    ctx.fillText('−i', cx - 7, cy + R);

    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = a1;
    // 宽屏标签贴顶（波形道在圆的上下方，顶部只有 cos 道够不到）；
    // 窄屏波形道全在圆的下面，标签要贴各自那条道的上沿。
    ctx.fillText('cos θ（左右方向的影子）', x0, narrow ? cosY - R - 8 : PAD + 12);
    ctx.fillStyle = a2;
    ctx.fillText('sin θ（上下方向的影子）', x0, narrow ? sinY - R - 8 : H - PAD - 6);

    ctx.fillStyle = muteCol;
    ctx.font = '12.5px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(narrow ? 'θ 转满一圈 = 一个周期' : 'θ 转满一圈 = 一个完整周期', x1, sinY + R + 12);
    ctx.fillText('虚线 = 零点', x1, cosY - R - 22);
    ctx.restore();

    void dimCol;
  };

  $effect(() => {
    void theta;
    void width;
    schedule();
  });

  const deg = $derived((theta * 180) / Math.PI);
  const cosVal = $derived(Math.cos(theta));
  const sinVal = $derived(Math.sin(theta));
</script>

<div class="spinner" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="controls">
    <button class="play" class:on={playing} onclick={toggle}>
      {playing ? '■ 停' : '▶ 转起来'}
    </button>

    <div class="slider-slot">
      <Slider
        label="角度 θ"
        bind:value={theta}
        min={-Math.PI}
        max={Math.PI}
        step={0.01}
        format={(v) => `${((v * 180) / Math.PI).toFixed(0)}°`}
        ticks={[
          { v: 0, label: '0°' },
          { v: Math.PI / 2, label: '90°' },
          { v: Math.PI, label: '180°' },
        ]}
      />
    </div>
  </div>

  <div class="readout">
    <span class="cell"><i class="sw a1"></i>cos θ = <b>{cosVal.toFixed(3)}</b></span>
    <span class="cell"><i class="sw a2"></i>sin θ = <b>{sinVal.toFixed(3)}</b></span>
    <span class="cell"><i class="sw a3"></i>θ = <b>{deg.toFixed(0)}°</b></span>
  </div>
</div>

<style>
  .spinner {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  canvas {
    width: 100%;
    max-width: 820px;
    margin: 0 auto;
    display: block;
  }

  .controls {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    max-width: 820px;
    margin: 0 auto;
    width: 100%;
  }

  .play {
    flex: none;
    padding: 8px 16px;
    border-radius: 100px;
    border: 1px solid var(--a1-24);
    background: var(--a1-08);
    color: var(--a1);
    font-size: 15px;
    font-family: inherit;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }

  .play:hover {
    background: var(--a1-12);
  }

  .play.on {
    border-color: var(--a3);
    color: var(--a3);
    background: rgba(255, 209, 102, 0.08);
  }

  .slider-slot {
    flex: 1;
    min-width: 0;
  }

  .readout {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    max-width: 820px;
    margin: 0 auto;
    width: 100%;
    font-family: var(--font-mono);
    font-size: 13.5px;
    color: var(--fg-mute);
  }

  .cell {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .cell b {
    color: var(--fg-dim);
    font-weight: 500;
  }

  .sw {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    display: inline-block;
  }

  .sw.a1 {
    background: var(--a1);
  }

  .sw.a2 {
    background: var(--a2);
  }

  .sw.a3 {
    background: var(--a3);
  }

  @media (max-width: 720px) {
    .controls {
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }

    .play {
      align-self: flex-start;
    }
  }
</style>
