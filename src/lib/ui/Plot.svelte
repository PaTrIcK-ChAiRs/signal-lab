<script lang="ts">
  /**
   * Plot —— 全项目唯一的绘图基座。
   *
   * 为什么不引图表库：市面上的库都假设「数据变了 → 重画整张图」，
   * 而这里需要的是「拖一个点 → 60fps 重算并重画」，还要精确控制辉光、
   * 网格、留白这些教学上影响可读性的细节。
   *
   * 关键实现决定：
   *  1. 用 devicePixelRatio 缩放，Retina 上曲线不糊；
   *  2. 辉光用 shadowBlur 而不是复制路径多次描边，快且够用；
   *  3. 重画走 requestAnimationFrame 合并，避免一个事件触发多次绘制。
   */
  import type { PlotProps, Series } from './plot-types.ts';

  let {
    series = [],
    markers = [],
    height = 260,
    yMin,
    yMax,
    xMin = 0,
    xMax,
    yTicks = 4,
    xTicks = 0,
    vGrid = false,
    xLabel = '',
    yLabel = '',
    pad = { l: 52, r: 16, t: 16, b: 34 },
    formatY,
    formatX,
    onpick,
  }: PlotProps = $props();

  /** 取第 i 个点的横坐标：优先用序列自带的 x，否则退回下标 */
  const xOf = (s: Series, i: number): number => (s.x && i < s.x.length ? s.x[i] : i);

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(640);
  let dpr = 1;

  /** 观察容器宽度，自适应 */
  $effect(() => {
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 640;
      if (w > 0) width = w;
    });
    ro.observe(host);
    return () => ro.disconnect();
  });

  /**
   * 左边距要按刻度文字的实际宽度来定，而不是写死 pad.l。
   *
   * 坑：pad.l 默认 52，但刻度可能是 "0.15"、"−1.05"、"100.0" —— 窄图里
   * 52px 装不下，刻度文字就被左边界裁掉一半（截图里 "0.15" 显示成 ".15"）。
   * 反过来，画 "1" 这种一位数时 52px 又浪费。
   *
   * 所以这里用 measureText 量一遍最宽的那个刻度，再加 8px 间隙。
   * 它是普通 let 而不是 $state：只在 draw() 里算一次，不需要触发响应式更新。
   */
  let effL = 52;

  /**
   * 只算 y 范围（与左边距无关）。
   * 拆出来是因为左边距要靠刻度文字的宽度决定，而刻度文字要先知道 y 范围才能生成。
   */
  const resolveY = () => {
    let lo = yMin;
    let hi = yMax;
    if (lo === undefined || hi === undefined) {
      let a = Infinity;
      let b = -Infinity;
      for (const s of series) {
        for (let i = 0; i < s.data.length; i++) {
          const v = s.data[i];
          if (!Number.isFinite(v)) continue;
          if (v < a) a = v;
          if (v > b) b = v;
        }
      }
      for (const m of markers) {
        if (m.y < a) a = m.y;
        if (m.y > b) b = m.y;
      }
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        a = -1;
        b = 1;
      }
      if (a === b) {
        a -= 0.5;
        b += 0.5;
      }
      // 给 Gibbs 那类过冲留余量：上下各扩 6%
      const span0 = b - a;
      if (lo === undefined) lo = a - span0 * 0.06;
      if (hi === undefined) hi = b + span0 * 0.06;
    }
    return { lo: lo!, hi: hi! };
  };

  const resolve = () => {
    const { lo, hi } = resolveY();
    const innerW = Math.max(1, width - effL - pad.r);
    // 有横轴标题时，从绘图区里再让出 14px 给它。
    //
    // 坑：xLabel 原来直接画在 cssH-3，而横轴刻度画在 pad.t+innerH+7（11px 字，
    // 从 top 基线往下长 18px）。pad.b=26 时刻度底边到 height-8，标题占
    // height-14 ~ height-3 —— 两者叠在一起，"时间（采样点）" 正好盖住中间的刻度。
    // 轴标题不是浮在画布外面的东西，它必须在布局里占一行。
    const labelPad = xLabel ? 14 : 0;
    const innerH = Math.max(1, height - pad.t - pad.b - labelPad);

    let hiX = xMax;
    if (hiX === undefined) {
      let h = -Infinity;
      for (const s of series) {
        if (s.data.length === 0) continue;
        h = Math.max(h, xOf(s, s.data.length - 1));
      }
      hiX = Number.isFinite(h) && h > xMin ? h : Math.max(1, xMin + 1);
    }
    return { innerW, innerH, lo: lo!, hi: hi!, hiX };
  };

  let raf = 0;
  const schedule = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  };

  const draw = () => {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, width);
    const cssH = height;

    /**
     * 只改 canvas 的「后备像素」尺寸，不改它的 CSS 尺寸。
     *
     * 之前这里写过 canvas.style.width = `${cssW}px`，在窄屏上会形成反馈环：
     * canvas 用旧宽度（640）撑宽了容器 → ResizeObserver 量到 640 → 永远不缩回去。
     * 现在布局宽度完全交给 CSS（width:100%），JS 只负责按容器宽度分配像素。
     */
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    canvas.style.height = `${cssH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const css = getComputedStyle(document.documentElement);
    const a1 = css.getPropertyValue('--a1').trim() || '#4dd2ff';
    const lineCol = css.getPropertyValue('--line').trim() || '#1e293b';
    const muteCol = css.getPropertyValue('--fg-mute').trim() || '#5a6b85';

    // ---- 量一次刻度文字的最大宽度，决定左边距 ----
    // 必须在 resolve() 之前算，因为 innerW 依赖 effL。
    {
      let maxW = 0;
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      const { lo: lo0, hi: hi0 } = resolveY();
      const span0 = hi0 - lo0 || 1;
      const n0 = Math.max(1, yTicks);
      for (let i = 0; i <= yTicks; i++) {
        const v = lo0 + (span0 * i) / n0;
        const label = formatY ? formatY(v) : Math.abs(v) < 1e-12 ? '0' : v.toFixed(2);
        const w = ctx.measureText(label).width;
        if (w > maxW) maxW = w;
      }
      effL = Math.max(24, Math.round(maxW) + 12);
      // 调用方显式给了更大的左边距时尊重它
      if (pad.l > effL) effL = pad.l;
    }

    const { innerW, innerH, lo, hi, hiX } = resolve();
    const span = hi - lo || 1;
    const xToPx = (x: number) => effL + ((x - xMin) / (hiX - xMin || 1)) * innerW;
    const yToPx = (y: number) => pad.t + innerH - ((y - lo) / span) * innerH;

    // ---- 水平网格（只有水平线，设计规则）----
    if (yTicks > 0) {
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= yTicks; i++) {
        const v = lo + (span * i) / yTicks;
        const py = Math.round(yToPx(v)) + 0.5;
        ctx.moveTo(effL, py);
        ctx.lineTo(effL + innerW, py);
      }
      ctx.stroke();
      ctx.restore();

      // 刻度文字
      ctx.save();
      ctx.fillStyle = muteCol;
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= yTicks; i++) {
        const v = lo + (span * i) / yTicks;
        const label = formatY ? formatY(v) : Math.abs(v) < 1e-12 ? '0' : v.toFixed(2);
        ctx.fillText(label, effL - 6, yToPx(v));
      }
      ctx.restore();
    }

    // ---- 竖直网格（可选）----
    if (vGrid) {
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const nx = xTicks > 0 ? xTicks : 8;
      for (let i = 0; i <= nx; i++) {
        const px = Math.round(effL + (innerW * i) / nx) + 0.5;
        ctx.moveTo(px, pad.t);
        ctx.lineTo(px, pad.t + innerH);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ---- 横轴刻度文字（xTicks > 0 才画）----
    if (xTicks > 0) {
      ctx.save();
      ctx.fillStyle = muteCol;
      ctx.font = '13px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let i = 0; i <= xTicks; i++) {
        const v = xMin + ((hiX - xMin) * i) / xTicks;
        const label = formatX ? formatX(v) : v.toFixed(1);
        // 两端对齐内缩，避免文字被裁掉
        ctx.textAlign = i === 0 ? 'left' : i === xTicks ? 'right' : 'center';
        ctx.fillText(label, xToPx(v), pad.t + innerH + 7);
      }
      ctx.restore();
    }

    // ---- 零线 ----
    if (lo < 0 && hi > 0) {
      ctx.save();
      ctx.strokeStyle = muteCol;
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      const zy = Math.round(yToPx(0)) + 0.5;
      ctx.moveTo(effL, zy);
      ctx.lineTo(effL + innerW, zy);
      ctx.stroke();
      ctx.restore();
    }

    // ---- 数据 ----
    for (const s of series) drawSeries(ctx, s, xToPx, yToPx);

    // ---- 标记点 ----
    for (const m of markers) {
      const px = xToPx(m.x);
      const py = yToPx(m.y);
      const col = m.color || a1;

      // 先画贯穿的竖线（如果要求）。放在圆点之前，圆点才压在线的顶端，
      // 视觉上像「线从这里挂下去」，而不是两条东西各画各的。
      if (m.vertical) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, pad.t + innerH);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, m.draggable ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (m.draggable) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (m.label) {
        ctx.save();
        ctx.fillStyle = col;
        ctx.font = '13px "Cascadia Mono", Consolas, monospace';
        // 默认写在圆点右侧；labelAlign: 'right' 表示写到左侧。
        // 两条相邻边界线靠得很近时（f_max 与 fs/2），一个往右一个往左才不叠。
        const toLeft = m.labelAlign === 'right';
        ctx.textAlign = toLeft ? 'right' : 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(m.label, px + (toLeft ? -9 : 9), py - 7);
        ctx.restore();
      }
    }

    // ---- 轴标签 ----
    //
    // 这里的位置是踩过坑的：最初 yLabel 画在 translate(12, pad.t + 4)，
    // 也就是刻度文字列的左上方，结果和第一个刻度（比如 "1.05"）叠在一起，
    // 两串字挤成一团黑块，比不画还糟。xLabel 也有同样的问题——右对齐画在
    // 右下角，正好压在最后一个横轴刻度上。
    //
    // 现在的规则简单：**轴标签只占用刻度文字不用的空位**。
    //   yLabel 放图内左上角（pad.l 右侧，因为刻度列在 pad.l 左边）
    //   xLabel 放底边正中（刻度用左右两端，中间是空的）
    ctx.save();
    ctx.fillStyle = muteCol;
    ctx.font = '13px "Microsoft YaHei", system-ui, sans-serif';
    if (xLabel) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(xLabel, effL + innerW / 2, cssH - 3);
    }
    if (yLabel) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      // 夹一下：pad.t 小于 16 的图（比如 RingShow 的 12）如果照 pad.t - 5 画，
      // 字会跑出画布上沿被切掉半截（"h(t)" 只剩下半）。至少要留出一整行字高。
      ctx.fillText(yLabel, effL + 2, Math.max(11, pad.t - 5));
    }
    ctx.restore();
  };

  const drawSeries = (
    ctx: CanvasRenderingContext2D,
    s: Series,
    xToPx: (x: number) => number,
    yToPx: (y: number) => number
  ) => {
    const data = s.data;
    const n = data.length;
    if (n === 0) return;

    const css = getComputedStyle(document.documentElement);
    const col = s.color || css.getPropertyValue('--a1').trim() || '#4dd2ff';
    const negCol = css.getPropertyValue('--a2').trim() || '#ff6ec7';
    const kind = s.kind ?? 'line';

    ctx.save();
    ctx.globalAlpha = s.alpha ?? 1;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = s.width ?? 2.1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (s.dash?.length) ctx.setLineDash(s.dash);

    if (kind === 'bars') {
      /**
       * 柱状：用于频谱、逐点乘积。
       *
       * 柱宽有两种算法，取决于调用方给没给 `barWidth`：
       *  - 缺省：绘图区宽度 ÷ 数据点数 × 0.7，柱子之间留 30% 空隙。
       *    只在「x 就是下标、下标上都有柱」时正确（频谱图就是这种情况）。
       *  - 给了 barWidth：按**数据坐标**换算成像素。逐点乘积那种
       *    「50 个时间格里只有 9 根柱」的图必须用它，否则柱子会糊成一片。
       */
      const { lo: loBars, hi: hiBars, hiX: hiXBars } = resolve();
      const plotW = width - effL - pad.r;
      const spanX = hiXBars - xMin || 1;
      const pxPerUnit = plotW / spanX;
      const bwAuto = Math.max(1, plotW / n);
      const bw = s.barWidth !== undefined ? Math.max(1, s.barWidth * pxPerUnit) : bwAuto;
      /**
       * 基线：缺省 0，但必须夹进可视范围。
       *
       * dB 谱（yMin=-80, yMax=2）是最典型的情形：0 在轴的顶端附近，柱子从 0 往下
       * 长到 −80，全部一样长，图上完全看不出哪根强。调用方给 `barBase: -80`
       * 就能让柱子从轴底往上长。夹取是必须的——外面的基线会把柱子画到画布外。
       */
      const baseVal = s.barBase ?? 0;
      const zeroY = yToPx(Math.min(Math.max(baseVal, loBars), hiBars));
      for (let i = 0; i < n; i++) {
        const v = data[i];
        if (!Number.isFinite(v)) continue;
        const px = xToPx(xOf(s, i));
        const py = yToPx(v);
        const h = Math.abs(zeroY - py);
        if (h < 0.5) continue;
        ctx.globalAlpha = (s.alpha ?? 1) * 0.9;
        ctx.fillStyle = s.signedArea && v < 0 ? negCol : col;
        const w = s.barWidth !== undefined ? bw : bw * 0.7;
        ctx.fillRect(px - w / 2, Math.min(zeroY, py), w, h);
      }
      ctx.restore();
      return;
    }

    /**
     * 面积填充。
     *
     * signedArea 时正负分开着色——这是讲课用的：讲「正负半周面积互相抵消」时，
     * 一张图两个颜色比两张图直观得多。所以这里按符号把折线切成若干段分别闭合成多边形。
     */
    if (s.area || s.signedArea) {
      const { lo: loFill } = resolve();
      const base = yToPx(loFill > 0 ? loFill : 0);
      const fillAlpha = s.fillAlpha ?? (s.alpha === undefined ? 0.14 : s.alpha * 0.14);
      if (s.signedArea) {
        let segStart = 0;
        let segSign = 0;
        for (let i = 0; i <= n; i++) {
          const v = i < n ? data[i] : 0;
          const sign = i < n && Number.isFinite(v) ? Math.sign(v) : 0;
          if (i === 0) {
            segSign = sign;
            continue;
          }
          if (sign !== segSign || i === n) {
            // 闭合 [segStart, i-1] 这一段（跨越零点处用插值把三角形补齐）
            ctx.beginPath();
            ctx.moveTo(xToPx(xOf(s, segStart)), base);
            for (let k = segStart; k < i; k++) {
              if (!Number.isFinite(data[k])) continue;
              ctx.lineTo(xToPx(xOf(s, k)), yToPx(data[k]));
            }
            ctx.lineTo(xToPx(xOf(s, i - 1)), base);
            ctx.closePath();
            ctx.globalAlpha = fillAlpha;
            ctx.fillStyle = segSign < 0 ? negCol : col;
            ctx.fill();
            segStart = i;
            segSign = sign;
          }
        }
        ctx.globalAlpha = s.alpha ?? 1;
        ctx.fillStyle = col;
      } else {
        ctx.beginPath();
        ctx.moveTo(xToPx(xOf(s, 0)), base);
        for (let i = 0; i < n; i++) {
          const v = data[i];
          ctx.lineTo(xToPx(xOf(s, i)), Number.isFinite(v) ? yToPx(v) : base);
        }
        ctx.lineTo(xToPx(xOf(s, n - 1)), base);
        ctx.closePath();
        ctx.globalAlpha = fillAlpha;
        ctx.fill();
        ctx.globalAlpha = s.alpha ?? 1;
      }
    }

    if (s.glow !== false && s.width !== 0) {
      ctx.shadowColor = col;
      // 4px：糊掉的辉光会吃掉 Gibbs 振铃，这是功能性参数
      ctx.shadowBlur = 4;
      ctx.globalAlpha = (s.alpha ?? 1) * 0.32;
      ctx.lineWidth = (s.width ?? 2.1) + 2.6;
      strokePath(ctx, s, kind, xToPx, yToPx);
      ctx.globalAlpha = s.alpha ?? 1;
      ctx.lineWidth = s.width ?? 2.1;
    }

    if (kind === 'dots') {
      for (let i = 0; i < n; i++) {
        const v = data[i];
        if (!Number.isFinite(v)) continue;
        ctx.beginPath();
        ctx.arc(xToPx(xOf(s, i)), yToPx(v), (s.width ?? 2.1) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.width !== 0) {
      /**
       * width: 0 = 只填面积、不描线。
       * 注意不能靠 ctx.lineWidth = 0 来做这件事：Canvas 规范里把 lineWidth 设成
       * 0 是**忽略赋值**（非法值），画出来还是上一个线宽，等于没关掉。
       * 所以只能在这里显式跳过。用途：把「总和」这一类派生量画成纯填充的底色层，
       * 免得虚线压在真曲线上让人误以为「还有第三条曲线」。
       */
      strokePath(ctx, s, kind, xToPx, yToPx);
    }

    ctx.restore();
  };

  const strokePath = (
    ctx: CanvasRenderingContext2D,
    s: Series,
    kind: string,
    xToPx: (x: number) => number,
    yToPx: (y: number) => number
  ) => {
    const data = s.data;
    const n = data.length;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const v = data[i];
      if (!Number.isFinite(v)) {
        started = false;
        continue;
      }
      const px = xToPx(xOf(s, i));
      const py = yToPx(v);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else if (kind === 'step') {
        ctx.lineTo(px, yToPx(data[i - 1]));
        ctx.lineTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  };

  // 属性变化就重画
  $effect(() => {
    // 读一遍依赖，建立响应式追踪
    void series;
    void markers;
    void width;
    void height;
    void yMin;
    void yMax;
    schedule();
  });

  // ---------- 交互：把像素坐标翻译成数据坐标 ----------
  let dragging = $state(false);

  const toData = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const { innerW, innerH, lo, hi, hiX } = resolve();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const x = xMin + ((px - effL) / innerW) * (hiX - xMin);
    const y = lo + ((pad.t + innerH - py) / innerH) * (hi - lo);
    return { x, y };
  };

  const handleDown = (ev: PointerEvent) => {
    if (!onpick) return;
    dragging = true;
    canvas.setPointerCapture(ev.pointerId);
    onpick(toData(ev));
  };

  const handleMove = (ev: PointerEvent) => {
    if (!dragging || !onpick) return;
    onpick(toData(ev));
  };

  const handleUp = (ev: PointerEvent) => {
    dragging = false;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
  };
</script>

<div class="plot" bind:this={host} style:height={`${height}px`}>
  <canvas
    bind:this={canvas}
    onpointerdown={handleDown}
    onpointermove={handleMove}
    onpointerup={handleUp}
    onpointercancel={handleUp}
    class:pickable={!!onpick}
  ></canvas>
</div>

<style>
  .plot {
    position: relative;
    width: 100%;
    /* 防止首次渲染时 canvas 的像素宽度把父容器撑破 */
    max-width: 100%;
  }
  canvas {
    display: block;
    width: 100%;
    max-width: 100%;
  }
  canvas.pickable {
    cursor: crosshair;
    touch-action: none;
  }
</style>
