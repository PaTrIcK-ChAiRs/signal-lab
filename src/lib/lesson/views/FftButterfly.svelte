<script lang="ts">
  import { fftStages } from '$core/fft.ts';

  /**
   * FFT 的蝶形图：让"快"这件事看得见。
   *
   * 8 个点的 DFT 要算 8×8 = 64 次乘法；FFT 只要 8×3/2 = 12 次蝶形。
   * 每一层只做一件事：把两块长度相同的"子结果"两两配对，
   * 用旋转因子 w 把其中一块转一下，然后一次加、一次减。
   *
   * 为什么可以这样拆——因为 e^{-i2πk·t/N} 里 t 的奇偶可以分开算：
   *   X[k] = (t 偶数的部分) + w^k · (t 奇数的部分)
   * 而 w^{k+N/2} = -w^k，所以「同一个 w 乘一次，能同时喂给 k 和 k+N/2」。
   * 这就是蝶形一次算两个输出的原因，也是 FFT 少掉一半乘法的全部机制。
   *
   * 这张图刻意不画箭头只画节点与连线：N=8 时箭头会把画面糊满，
   * 而真正要看清的是「每一层的分组怎么越来越宽」。
   */

  const N = 8;
  const VIEW_W = 620;
  const PAD = 16;
  const H = 300;

  // 输入：一个方波（最容易看出规律的最小例子）
  const xs = new Float64Array(N);
  for (let i = 0; i < N / 2; i++) {
    xs[i] = 1;
    xs[N / 2 + i] = -1;
  }

  const stages = $derived(fftStages(xs, new Float64Array(N)));

  // step 从 1 起：step 0 是"还没做蝶形"的输入列，单独看它没有内容。
  // 一进来就停在第 1 层，看到的才是一张真的蝶形图。
  let step = $state(1);

  const cur = $derived(stages[Math.min(Math.max(step, 1), stages.length - 1)]);
  const span = $derived(cur.span);
  const layerNo = $derived(Math.min(Math.max(step, 1), stages.length - 1));
  const total = $derived(stages.length - 1);

  /** 每一层的蝶形数量：N/2 个，与层无关——这就是 O(N log N) 里的那个 N */
  const butterflies = N / 2;

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);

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
    const cDim = cssVar('--fg-dim', '#8b9ab3');

    const left = PAD + 74;
    const right = cssW - PAD - 10;
    const top = 34;
    const bottom = H - 22;
    const rowH = (bottom - top) / N;
    const colW = (right - left) / total;
    const yOf = (i: number) => top + rowH * (i + 0.5);

    /**
     * 列坐标：第 0 列（位反转后的输入）画在 left，第 s 层画在 left + colW*(s-0.5)。
     * 用函数而不是内联算，是因为第 1 层的"上一层"就是输入列，
     * 早期版本内联写 `layerNo - 1 + 0.5`，在第 1 层算出 0.5 列——输入列被推到
     * 半列外，和上面"位反转后"的标题错开半列，看起来像画错了。
     */
    const xOfLayer = (s: number) => (s <= 0 ? left : left + colW * (s - 0.5));

    // 列标题
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = cMute;
    ctx.fillText('位反转后', left, top - 6);
    for (let s = 1; s <= total; s++) {
      ctx.fillStyle = s === layerNo ? cA1 : cMute;
      ctx.fillText('第 ' + s + ' 层', xOfLayer(s), top - 6);
    }

    // 左侧行号
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < N; i++) {
      ctx.fillStyle = cMute;
      ctx.fillText('x[' + i + ']', left - 10, yOf(i));
    }

    /**
     * 三层全画出来，只把"当前层"点亮。
     *
     * 第一版只画当前层这一列，点「下一层」时整张图会整体跳一下——
     * 学生看到的是三张不相干的图，而这一屏要讲的恰恰是**同一张图在逐层变宽**。
     * 所以改成：走过的层留在画面上（略淡），还没走到的层先给个轮廓（很淡），
     * 当前层实色。这样点击时看到的是"分组一个个合并起来"，而不是"换了张图"。
     */
    for (let s = 1; s <= total; s++) {
      const st = stages[s];
      const sp = st.span;
      const past = s < layerNo;
      const now = s === layerNo;

      // 连线
      for (let base = 0; base < N; base += sp) {
        const halfLen = sp / 2;
        for (let k = 0; k < halfLen; k++) {
          const a = base + k;
          const b = base + k + halfLen;
          const xa = xOfLayer(s - 1);
          const xb = xOfLayer(s);
          const hot = now && k === 0 && base === 0;
          ctx.globalAlpha = now ? 1 : past ? 0.5 : 0.26;
          ctx.beginPath();
          ctx.moveTo(xa, yOf(a));
          ctx.lineTo(xb, yOf(a));
          ctx.strokeStyle = hot ? cA1 : now ? cMute : cLine;
          ctx.lineWidth = hot ? 1.8 : 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(xa, yOf(b));
          ctx.lineTo(xb, yOf(a));
          ctx.strokeStyle = hot ? cA2 : now ? cMute : cLine;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // 本层节点
      for (let i = 0; i < N; i++) {
        const m = Math.hypot(st.re[i], st.im[i]);
        ctx.beginPath();
        ctx.arc(xOfLayer(s), yOf(i), now ? 3.4 : 2.4, 0, Math.PI * 2);
        ctx.fillStyle = m > 1e-9 ? cA3 : cMute;
        ctx.globalAlpha = now ? 1 : past ? 0.55 : 0.3;
        if (now && m > 1e-9) {
          ctx.shadowColor = cA3;
          ctx.shadowBlur = 7;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
    }

    // 输入列（第 0 列）的节点
    for (let i = 0; i < N; i++) {
      const m0 = Math.hypot(stages[0].re[i], stages[0].im[i]);
      ctx.beginPath();
      ctx.arc(xOfLayer(0), yOf(i), 2.6, 0, Math.PI * 2);
      ctx.fillStyle = m0 > 1e-9 ? cA3 : cMute;
      ctx.globalAlpha = layerNo === 1 ? 1 : 0.6;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 只在当前层写数值（三层都写会把画面糊满）
    ctx.font = '11.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cDim;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < N; i++) {
      const v = cur.re[i];
      const iv = cur.im[i];
      const txt =
        Math.abs(iv) < 1e-9
          ? v.toFixed(1)
          : v.toFixed(1) + (iv > 0 ? '+' : '\u2212') + Math.abs(iv).toFixed(1) + 'i';
      ctx.fillText(txt, xOfLayer(layerNo) + 7, yOf(i));
    }

    // 底部说明
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `这一层：每 ${span} 个分成一组，每组 ${butterflies / (N / span)} 次蝶形`,
      PAD,
      H - 14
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
    void step;
    void width;
    schedule();
  });
</script>

<div class="root" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="ctl">
    <button onclick={() => (step = Math.max(1, step - 1))} disabled={step <= 1}>← 上一层</button>
    <span class="cnt">第 {layerNo} / {total} 层</span>
    <button onclick={() => (step = Math.min(total, step + 1))} disabled={step >= total}>
      下一层 →
    </button>
  </div>

  <div class="facts">
    <div class="fact"><span class="k">蝶形总数</span><span class="v">{butterflies} × {total} = {butterflies * total}</span></div>
    <div class="fact"><span class="k">朴素 DFT 乘法</span><span class="v">{N}² = {N * N}</span></div>
    <div class="fact"><span class="k">省下</span><span class="v">{((1 - (butterflies * total) / (N * N)) * 100).toFixed(0)}%</span></div>
  </div>

  <p class="verdict">
    N={N} 的时候差别看着不大。可乘法次数是 <b>{N}² = {N * N}</b> 对
    <b>{N} × log₂{N} / 2 = {butterflies * total}</b>——N 每翻一倍，前者涨 4 倍，
    后者只涨 2 倍多一点。1024 点的时候是 1048576 对 5120，<b>差 200 倍</b>；
    这就是为什么 1965 年 Cooley 和 Tukey 把这段代码发出来以后，整个信号处理领域变了个样子。
  </p>

  <p class="note">
    每一层的蝶形次数恒为 N/2，层数是 log₂N——所以总的乘法次数是
    <span class="mono">(N/2)·log₂N</span>。这正是「把 t 的奇偶分开递归下去」这件事
    在次数上的等价说法。
  </p>
</div>

<style>
  .root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  canvas {
    width: 100%;
    max-width: 620px;
    display: block;
    margin: 0 auto;
  }

  .ctl {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
  }

  .ctl button {
    padding: 6px 13px;
    font-size: 14.5px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--fg-dim);
    cursor: pointer;
  }

  .ctl button:hover:not(:disabled) {
    border-color: var(--a1);
    color: var(--a1);
  }

  .ctl button:disabled {
    opacity: 0.38;
    cursor: default;
  }

  .cnt {
    font-family: var(--font-mono);
    font-size: 14px;
    color: var(--fg-mute);
  }

  .facts {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .fact {
    flex: 1 1 auto;
    min-width: 100px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: rgba(19, 28, 49, 0.5);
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
    color: var(--fg);
  }

  .verdict {
    margin: 0;
    font-size: 15px;
    line-height: 1.78;
    color: var(--fg-dim);
    padding: 9px 12px;
    border-left: 2px solid var(--a1);
    border-radius: 0 6px 6px 0;
    background: rgba(77, 210, 255, 0.05);
  }

  .verdict :global(b) {
    color: var(--fg);
  }

  .note {
    margin: 0;
    font-size: 13.5px;
    color: var(--fg-mute);
    line-height: 1.7;
  }

  .mono {
    font-family: var(--font-mono);
    color: var(--fg-dim);
  }
</style>
