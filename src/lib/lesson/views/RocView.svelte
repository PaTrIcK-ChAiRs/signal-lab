<script lang="ts">
  import Slider from '$ui/Slider.svelte';
  import { geometricSequence, rocOf } from '$core/zplane.ts';

  /**
   * 同一个分式，两种序列。
   *
   * 这是 z 变换跟傅里叶变换最不一样的地方，也是课本最爱跳过的一节：
   * 光写出 X(z) = z/(z − a) 并没有确定任何一条序列。
   * 要确定它，还得说清楚这个级数在哪块区域收敛 —— 那就是收敛域 ROC。
   *
   *   ROC: |z| > |a|  →  x[n] = aⁿ     n ≥ 0（从零点往右长，因果）
   *   ROC: |z| < |a|  →  x[n] = −aⁿ    n ≤ −1（从零点往左长，反因果）
   *
   * 两个 X(z) 长得一模一样，序列却是完全相反的两个方向、符号也不同。
   *
   * ── 画图上的两个决定 ──
   * 1. ROC 要画成「无限大」，不能画成一个环。因果序列的 ROC 是 |z| > |a|，
   *    它一直往外延伸到无穷远。如果只填一圈环带，学生会以为收敛域是有限的。
   *    所以这里填满整个画布再挖掉中间那个圆（反因果反过来）。
   * 2. 反因果时零点必须画在右边。它的序列长在 n ≤ −1，也就是零点的左边。
   *    两边的方向要真的反过来，不然「往过去长」这句话在图上是看不出来的。
   */

  const VIEW_W = 680;
  const H_WIDE = 232;
  const H_NARROW = 380;
  const PAD = 14;
  const N = 24;

  let a = $state(0.72);
  let causal = $state(true);
  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  const roots = $derived([{ re: a, im: 0 }]);
  const roc = $derived(rocOf(roots, causal));
  const seq = $derived(geometricSequence(a, N, causal));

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
    const cDim = cssVar('--fg-dim', '#8b9ab3');
    const cMute = cssVar('--fg-mute', '#5a6b85');
    const cLine = cssVar('--line', '#1e293b');

    const zW = narrow ? cssW : cssW * 0.46;
    const cx = PAD + zW / 2;
    const cy = narrow ? 112 : H / 2;
    const R = narrow ? Math.min(78, (H - 160) / 2) : Math.min(70, H / 2 - 26);

    // 极点半径在画布上的像素长度（a 可能为负，取绝对值）
    const poleR = Math.min(1.25, Math.abs(a));
    const pRad = R * poleR;

    // ── ROC 阴影 ───────────────────────────
    // 因果的 ROC 是 |z| > |a|，一直延伸到无穷远。关键是别在画布内部留下边界：
    // 填到画布边缘，视觉上就是「从这里一直往外，出画面了还没完」。
    // 如果只填到一个有限半径（或一个矩形框），学生会以为收敛域到那儿就停了。
    if (causal) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cssW, H);
      ctx.arc(cx, cy, pRad, 0, Math.PI * 2, true);
      ctx.fillStyle = cA1;
      ctx.globalAlpha = 0.085;
      ctx.fill('evenodd');
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, pRad, 0, Math.PI * 2);
      ctx.fillStyle = cA2;
      ctx.globalAlpha = 0.13;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── 坐标轴 ─────────────────────────────
    const axR = Math.min(R * 1.45, zW / 2 - 10);
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - axR, cy);
    ctx.lineTo(cx + axR, cy);
    ctx.moveTo(cx, cy - axR);
    ctx.lineTo(cx, cy + axR);
    ctx.stroke();

    // 单位圆（虚线）
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = cDim;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 极点所在的圆 = ROC 的边界
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = causal ? cA1 : cA2;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, pRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;

    // 极点
    const px = cx + pRad * Math.sign(a || 1);
    ctx.fillStyle = cA2;
    ctx.shadowBlur = 11;
    ctx.shadowColor = cA2;
    ctx.beginPath();
    ctx.arc(px, cy, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 图内文字
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cA2;
    ctx.textAlign = a >= 0 ? 'right' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`z = ${a.toFixed(2)}`, px + (a >= 0 ? -8 : 8), cy - 9);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = causal ? cA1 : cA2;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    const rocLabel = causal ? `ROC: |z| > ${Math.abs(a).toFixed(2)}` : `ROC: |z| < ${Math.abs(a).toFixed(2)}`;
    ctx.fillText(rocLabel, PAD + 2, PAD + 2);

    ctx.fillStyle = cMute;
    ctx.font = '11.5px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const bottomY = cy + Math.min(axR, R) + 12;
    ctx.fillText('虚线 = 单位圆　阴影 = 级数收敛的那一块', cx, Math.min(bottomY, H - 22));

    // ── 右边：序列 ─────────────────────────
    const tx0 = narrow ? PAD + 8 : zW + 16;
    const tx1 = cssW - PAD - 10;
    const ty0 = narrow ? 214 : 40;
    const ty1 = (narrow ? H_NARROW : H_WIDE) - 34;
    const tW = Math.max(50, tx1 - tx0);
    const tH = Math.max(30, ty1 - ty0);

    const arr = causal ? seq.pos : seq.neg;
    let bound = 1;
    for (let i = 0; i < arr.length; i++) bound = Math.max(bound, Math.abs(arr[i]));
    const yOf = (v: number): number => ty1 - ((v + bound) / (2 * bound)) * tH;

    // 零点位置：因果在左端，反因果在右端
    const zeroX = causal ? tx0 : tx1;

    // 零线
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(tx0, yOf(0));
    ctx.lineTo(tx1, yOf(0));
    ctx.stroke();

    // 零点处的竖虚线，让「往哪边长」一眼可见
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(zeroX, ty0 - 2);
    ctx.lineTo(zeroX, ty1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 柱子
    const bw = Math.max(2, (tW / (N + 1)) * 0.6);
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v === 0) continue;
      const bx = causal
        ? tx0 + ((i + 0.5) / (N + 1)) * tW
        : tx1 - ((i + 0.5) / (N + 1)) * tW;
      const y0 = yOf(0);
      const y1 = yOf(v);
      ctx.fillStyle = causal ? cA1 : cA2;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(bx - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0));
    }
    ctx.globalAlpha = 1;

    // 说明
    // 标签和箭头必须分居两端：反因果时序列在画布右侧、文字在左侧，
    // 两个都靠左写会重叠成一团（试过，图上出现「时间 n-aⁿ」这种乱码）。
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText(causal ? 'n ≥ 0：aⁿ，从零点往右长' : 'n ≤ −1：−aⁿ，从零点往左长', tx0, ty0 - 8);

    ctx.fillStyle = cDim;
    ctx.textAlign = 'right';
    ctx.fillText(causal ? '时间 n →' : '时间 n ←', tx1, ty0 - 8);

    ctx.fillStyle = cMute;
    ctx.font = '11.5px "Cascadia Mono", Consolas, monospace';
    // 零点标注要躲到柱子不占的那一侧：因果序列全在零线之上（柱子往上长），
    // 所以标签写到线下面；反因果全在之下（柱子往下长），标签写到线上面。
    // 反因果时零点还贴着画布右边缘，居中对齐会被切掉一半，所以改成右对齐。
    if (causal) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('n = 0', zeroX, yOf(0) + 5);
    } else {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('n = 0', zeroX - 4, yOf(0) - 5);
    }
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
    void causal;
    void width;
    schedule();
  });
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="chips">
    <button class="chip" class:on={causal} onclick={() => (causal = true)}>因果（n ≥ 0）</button>
    <button class="chip" class:on={!causal} onclick={() => (causal = false)}>反因果（n ≤ −1）</button>
  </div>

  <Slider
    label="极点位置 a（同一个分式，两个答案）"
    bind:value={a}
    min={-0.95}
    max={0.95}
    step={0.01}
    ticks={[{ v: -0.5, label: '−0.5' }, { v: 0, label: '0' }, { v: 0.7, label: '0.7' }]} />

  <p class="hint">
    两个按钮指向<b>同一个 X(z) = z/(z − a)</b>，序列却完全相反：一个从零点往右长、一个往左长，符号还差一个负号。
    所以 z 变换的答案永远是「分式 + 收敛域」一对，只给分式是不完整的。
    工程上造得出来的系统都<b>因果</b>，所以实际用的是外面那一半：|z| &gt; 最大极点半径。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 100%;
    max-width: 680px;
    margin: 0 auto;
  }
  canvas {
    width: 100%;
    max-width: 680px;
    display: block;
  }
  .chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .chip {
    font-family: var(--font-sans);
    font-size: 14px;
    color: var(--fg-mute);
    background: transparent;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 6px 14px;
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s, background 0.15s;
  }
  .chip:hover {
    color: var(--fg-dim);
    border-color: var(--fg-mute);
  }
  .chip.on {
    color: var(--a1);
    border-color: color-mix(in srgb, var(--a1) 55%, transparent);
    background: var(--a1-08);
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
