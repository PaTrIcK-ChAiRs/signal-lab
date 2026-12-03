<script lang="ts">
  import Plot from '$ui/Plot.svelte';
  import Slider from '$ui/Slider.svelte';
  import { spectrumDb } from '$core/spectrum.ts';

  /**
   * 泄漏：为什么"截一段下来分析"这件事本身就会弄脏频谱。
   *
   * 核心机制写死在下面这段注释里，因为它是最容易被含糊带过的地方：
   * DFT 假设你给的这 N 个点**是一个无限长周期信号的一整圈**。
   * 如果这一段包含的不是整数个周期，那么"首尾接起来"的那一刹那
   * 信号是断的——于是它其实在分析一个有跳变的信号，而跳变的频谱
   * 是 sinc：一个主峰 + 无穷多逐渐衰减的旁瓣。那些旁瓣就是泄漏。
   *
   * 图里第三条曲线（把这一段卷到圆上的形状）是这个机制唯一的实物证据：
   * 圆上那条线如果闭合，频谱就干净；如果豁一个口，频谱就脏。
   */

  const TWO_PI = Math.PI * 2;
  const N = 256;
  const VIEW_W = 620;
  const PAD = 16;

  let cycles = $state(8);

  const xs = $derived.by(() => {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i++) out[i] = Math.cos((TWO_PI * cycles * i) / N);
    return out;
  });

  const spec = $derived(spectrumDb(xs, -80));
  /** 只画前 40 个 bin —— 泄漏的教育意义在"旁边那些不该有的柱子" */
  const shown = $derived(spec.subarray(0, 41));

  const isInteger = $derived(Math.abs(cycles - Math.round(cycles)) < 1e-9);
  /** 首尾接缝处的高度差：这就是那个"跳变" */
  const seam = $derived(Math.abs(xs[N - 1] - xs[0]));
  /** 主峰之外的最高旁瓣 */
  const worstSide = $derived.by(() => {
    let m = -200;
    for (let i = 0; i < shown.length; i++) {
      const d = Math.abs(i - Math.round(cycles));
      if (d > 2 && shown[i] > m) m = shown[i];
    }
    return m;
  });

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  const H = 168;

  const cssVar = (name: string, fallback: string) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  };

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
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
    const cMute = cssVar('--fg-mute', '#5a6b85');

    const R = Math.min(62, cssW * 0.15);
    const cx = PAD + R + 8;
    const cy = H / 2;

    // 圆
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.strokeStyle = cLine;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 把这一段样本卷到圆上：角度 = 2πi/N，半径 = x[i]
    // 闭合 = 干净；豁口 = 泄漏
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const idx = i % N;
      const a = (TWO_PI * i) / N - Math.PI / 2;
      const r = R * (0.18 + 0.78 * (xs[idx] * 0.5 + 0.5));
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = cA1;
    ctx.lineWidth = 2;
    ctx.shadowColor = cA1;
    ctx.shadowBlur = 4;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 接缝：起点与终点（首尾相接处）拉一条线
    const a0 = -Math.PI / 2;
    const r0 = R * (0.18 + 0.78 * (xs[0] * 0.5 + 0.5));
    const r1 = R * (0.18 + 0.78 * (xs[N - 1] * 0.5 + 0.5));
    ctx.beginPath();
    ctx.moveTo(cx + r0 * Math.cos(a0), cy + r0 * Math.sin(a0));
    ctx.lineTo(cx + r1 * Math.cos(a0), cy + r1 * Math.sin(a0));
    ctx.strokeStyle = seam > 0.02 ? cA2 : cA3;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('把这一段卷回圆上', PAD, PAD - 8);

    // 右侧：那一段波形
    const x0 = cx + R + 26;
    const x1 = cssW - PAD;
    const wy = cy;
    const amp = Math.min(44, R * 0.72);
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const px = x0 + ((x1 - x0) * i) / (N - 1);
      const py = wy - xs[i] * amp;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = cA1;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // 首尾两端点 + 虚线连接（直观显示"接不上"）
    const pStart = { x: x0, y: wy - xs[0] * amp };
    const pEnd = { x: x1, y: wy - xs[N - 1] * amp };
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(pEnd.x, pEnd.y);
    ctx.lineTo(pStart.x, pStart.y);
    ctx.strokeStyle = seam > 0.02 ? cA2 : cA3;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.setLineDash([]);

    for (const p of [pStart, pEnd]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, TWO_PI);
      ctx.fillStyle = seam > 0.02 ? cA2 : cA3;
      ctx.fill();
    }

    ctx.fillStyle = cMute;
    ctx.textAlign = 'right';
    ctx.fillText(
      isInteger ? '首尾接得上' : '首尾差 ' + seam.toFixed(2),
      x1,
      wy + amp + 14
    );
  };

  let drawRaf = 0;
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
    width = host.clientWidth;
    return () => ro.disconnect();
  });

  $effect(() => {
    void cycles;
    void width;
    schedule();
  });

  const series = $derived([
    {
      data: shown,
      kind: 'bars' as const,
      color: '#4dd2ff',
      barWidth: 0.7,
      // dB 图的纵轴是 [-80, 2]，0 在最上面。柱子必须从轴底（−80）往上长，
      // 否则会变成「从 0 掉到 −80」，所有柱子一样长，看不出哪根强。
      barBase: -80,
    },
  ]);

  const marks = $derived(
    isInteger ? [] : [{ x: cycles, y: 0, color: '#ffd166', label: '真实频率' }]
  );
</script>

<div class="root" bind:this={host}>
  <div class="wheel">
    <canvas bind:this={canvas}></canvas>
  </div>

  <Slider
    label="这一段里装了几个整周期"
    bind:value={cycles}
    min={4}
    max={20}
    step={0.05}
    format={(v) => v.toFixed(2) + ' 周期'}
    ticks={[
      { v: 8, label: '8（整数）' },
      { v: 8.5, label: '8.5' },
      { v: 16, label: '16（整数）' },
    ]}
  />

  <div class="spec">
    <Plot
      series={series}
      markers={marks}
      height={168}
      yMin={-80}
      yMax={2}
      yTicks={4}
      xTicks={4}
      vGrid
      pad={{ l: 42, r: 14, t: 14, b: 34 }}
      xLabel="bin（频率）"
      yLabel="dB"
      formatY={(v) => v.toFixed(0)}
      formatX={(v) => v.toFixed(0)}
    />
    <p class="cap">前 40 个 bin 的幅度谱</p>
  </div>

  <p class="verdict" class:clean={isInteger}>
    {#if isInteger}
      完整的 {cycles.toFixed(0)} 个周期：首尾严丝合缝地接上，谱里只剩<b>一根柱子</b>，
      其余全在 {worstSide < -60 ? '−60dB 以下' : worstSide.toFixed(0) + 'dB'}——干净。
    {:else}
      首尾差 <b>{seam.toFixed(2)}</b>：这一段接不成闭环，等于在分析一个<b>每一圈都跳一下</b>的信号。
      跳变的频谱是一条 sinc，于是旁边最高的旁瓣冒到 <b>{worstSide.toFixed(1)} dB</b>。
      这不是算出错了，是这个信号在 DFT 眼里<b>真的</b>含这些频率。
    {/if}
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .wheel canvas {
    width: 100%;
    max-width: 620px;
    display: block;
    margin: 0 auto;
  }

  .spec :global(canvas) {
    max-width: 620px;
  }

  .cap {
    margin: 2px 0 0;
    font-size: 13.5px;
    color: var(--fg-mute);
    text-align: center;
  }

  .verdict {
    margin: 0;
    font-size: 15px;
    line-height: 1.75;
    color: var(--fg-dim);
    padding: 9px 12px;
    border-left: 2px solid var(--a2);
    border-radius: 0 6px 6px 0;
    background: rgba(255, 110, 199, 0.05);
  }

  .verdict.clean {
    border-left-color: var(--a3);
    background: rgba(255, 209, 102, 0.05);
  }

  .verdict :global(b) {
    color: var(--fg);
  }
</style>
