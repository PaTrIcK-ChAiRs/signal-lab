<script lang="ts">
  /**
   * 车轮效应 —— 采样这件事最直观的入口。
   *
   * ── 三个设计决定 ──
   *
   * 1. **淡色辐条 = 物理上转到哪，实色辐条 = 帧里显示到哪。**
   *    如果只画一个连续转动的轮子，观众看到的是"上帝视角"，
   *    根本不会觉得采样有任何问题。必须把这两件事拆成两个东西同时存在，
   *    错觉才有立足点——眼睛看到的是实色那根，而它只是每 1/fs 秒才更新一次。
   *
   * 2. **轮缘上留下最近几帧的残影点。**
   *    倒转不是一帧能看出来的，是"点 3 落在点 2 的左边"这种跨帧关系推出来的。
   *    不画残影，观众只能看到一个跳来跳去的辐条，说不清错觉从哪来。
   *
   * 3. **下方那条脉冲串。**
   *    它把"采样"从一个抽象名词变成一排物理事件。
   *    观众能数出"这一秒只看了两三次"。
   */
  import Slider from '$ui/Slider.svelte';
  import { perceivedFreq } from '$core/sample.ts';

  const TWO_PI = Math.PI * 2;
  const PAD = 16;
  const VIEW_W = 620;
  /** 高度 = 上边距 + 圆（2R）+ 脉冲串区。R 变大之后必须一起变大，否则底部文字掉出画布 */
  const H = 452;
  /** 只留一根可追踪的辐条，见 draw() 里的注释 */
  const TRAIL = 4;

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(VIEW_W);

  /** 轮子每秒转多少圈 */
  let fReal = $state(1.8);
  /** 每秒看几眼 */
  let fs = $state(2);
  let playing = $state(true);

  /** 当前落在第几帧 */
  let frameIdx = $state(0);
  /** 帧内的位置，[0,1) */
  let phase = $state(0);

  const perceived = $derived(perceivedFreq(fReal, fs));

  /** 帧与帧之间轮子实际转过的圈数 */
  const turnPerFrame = $derived(fReal / fs);
  /** 但看到的是这个（卷到 ±0.5 圈） */
  const seenPerFrame = $derived(perceived / fs);

  $effect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      phase += dt * fs;
      while (phase >= 1) {
        phase -= 1;
        frameIdx += 1;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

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

  /** 把角度收进 [0, 2π) */
  const wrap = (a: number) => {
    const m = a % TWO_PI;
    return m < 0 ? m + TWO_PI : m;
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
    const cMute = col('--fg-mute', '#5a6b85');

    /* 半径由高度倒推：2R + 116（脉冲串占用的高度）不能超过 H */
    const R = Math.min(146, cssW * 0.28);
    const cx = cssW / 2;
    const cy = PAD + R + 26;

    /* ── 轮盘底 ── */
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TWO_PI);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.stroke();

    /* ── 淡色的真实位置（连续转动） ──
       只画一根辐条，不画六根。
       真实的轮子六根辐条长得一模一样，于是每转过 60° 就有人把它认成另一根——
       那会引入**第二套**错觉（辐条看着正转、轮缘的点却在倒转），学生只会觉得图错了。
       这一屏要讲的只有一件事：轮缘上那个点的跨帧关系。所以辐条只留一根当参照物。 */
    const aTrue = wrap((TWO_PI * fReal * (frameIdx + phase)) / fs);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(aTrue) * R * 0.93, cy - Math.sin(aTrue) * R * 0.93);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = cA1;
    ctx.globalAlpha = 0.26;
    ctx.stroke();
    ctx.restore();

    /* ── 实色的「帧里看到的」（只在帧时刻更新） ── */
    const aFrame = wrap((TWO_PI * fReal * frameIdx) / fs);
    ctx.save();
    ctx.shadowColor = cA1;
    ctx.shadowBlur = s0Glow();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(aFrame) * R * 0.93, cy - Math.sin(aFrame) * R * 0.93);
    ctx.lineWidth = 2.9;
    ctx.strokeStyle = cA1;
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.restore();

    /* ── 最近几帧的残影：倒转是靠这些点之间的关系看出来的 ── */
    const trailR = R + 13;
    const pts: { a: number; k: number }[] = [];
    for (let k = TRAIL - 1; k >= 0; k--) {
      const idx = frameIdx - k;
      if (idx < 0) continue;
      pts.push({ a: wrap((TWO_PI * fReal * idx) / fs), k });
    }
    // 相邻两帧的角度差（卷到 ±π），就是「看起来转了多少」
    for (let i = 1; i < pts.length; i++) {
      let d = pts[i].a - pts[i - 1].a;
      while (d > Math.PI) d -= TWO_PI;
      while (d < -Math.PI) d += TWO_PI;
      if (Math.abs(d) < 0.02) continue; // 几乎没动，别画出糊成一团的东西
      drawArcArrow(ctx, cx, cy, trailR, pts[i - 1].a, pts[i - 1].a + d, d > 0 ? cA3 : cA2);
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const px = cx + Math.cos(p.a) * trailR;
      const py = cy - Math.sin(p.a) * trailR;
      const newest = i === pts.length - 1;
      ctx.beginPath();
      ctx.arc(px, py, newest ? 5 : 3.4, 0, TWO_PI);
      ctx.fillStyle = newest ? cA3 : 'rgba(255, 209, 102, 0.55)';
      ctx.shadowColor = cA3;
      ctx.shadowBlur = newest ? 12 : 5;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    /* ── 轮心读数 ──
       必须垫一块底色：读数直接压在辐条上时，那些 1.2px 的淡线会从数字中间穿过去，
       数字反而看不清了。这块底不是装饰，是可读性。 */
    const plateW = 96;
    const plateH = 46;
    ctx.beginPath();
    ctx.roundRect(cx - plateW / 2, cy - plateH / 2, plateW, plateH, 9);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = perceived >= 0 ? cA1 : cA2;
    ctx.font = '600 21px "Cascadia Mono", Consolas, monospace';
    ctx.fillText(`${perceived >= 0 ? '+' : '−'}${Math.abs(perceived).toFixed(2)}`, cx, cy - 8);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = cMute;
    ctx.fillText('圈/秒（看起来）', cx, cy + 13);
    ctx.textBaseline = 'alphabetic';

    /* ── 顶部的「真实 vs 看到」两行 ── */
    ctx.textAlign = 'left';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = cA1;
    ctx.fillText(`物理上转：${fReal.toFixed(2)} 圈/秒`, PAD, 22);
    const seenAbs = Math.abs(perceived);
    const state =
      seenAbs < 0.02 ? '看起来停住了' : perceived > 0 ? '看起来正着转' : '看起来倒着转';
    ctx.fillStyle = seenAbs < 0.02 ? cMute : perceived > 0 ? cA1 : cA2;
    ctx.textAlign = 'right';
    ctx.fillText(state, cssW - PAD, 22);
    ctx.textAlign = 'left';

    /* ── 底部的采样脉冲串：把「采样」变成一排看得见的事件 ──
       根数必须等于 fs —— 这一条画的是「一秒钟里相机睁了几次眼」。
       早先按容器宽度铺满估算根数，结果 fs=2 时画了二十根，
       图注写着「2.0 帧/秒」，图上却有二十个刻度，学生数一遍就发现对不上。 */
    const py = cy + R + 44;
    const x0 = PAD + 6;
    const x1 = cssW - PAD - 6;
    const span = Math.max(1, Math.round(fs));
    ctx.font = '12.5px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = cMute;
    ctx.fillText(`相机每次睁眼（这 1 秒里只有 ${span} 次）`, x0, py - 9);

    ctx.beginPath();
    ctx.moveTo(x0, py + 14);
    ctx.lineTo(x1, py + 14);
    ctx.strokeStyle = 'rgba(30, 41, 59, 1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < span; i++) {
      const px = x0 + ((x1 - x0) * i) / Math.max(1, span - 1);
      const isNow = i === span - 1;
      ctx.beginPath();
      ctx.moveTo(px, py - 2);
      ctx.lineTo(px, py + 14);
      ctx.lineWidth = isNow ? 2.4 : 1.4;
      ctx.strokeStyle = isNow ? cA3 : 'rgba(77, 210, 255, 0.4)';
      if (isNow) {
        ctx.shadowColor = cA3;
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = cMute;
    ctx.textAlign = 'right';
    ctx.fillText(`${fs.toFixed(1)} 帧 / 秒`, x1, py + 30);
    ctx.textAlign = 'left';
  };

  /** 辉光强度：曲线不能糊 —— 这是设计规则第 2 条 */
  const s0Glow = () => 4;

  const drawArcArrow = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    a0: number,
    a1: number,
    color: string
  ) => {
    const d = a1 - a0;
    const steps = Math.max(6, Math.round(Math.abs(d) / 0.07));
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = a0 + d * (i / steps);
      const px = cx + Math.cos(a) * r;
      const py = cy - Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.75;
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    ctx.stroke();

    // 末端箭头
    const aEnd = a0 + d;
    const ex = cx + Math.cos(aEnd) * r;
    const ey = cy - Math.sin(aEnd) * r;
    const tang = aEnd + (d >= 0 ? Math.PI / 2 : -Math.PI / 2);
    // 切线方向（屏幕上）
    const tx = -Math.sin(aEnd) * (d >= 0 ? 1 : -1);
    const ty = -Math.cos(aEnd) * (d >= 0 ? 1 : -1);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - tx * 7 - Math.cos(tang) * 3.4, ey - ty * 7 - Math.sin(tang) * 3.4);
    ctx.lineTo(ex - tx * 7 + Math.cos(tang) * 3.4, ey - ty * 7 + Math.sin(tang) * 3.4);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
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
    void frameIdx;
    void phase;
    void fReal;
    void fs;
    void width;
    schedule();
  });
</script>

<div class="wheel" bind:this={host}>
  <canvas bind:this={canvas}></canvas>

  <div class="knobs">
    <Slider
      label="轮子实际转速"
      bind:value={fReal}
      min={0.2}
      max={5}
      step={0.05}
      unit=" 圈/秒"
      format={(v) => (v as number).toFixed(2)}
    />
    <Slider
      label="每秒看几眼（采样率）"
      bind:value={fs}
      min={0.8}
      max={6}
      step={0.1}
      unit=" 帧/秒"
      format={(v) => (v as number).toFixed(1)}
      ticks={[
        { v: 1.5, label: '1.5' },
        { v: 2, label: '2' },
        { v: 4, label: '4' },
        { v: 6, label: '6' },
      ]}
    />
  </div>

  <div class="row">
    <button class="play" onclick={() => (playing = !playing)}>
      {playing ? '▮▮ 停一下' : '▶ 接着转'}
    </button>
    <span class="fact">
      {#if Math.abs(perceived) < 0.02}
        每一帧轮子正好转整数圈（{turnPerFrame.toFixed(2)}），所以每一帧看起来都一模一样——<b>轮子像被钉住了</b>。
      {:else if perceived < 0}
        每帧实际转过 {turnPerFrame.toFixed(2)} 圈，但相机只拍到开头那一下，
        剩下的 {(turnPerFrame % 1).toFixed(2)} 圈没人看见——于是点 3 落在点 2 的<b>左边</b>，看起来在倒转。
      {:else}
        每帧转过 {turnPerFrame.toFixed(2)} 圈，落在前一张的前面，
        所以方向是对的，只是<b>慢了好几倍</b>。
      {/if}
    </span>
  </div>

  <div class="hint">
    把转速滑块慢慢往右推，盯住轮缘上那几个黄点：转速越高，画面不只是变快，
    它会突然变慢、然后倒着走。这只是因为你每秒钟只看了它 {fs.toFixed(0)} 眼。
    <b>如果每秒看 100 眼，它就一直正着转</b>——这就是采样定理在管的事。
  </div>
</div>

<style>
  .wheel {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 100%;
    max-width: 620px;
    margin: 0 auto;
  }

  canvas {
    width: 100%;
    max-width: 620px;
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

  .play {
    font: inherit;
    font-size: 14px;
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: rgba(19, 28, 49, 0.7);
    color: var(--fg-dim);
    cursor: pointer;
    white-space: nowrap;
    transition: border-color 0.15s, color 0.15s;
  }

  .play:hover {
    border-color: var(--a1);
    color: var(--a1);
  }

  .fact {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    flex: 1;
    min-width: 220px;
  }

  .fact b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  .hint {
    font-size: 13.5px;
    line-height: 1.75;
    color: var(--fg-mute);
    padding-top: 7px;
    border-top: 1px solid var(--line-soft);
  }

  .hint b {
    color: var(--fg-dim);
    font-weight: 600;
  }

  @media (max-width: 560px) {
    .row {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }
  }
</style>
