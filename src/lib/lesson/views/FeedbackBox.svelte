<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';

  /**
   * 一个盒子，每拍把上一拍的输出乘一个系数、再送回来。
   *
   * 这是 z 变换最朴素的原型：
   *
   *   x[n] = a · x[n−1] + δ[n]
   *
   * 敲一下（δ[n] 在 n=0 处等于 1，其余为 0），然后什么都不做，
   * 输出的每一拍就是 aⁿ。a 就是那个「乘一个系数」的系数。
   *
   * 为什么这一屏值得单独做：学生第一次听到「极点」时，脑子里没有实物。
   * 而这里的 a 就是极点本身 —— 极点不在虚空中，它就是反馈回路上的那个旋钮。
   * 后面所有关于 z 平面的说法（在圆内、在圆外、离圆多近），
   * 说的都是这个旋钮拧到了几。
   *
   * 刻意让 a 能取负数：a 为负时每拍翻一次符号，序列在 0 两边跳 —— 这就是
   * 「振荡」在最简单情形下的样子，而且它是纯实的，不需要共轭极点。
   * 有这一屏打底，后面共轭极点那一屏才不是在背公式。
   */

  const VIEW_W = 660;
  const H_WIDE = 196;
  const H_NARROW = 300;
  const PAD = 14;
  const N = 40;

  let a = $state(0.82);
  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  /** x[n] = aⁿ，n = 0..N−1 */
  const seq = $derived.by(() => {
    const out = new Float64Array(N);
    let v = 1;
    for (let i = 0; i < N; i++) {
      out[i] = v;
      v *= a;
    }
    return out;
  });

  const last = $derived(seq[N - 1]);
  const grows = $derived(Math.abs(a) > 1);

  /**
   * 画图的上限。a 接近 1.05 时第 40 项已经到 7 倍，
   * 用固定的纵轴会把它整个裁掉 —— 而「裁掉」恰恰是这件事的重点之一，
   * 所以这里不裁，改成按最大值自适应，让柱子始终完整可见。
   */
  const yBound = $derived.by(() => {
    let m = 1;
    for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(seq[i]));
    // 上限取成一个「好读」的数：1 / 2 / 3 / 4 / 6 / 8 再乘以 10 的幂。
    // 直接乘 1.08 会让刻度变成 1.1 / 0.4 / −0.4 / −1.1 这种读不出规律的数字；
    // 这里不留余量，让柱顶正好落在刻度上（Plot 自己会再把 y 范围外扩 6%）。
    const raw = m;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const step of [1, 2, 3, 4, 6, 8, 10]) {
      if (raw <= step * mag) return step * mag;
    }
    return 10 * mag;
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

    // 左边一块画方框图，右边复平面。窄屏只留复平面在上、框图在下。
    const boxW = narrow ? cssW : Math.min(250, cssW * 0.38);
    const pzW = cssW - boxW - PAD * 3;

    // ── 方框图 ──────────────────────────────
    const bx0 = PAD + 8;
    const by = narrow ? H - 96 : H / 2 - 14;
    const bw = boxW - 24;
    const bh = 52;

    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.roundRect(bx0, by - bh / 2, bw, bh, 8);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cDim;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('× a', bx0 + bw * 0.28, by);
    ctx.fillStyle = cMute;
    ctx.fillText('+', bx0 + bw * 0.56, by);

    // 输入箭头（δ）
    ctx.strokeStyle = cA3;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx0 - 22, by);
    ctx.lineTo(bx0, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx0, by);
    ctx.lineTo(bx0 - 5, by - 3.4);
    ctx.lineTo(bx0 - 5, by + 3.4);
    ctx.closePath();
    ctx.fillStyle = cA3;
    ctx.fill();
    ctx.fillStyle = cA3;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('δ[n]', bx0 - 26, by);

    // 输出箭头
    ctx.strokeStyle = cA1;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx0 + bw, by);
    ctx.lineTo(bx0 + bw + 20, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx0 + bw + 20, by);
    ctx.lineTo(bx0 + bw + 15, by - 3.4);
    ctx.lineTo(bx0 + bw + 15, by + 3.4);
    ctx.closePath();
    ctx.fillStyle = cA1;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillText('x[n]', bx0 + bw + 24, by - 1);

    // 反馈回路：从输出绕到下面回到输入端
    const fbY = by + bh / 2 + 22;
    ctx.strokeStyle = cA2;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(bx0 + bw * 0.82, by + bh / 2);
    ctx.lineTo(bx0 + bw * 0.82, fbY);
    ctx.lineTo(bx0 + bw * 0.2, fbY);
    ctx.lineTo(bx0 + bw * 0.2, by + bh / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // 反馈箭头（朝上回到框里）
    ctx.beginPath();
    ctx.moveTo(bx0 + bw * 0.2, by + bh / 2);
    ctx.lineTo(bx0 + bw * 0.2 - 3.4, by + bh / 2 + 5);
    ctx.lineTo(bx0 + bw * 0.2 + 3.4, by + bh / 2 + 5);
    ctx.closePath();
    ctx.fillStyle = cA2;
    ctx.fill();
    // 「迟一拍」标注
    ctx.fillStyle = cA2;
    ctx.font = '12px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('z⁻¹（迟一拍）', bx0 + bw * 0.51, fbY - 3);
    ctx.textBaseline = 'middle';

    // ── 右边：复平面 ────────────────────────
    const cx = PAD * 2 + boxW + pzW / 2;
    const cy = narrow ? 104 : H / 2;
    const R = narrow ? Math.min(74, (H - 150) / 2) : Math.min(58, H / 2 - 26);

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
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = cDim;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 极点 z = a（a 可能超出 ±1，超出时夹到画边并在读数里说明）
    const aClamp = Math.max(-1.45, Math.min(1.45, a));
    const px = cx + R * aClamp;
    ctx.fillStyle = grows ? cA2 : cA1;
    ctx.shadowBlur = 12;
    ctx.shadowColor = grows ? cA2 : cA1;
    ctx.beginPath();
    ctx.arc(px, cy, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = grows ? cA2 : cA1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`z = ${a.toFixed(2)}`, px, cy - 10);

    ctx.fillStyle = cMute;
    ctx.textBaseline = 'top';
    ctx.font = '11.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillText('单位圆内 = 会衰减', cx - R, cy + R + 8);
    ctx.textAlign = 'center';
    ctx.fillText('Re', cx + R + 18, cy + 4);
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
    void a;
    void width;
    schedule();
  });

  const status = $derived.by(() => {
    if (Math.abs(a) > 1.0005) return { text: '越来越大 → 失控（极点跑出单位圆）', bad: true };
    if (Math.abs(a) < 0.9995) return { text: `每拍缩到 ${(a < 0 ? Math.abs(a) : a).toFixed(2)} 倍 → 会停下`, bad: false };
    return { text: '每拍一样大 → 正好在边缘', bad: false };
  });
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <Plot
    height={150}
    yMin={-yBound}
    yMax={yBound}
    yTicks={2}
    xTicks={4}
    xLabel="第几拍 n"
    yLabel="x[n]"
    pad={{ l: 46, r: 14, t: 12, b: 30 }}
    formatX={(v) => v.toFixed(0)}
    formatY={(v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1))}
    series={[{ data: seq, color: a < 0 ? '#ff6ec7' : '#4dd2ff', kind: 'bars', barWidth: 0.66, glow: true }]} />

  <Slider label="反馈系数 a（也就是极点的位置）" bind:value={a} min={-1.15} max={1.15} step={0.01} ticks={[{ v: -1, label: '−1' }, { v: 0, label: '0' }, { v: 0.8, label: '0.8' }, { v: 1, label: '1' }]} />

  <div class="facts">
    <div class="f"><span class="k">第 39 拍的输出</span><span class="v" class:warn={grows}>{Math.abs(last) < 1e-4 ? '≈ 0' : last.toPrecision(4)}</span></div>
    <div class="f"><span class="k">极点位置</span><span class="v dim">z = {a.toFixed(2)}</span></div>
    <div class="f"><span class="k">长期行为</span><span class="v small" class:warn={status.bad}>{status.text}</span></div>
  </div>

  <p class="hint">
    敲一下盒子，然后什么都不做。它每拍把上一拍的输出乘 a 再送回去 ——
    所以输出就是 <b>1, a, a², a³…</b>。<b>a 就是极点</b>：
    a 小于 1，越乘越小直到听不见；a 大于 1，越乘越大直到炸掉。
    z 平面上那个点没有别的意思，它就是这个旋钮拧到的位置。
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
