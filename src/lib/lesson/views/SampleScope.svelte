<script lang="ts">
  /**
   * 采样之后你手上只剩这些点 —— 而它们能连出不止一条曲线。
   *
   * ── 这张图要回答的是最容易被跳过的那一问 ──
   * 学生看车轮效应会以为是"眼睛被欺骗"。但显示器/传感器不会"被欺骗"，
   * 它只是**拿到了有限的点，然后老老实实把它们连起来**。
   * 连出来的那条曲线就是它认为的信号——而且它没有错，因为信息确实丢了。
   *
   * 所以这里画三条：
   *   ① 真实的连续信号（淡，表示"曾经存在过"）
   *   ② 采样点（黄点，这是你真正拥有的全部）
   *   ③ 采样点连出来的曲线（实色，这是你重建的结果）
   * 前两条是"世界"，第三条是"你知道的"。错觉发生在③和①之间。
   *
   * ── 为什么纵轴要画幅度 1 的正弦而不是随便一条波形 ──
   * 因为要让人看出"重建出来的也是标准正弦"。如果画方波，
   * 学生会把失真归因于"波形太复杂"，而不是"频率取错了"。
   */
  import Slider from '$ui/Slider.svelte';
  import { perceivedFreq } from '$core/sample.ts';

  const PAD = 16;
  const VIEW_W = 640;
  const H = 268;

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(VIEW_W);

  /** 真实频率（周期/秒） */
  let fReal = $state(7);
  /** 采样率（点/秒） */
  let fs = $state(10);
  /** 观察窗口长度（秒） */
  const T = 1.2;

  const perceived = $derived(perceivedFreq(fReal, fs));
  const aliased = $derived(Math.abs(perceived - fReal) > 1e-6);

  let drawRaf = 0;
  const schedule = () => {
    if (drawRaf) return;
    drawRaf = requestAnimationFrame(() => {
      drawRaf = 0;
      draw();
    });
  };

  const col = (name: string, fallback: string) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  };

  const draw = () => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    const wantW = Math.round(cssW * dpr);
    const wantH = Math.round(H * dpr);
    if (canvas.width !== wantW || canvas.height !== wantH) {
      canvas.width = wantW;
      canvas.height = wantH;
    }
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, H);

    const cA1 = col('--a1', '#4dd2ff');
    const cA2 = col('--a2', '#ff6ec7');
    const cA3 = col('--a3', '#ffd166');
    const cFg = col('--fg', '#e6edf7');
    const cMute = col('--fg-mute', '#5a6b85');

    const x0 = PAD + 34;
    const x1 = cssW - PAD - 10;
    const yMid = H / 2 - 6;
    const amp = Math.min(74, (H - 96) / 2);

    const tToX = (t: number) => x0 + ((x1 - x0) * t) / T;
    const vToY = (v: number) => yMid - v * amp;

    /* ── 零线 ── */
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(x0, yMid);
    ctx.lineTo(x1, yMid);
    ctx.strokeStyle = 'rgba(90, 107, 133, 1)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* ── ① 真实信号（淡） ── */
    const steps = Math.max(240, Math.round((x1 - x0) / 1.2));
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (T * i) / steps;
      const px = tToX(t);
      const py = vToY(Math.cos(2 * Math.PI * fReal * t));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = cA1;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* ── ② 采样点 ── */
    const nSamp = Math.floor(T * fs);
    const pts: { t: number; v: number }[] = [];
    for (let k = 0; k <= nSamp; k++) {
      const t = k / fs;
      if (t > T) break;
      pts.push({ t, v: Math.cos(2 * Math.PI * fReal * t) });
    }

    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = cA3;
    ctx.lineWidth = 1;
    for (const p of pts) {
      ctx.beginPath();
      ctx.moveTo(tToX(p.t), yMid);
      ctx.lineTo(tToX(p.t), vToY(p.v));
      ctx.stroke();
    }
    ctx.restore();

    /* ── ③ 采样点连出来的曲线（这才是"设备认为的信号"） ── */
    if (pts.length >= 2) {
      ctx.save();
      ctx.shadowColor = cA2;
      ctx.shadowBlur = 4;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = tToX(pts[i].t);
        const py = vToY(pts[i].v);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = cA2;
      ctx.lineWidth = 2.1;
      ctx.globalAlpha = 1;
      ctx.stroke();
      ctx.restore();

      // 稍粗一点的描边补一层辉光，但不要糊
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.shadowColor = cA2;
      ctx.shadowBlur = 4;
      ctx.strokeStyle = cA2;
      ctx.lineWidth = 4.7;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = tToX(pts[i].t);
        const py = vToY(pts[i].v);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    /* ── 采样点本身 ── */
    for (const p of pts) {
      const px = tToX(p.t);
      const py = vToY(p.v);
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = cA3;
      ctx.shadowColor = cA3;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    /* ── 左边纵轴 ── */
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'right';
    ctx.fillText('+1', x0 - 7, vToY(1) + 4);
    ctx.fillText('0', x0 - 7, yMid + 4);
    ctx.fillText('−1', x0 - 7, vToY(-1) + 4);
    ctx.textAlign = 'left';

    /* ── 顶部图例 ── */
    const ly = 17;
    const swatch = (lx: number, color: string, text: string, alpha: number, dash: boolean) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (dash) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 4);
      ctx.lineTo(lx + 18, ly - 4);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = cMute;
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(text, lx + 24, ly);
      return lx + 30 + ctx.measureText(text).width;
    };
    let lx = PAD + 2;
    lx = swatch(lx, cA1, '真实信号', 0.45, false) + 10;
    lx = swatch(lx, cA3, '拿到的点', 1, false) + 10;
    swatch(lx, cA2, '连起来的样子', 1, false);

    /* ── 右下角：感知频率读数 ── */
    ctx.textAlign = 'right';
    ctx.font = '600 15px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = aliased ? cA2 : cFg;
    ctx.fillText(
      `看起来是 ${Math.abs(perceived).toFixed(2)} 个周期 / 秒`,
      x1,
      H - PAD - 4
    );
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = cMute;
    ctx.fillText(
      aliased ? `（真实是 ${fReal.toFixed(2)}，采样把这个信息弄丢了）` : '（和真实一致，没有混叠）',
      x1,
      H - PAD + 13
    );
    ctx.textAlign = 'left';

    /* ── 顶部右：Nyquist 线提示 ── */
    const nyq = fs / 2;
    ctx.textAlign = 'right';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = nyq < fReal ? cA2 : cMute;
    ctx.fillText(
      nyq < fReal ? `超过 Nyquist（${nyq.toFixed(1)}/秒），必混叠` : `Nyquist = ${nyq.toFixed(1)}/秒`,
      cssW - PAD,
      17
    );
    ctx.textAlign = 'left';
  };

  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) width = e.contentRect.width;
    });
    ro.observe(host);
    return () => ro.disconnect();
  });

  $effect(() => {
    void fReal;
    void fs;
    void width;
    schedule();
  });
</script>

<div class="scope" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="knobs">
    <Slider
      label="信号本身多快"
      bind:value={fReal}
      min={1}
      max={20}
      step={0.5}
      unit=" 周期/秒"
      format={(v) => (v as number).toFixed(1)}
    />
    <Slider
      label="每秒采几个点"
      bind:value={fs}
      min={4}
      max={40}
      step={1}
      unit=" 点/秒"
    />
  </div>

  <div class="row">
    <span class="tag" class:bad={aliased}>
      {aliased ? `混叠了：${fReal.toFixed(1)} → ${Math.abs(perceived).toFixed(1)}` : '没混叠'}
    </span>
    <span class="expl">
      {#if aliased}
        粉线是从那些黄点连出来的，它<b>就是设备看到的信号</b>。
        真实信号比它快得多，但那些快的地方全落在两个黄点之间，没人看见过。
      {:else}
        点数够密，粉线和青线贴在一起——重建出来的和原来的一样。
      {/if}
    </span>
  </div>
</div>

<style>
  .scope {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
  }

  canvas {
    width: 100%;
    max-width: 640px;
    display: block;
  }

  .knobs {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 12px;
  }

  .tag {
    font-size: 14px;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--ok);
    color: var(--ok);
    background: rgba(61, 220, 151, 0.08);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .tag.bad {
    border-color: var(--a2);
    color: var(--a2);
    background: rgba(255, 110, 199, 0.08);
  }

  .expl {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    flex: 1;
    min-width: 220px;
  }

  .expl b {
    color: var(--fg-dim);
    font-weight: 600;
  }
</style>
