<script lang="ts">
  /**
   * 交流电的相位差 —— 工程线的落点。
   *
   * 数学线（卡尔达诺）只回答了「i 是什么」，没回答「凭什么要用它」。
   * 这一屏回答后者，而且只用一件事：**电压和电流的相位差，决定了功率怎么走**。
   *
   * 为什么不做成「三个元件算阻抗」那种课本图：
   * 那是把答案背下来。这里只留一个旋钮——相位差本身——
   * 让人看到「同一个电压、同一个电流幅值，滞后不同，瞬时有功功率就换了个方向」。
   * 阻抗公式是这背后的机制，不是这一屏要教的东西。
   */
  import Slider from '$ui/Slider.svelte';

  const TWO_PI = Math.PI * 2;
  const PAD = 14;
  const H = 390;
  const VIEW_W = 820;
  /** 右侧留给相位差小转盘的宽度。波形必须让开，否则会撞上去 */
  const DIAL_W = 104;

  /** 电流相对电压的相位差（弧度）。+ 是超前（容性），− 是滞后（感性） */
  let phi = $state(-0.9);

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(780);

  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 780;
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
    const okCol = cs.getPropertyValue('--ok').trim() || '#3ddc97';

    // 三条波形道。纵向排布：
    //   [标签 16] [电压 ±amp] [间隙] [电流 ±amp] [间隙] [功率 ±amp] [平均功率 16]
    // 所以总高度 = 5.4·amp + 约 80，反解 amp 才不会撞上边。
    const x0 = PAD + 6;
    const x1 = cssW - PAD - DIAL_W;
    const amp = Math.min(44, (H - 96) / 5.2);
    const yV = 30 + amp;
    const yI = yV + amp * 2.4;
    const yP = yI + amp * 2.4;

    const N = Math.max(180, Math.round((x1 - x0) / 1.5));
    const build = (fn: (th: number) => number, mid: number, sc: number) => {
      const ys = new Float64Array(N + 1);
      for (let i = 0; i <= N; i++) ys[i] = mid - sc * fn((TWO_PI * i) / N);
      return ys;
    };

    const vWave = build(Math.cos, yV, amp);
    const iWave = build((th) => Math.cos(th - phi), yI, amp);
    // 瞬时功率 p = v·i，标幺化到同一个振幅（真实值域是 ±1，画的时候再乘 amp）
    const pWave = build((th) => Math.cos(th) * Math.cos(th - phi), yP, amp);

    const curve = (ys: Float64Array, col: string, w = 2.1) => {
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
      ctx.lineWidth = w + 2.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.restore();
    };

    // ── 三条道的零点线 ──
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    for (const y of [yV, yI, yP]) {
      ctx.beginPath();
      ctx.moveTo(x0, Math.round(y) + 0.5);
      ctx.lineTo(x1, Math.round(y) + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // 功率那一条的正负分开填（讲「净功率往哪边走」时这张图就是全部证据）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, yP);
    for (let i = 0; i <= N; i++) {
      const x = x0 + ((x1 - x0) * i) / N;
      ctx.lineTo(x, pWave[i]);
    }
    ctx.lineTo(x1, yP);
    ctx.closePath();
    ctx.globalAlpha = 0.11;
    ctx.fillStyle = a3;
    ctx.fill();
    ctx.restore();

    curve(vWave, a1);
    curve(iWave, a2);
    curve(pWave, a3, 1.7);

    // ── 相位差小转盘（放在波形右侧的留白里，不压波形）──
    const gr = Math.min(30, DIAL_W / 2 - 14);
    const gx = cssW - PAD - gr - 10;
    const gy = (yV + yI) / 2;
    ctx.save();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = a1;
    ctx.shadowColor = a1;
    ctx.shadowBlur = 5;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gr, gy);
    ctx.stroke();

    ctx.strokeStyle = a2;
    ctx.shadowColor = a2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gr * Math.cos(-phi), gy + gr * Math.sin(-phi));
    ctx.stroke();

    ctx.strokeStyle = a3;
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(gx, gy, gr * 0.42, 0, -phi, phi > 0);
    ctx.stroke();
    ctx.restore();

    // ── 文字：三条道各一个标签，全部贴在道的**上方**且留足 amp 的余量 ──
    ctx.save();
    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillStyle = a1;
    ctx.fillText('电压 u(t)', x0, yV - amp - 6);
    ctx.fillStyle = a2;
    ctx.fillText('电流 i(t)', x0, yI - amp - 6);
    ctx.fillStyle = a3;
    ctx.fillText('瞬时功率 p(t) = u·i', x0, yP - amp - 6);

    // 平均功率标注
    const avgP = Math.cos(phi);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = avgP < -0.02 ? a2 : okCol;
    ctx.fillText(
      `平均功率 ${avgP >= 0 ? '+' : ''}${avgP.toFixed(2)}`,
      x1,
      yP + amp + 8
    );
    ctx.restore();

    void lineCol;
    void muteCol;
  };

  $effect(() => {
    void phi;
    void width;
    schedule();
  });

  const deg = $derived((phi * 180) / Math.PI);
  const kind = $derived(
    Math.abs(deg) < 3 ? '纯电阻：电压电流同相' : deg > 0 ? '容性：电流超前电压' : '感性：电流滞后电压'
  );
  const avgP = $derived(Math.cos(phi));
</script>

<div class="ac" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <Slider
    label="电流相对电压的相位差 φ"
    bind:value={phi}
    min={-Math.PI}
    max={Math.PI}
    step={0.01}
    format={(v) => `${((v * 180) / Math.PI).toFixed(0)}°`}
    ticks={[
      { v: -Math.PI / 2, label: '−90°' },
      { v: 0, label: '0°' },
      { v: Math.PI / 2, label: '90°' },
    ]}
  />

  <div class="readout">
    <span class="tag" class:lag={deg < -3} class:lead={deg > 3}>{kind}</span>
    <span class="mono">cos φ = <b>{avgP.toFixed(2)}</b></span>
    <span class="mono hint">← 这就是功率因数</span>
  </div>
</div>

<style>
  .ac {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 780px;
    margin: 0 auto;
    width: 100%;
  }

  canvas {
    width: 100%;
    max-width: 780px;
    display: block;
  }

  .readout {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 14px;
    font-size: 13.5px;
    color: var(--fg-mute);
  }

  .readout b {
    color: var(--fg-dim);
    font-weight: 500;
  }

  .tag {
    padding: 3px 10px;
    border-radius: 100px;
    border: 1px solid var(--line);
    font-size: 13px;
    color: var(--fg-mute);
  }

  .tag.lag {
    border-color: rgba(255, 110, 199, 0.4);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.07);
  }

  .tag.lead {
    border-color: var(--a1-24);
    color: var(--a1);
    background: var(--a1-08);
  }

  .hint {
    color: var(--fg-mute);
    opacity: 0.75;
  }
</style>
