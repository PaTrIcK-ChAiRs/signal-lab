<script lang="ts">
  /**
   * 负频率 —— 第 1 课的特例屏。
   *
   * 这一屏只讲一件事，但它是整课最反直觉的一件：
   * **余弦必须由两个反着转的点拼出来**，所以负频率不是一个可以省掉的约定，
   * 它是「正的实信号」这件事本身带来的。
   *
   * 画法上的取舍：两个点用同一条竖线同步，右边画它们实部的和。
   * 只画左边圆上的两个点，学生看不出「和是余弦」；
   * 只画右边余弦，学生不知道那是两个点的和。所以两边必须同屏。
   */
  import Slider from '$ui/Slider.svelte';

  const TWO_PI = Math.PI * 2;
  const PAD = 14;
  const H = 360;
  const VIEW_W = 760;

  /** 只显示实部，因为余弦是实部之和；虚部互相抵消这件事用文字说 */
  let theta = $state(0.8);
  let showSum = $state(true);

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(760);

  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 760;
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

    const R = Math.min(H / 2 - 46, cssW * 0.19);
    const cx = PAD + R + 12;
    const cy = H / 2;
    const x0 = cx + R + 46;
    const x1 = cssW - PAD - 6;

    // ── 左：单位圆 ──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 8, cy);
    ctx.lineTo(cx + R + 8, cy);
    ctx.moveTo(cx, cy - R - 8);
    ctx.lineTo(cx, cy + R + 8);
    ctx.stroke();
    ctx.restore();

    const px1 = cx + R * Math.cos(theta);
    const py1 = cy - R * Math.sin(theta);
    const px2 = cx + R * Math.cos(theta);
    const py2 = cy + R * Math.sin(theta);

    // 两个点（正转 / 反转）
    const arrow = (tx: number, ty: number, col: string) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 6;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      const ang = Math.atan2(ty - cy, tx - cx);
      const head = 7;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - head * Math.cos(ang - 0.42), ty - head * Math.sin(ang - 0.42));
      ctx.lineTo(tx - head * Math.cos(ang + 0.42), ty - head * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    };
    arrow(px1, py1, a1);
    arrow(px2, py2, a2);

    // 两个点的实部投到横轴
    ctx.save();
    ctx.strokeStyle = a3;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px1, cy);
    ctx.moveTo(px2, py2);
    ctx.lineTo(px2, cy);
    ctx.stroke();
    ctx.restore();

    // 横轴上的重合点 + 标注
    ctx.save();
    ctx.fillStyle = a3;
    ctx.shadowColor = a3;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(px1, cy, 4.2, 0, TWO_PI);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = a3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${(2 * Math.cos(theta)).toFixed(2)}`, px1, cy + 10);
    ctx.restore();

    // ── 右：和的波形 ──
    const N = Math.max(140, Math.round((x1 - x0) / 1.5));
    const buildWave = (fn: (th: number) => number, mid: number, amp: number) => {
      const ys = new Float64Array(N + 1);
      for (let i = 0; i <= N; i++) ys[i] = mid - amp * fn((TWO_PI * i) / N);
      return ys;
    };
    const cosWave = buildWave(Math.cos, cy, R);

    // 零点线
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x1, cy);
    ctx.stroke();
    ctx.restore();

    const drawCurve = (ys: Float64Array, col: string) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = x0 + ((x1 - x0) * i) / N;
        if (i === 0) ctx.moveTo(x, ys[i]);
        else ctx.lineTo(x, ys[i]);
      }
      ctx.shadowColor = col;
      ctx.shadowBlur = 4;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 4.7;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      ctx.restore();
    };

    if (showSum) drawCurve(cosWave, a3);

    // 当前时刻竖线 + 交叉点
    const curX = x0 + ((x1 - x0) * ((theta + TWO_PI) % TWO_PI)) / TWO_PI;
    ctx.save();
    ctx.strokeStyle = fgCol;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(curX, cy - R - 8);
    ctx.lineTo(curX, cy + R + 8);
    ctx.stroke();
    ctx.restore();

    const sumY = cy - R * Math.cos(theta);
    ctx.save();
    ctx.fillStyle = a3;
    ctx.shadowColor = a3;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(curX, sumY, 3.8, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // ── 文字 ──
    ctx.save();
    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = a1;
    ctx.fillText('e^{iθ}（正转）', PAD, PAD + 12);
    ctx.fillStyle = a2;
    ctx.fillText('e^{−iθ}（反转）', PAD, PAD + 28);

    ctx.fillStyle = a3;
    ctx.fillText('两个加起来 ÷2 = cos θ', x0, PAD + 12);

    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = muteCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('虚部在这里严格抵消', PAD + R + 12, H - 22);
    ctx.restore();
  };

  $effect(() => {
    void theta;
    void width;
    void showSum;
    schedule();
  });

  const cosVal = $derived(Math.cos(theta));
</script>

<div class="neg" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="controls">
    <button class="sum" class:on={showSum} onclick={() => (showSum = !showSum)}>
      {showSum ? '✓ 显示它们的和' : '显示它们的和'}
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
          { v: Math.PI, label: '180°' },
        ]}
      />
    </div>
  </div>

  <div class="readout">
    <span class="mono">两个点加起来 = <b style="color:var(--a3)">{(2 * cosVal).toFixed(3)}</b></span>
    <span class="mono">÷2 = <b style="color:var(--a3)">{cosVal.toFixed(3)}</b> = cos θ</span>
  </div>
</div>

<style>
  .neg {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 760px;
    margin: 0 auto;
    width: 100%;
  }

  canvas {
    width: 100%;
    max-width: 760px;
    display: block;
  }

  .controls {
    display: flex;
    align-items: flex-end;
    gap: 14px;
  }

  .sum {
    flex: none;
    padding: 8px 14px;
    border-radius: 100px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-mute);
    font-size: 14.5px;
    font-family: inherit;
    cursor: pointer;
    transition: all 0.15s;
  }

  .sum.on {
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
    gap: 16px;
    font-size: 13.5px;
    color: var(--fg-mute);
  }

  .readout b {
    font-weight: 500;
  }

  @media (max-width: 720px) {
    .controls {
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }

    .sum {
      align-self: flex-start;
    }
  }
</style>
