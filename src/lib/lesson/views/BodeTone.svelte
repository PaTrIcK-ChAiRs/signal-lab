<script lang="ts">
  import Slider from '$ui/Slider.svelte';
  import {
    biquad,
    responseAt,
    logSpaced,
    applyFilter,
    type BiquadKind
  } from '$core/filters.ts';
  import { playSamples, stopAllSamples } from '$core/audio.ts';

  /**
   * 第 6 课的主图：频率响应。
   *
   * 为什么自绘而不复用 Plot：这一课的主角是「对数横轴 + dB 纵轴」。
   * Plot 的横轴是线性的，把 20..20000 Hz 放进去，20..2000 这十倍的细节
   * 只能分到十分之一的宽度——而低频恰恰是学生最需要看清楚的地方。
   * 刻度也必须干净（100 / 1k / 10k），等分刻度做不到这件事。
   *
   * 两张图共用一条横轴，上下对齐：上面是「每个频率被放大/衰减多少」，
   * 下面是「每个频率被推迟多少」。这两条曲线是同一次除法 H(s) 的模和角，
   * 拆开画只是为了让它们各自可读，不是两个独立的东西。
   */

  const FS = 48000;
  const F_LO = 20;
  const F_HI = 20000;
  const PTS = 520;
  const VIEW_W = 700;
  const PAD_L = 54;
  const PAD_R = 18;
  const TOP_Y = 18;
  const TOP_H = 176;
  const BOT_Y = 232;
  const BOT_H = 92;
  // 372 而不是 352：横轴刻度在 BOT_Y+BOT_H+7、标题在 +22，
  // 11px 的字从 top 基线往下还有 11px，352 会把标题切掉半行。
  const H = 372;

  const KINDS: { id: BiquadKind; label: string }[] = [
    { id: 'lowpass', label: '低通' },
    { id: 'highpass', label: '高通' },
    { id: 'bandpass', label: '带通' },
    { id: 'notch', label: '陷波' }
  ];

  let kind = $state<BiquadKind>('lowpass');
  let f0 = $state(1200);
  let qVal = $state(0.707);
  let playing = $state(false);

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(VIEW_W);
  let drawRaf = 0;

  const cssVar = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  /** 一条曲线：频率（对数间隔）、增益 dB、展开后的相位（度） */
  const curve = $derived.by(() => {
    const c = biquad(kind, FS, f0, qVal);
    const f = logSpaced(F_LO, F_HI, PTS);
    const db = new Float64Array(PTS);
    const ph = new Float64Array(PTS);
    for (let i = 0; i < PTS; i++) {
      const { mag, phase } = responseAt(c.b, c.a, (2 * Math.PI * f[i]) / FS);
      db[i] = 20 * Math.log10(Math.max(mag, 1e-9));
      // 相位展开：atan2 的输出在 ±π 处会「跳一圈」，
      // 差分画出来是一条竖线，看起来像滤波器出了故障。
      let p = (phase * 180) / Math.PI;
      if (i > 0) {
        while (p - ph[i - 1] > 180) p -= 360;
        while (p - ph[i - 1] < -180) p += 360;
      }
      ph[i] = p;
    }
    return { c, f, db, ph };
  });

  /** 峰值增益：Q 很高时曲线会冲上去，纵轴要跟着长高 */
  const dbTop = $derived.by(() => {
    let m = 6;
    for (let i = 0; i < curve.db.length; i++) if (curve.db[i] > m) m = curve.db[i];
    return Math.min(40, Math.ceil((m + 3) / 6) * 6);
  });

  /** 相位纵轴：按实际范围取整到 45° 的倍数，保证零线一定在视野里 */
  const phaseRange = $derived.by(() => {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < curve.ph.length; i++) {
      if (curve.ph[i] < lo) lo = curve.ph[i];
      if (curve.ph[i] > hi) hi = curve.ph[i];
    }
    const step = 90;
    return {
      lo: Math.floor(lo / step) * step,
      hi: Math.ceil(hi / step) * step
    };
  });

  const lx0 = Math.log10(F_LO);
  const lx1 = Math.log10(F_HI);
  const xOf = (hz: number, cssW: number): number =>
    PAD_L + ((Math.log10(hz) - lx0) / (lx1 - lx0)) * (cssW - PAD_L - PAD_R);

  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.min(width, VIEW_W));
    if (
      canvas.width !== Math.round(cssW * dpr) ||
      canvas.height !== Math.round(H * dpr)
    ) {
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

    const innerW = cssW - PAD_L - PAD_R;

    // ── 上图：增益 dB ────────────────────────────────
    const dbLo = -60;
    const dbHi = dbTop;
    const yOfDb = (db: number): number =>
      TOP_Y + TOP_H - ((db - dbLo) / (dbHi - dbLo)) * TOP_H;

    // 竖网格：只画整十倍的频率，剩下的靠刻度文字
    ctx.lineWidth = 1;
    ctx.strokeStyle = cLine;
    ctx.globalAlpha = 0.55;
    for (const hz of [100, 1000, 10000]) {
      const px = xOf(hz, cssW);
      ctx.beginPath();
      ctx.moveTo(px, TOP_Y);
      ctx.lineTo(px, TOP_Y + TOP_H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, BOT_Y);
      ctx.lineTo(px, BOT_Y + BOT_H);
      ctx.stroke();
    }

    // 横网格：0 dB 与几个整十 dB
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let db = 0; db >= dbLo; db -= 20) {
      const py = yOfDb(db);
      ctx.globalAlpha = db === 0 ? 0.5 : 0.28;
      ctx.beginPath();
      ctx.moveTo(PAD_L, py);
      ctx.lineTo(cssW - PAD_R, py);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = db === 0 ? cDim : cMute;
      ctx.fillText(`${db}`, PAD_L - 8, py);
    }

    // 0 dB 参考线（增益 1）单独强调一次：这条线以上是放大，以下是衰减
    ctx.globalAlpha = 1;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = cDim;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.moveTo(PAD_L, yOfDb(0));
    ctx.lineTo(cssW - PAD_R, yOfDb(0));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 曲线本体：辉光 + 实线（沿用全站的视觉规则）
    const drawCurve = (yOf: (v: number) => number, vals: Float64Array, color: string) => {
      const path = new Path2D();
      for (let i = 0; i < vals.length; i++) {
        const px = xOf(curve.f[i], cssW);
        const py = yOf(vals[i]);
        if (i === 0) path.moveTo(px, py);
        else path.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 4.7;
      ctx.shadowBlur = 0;
      ctx.stroke(path);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.1;
      ctx.stroke(path);
    };

    drawCurve(yOfDb, curve.db, cA1);

    // ── 下图：相位 ───────────────────────────────────
    const phLo = phaseRange.lo;
    const phHi = phaseRange.hi;
    const yOfPh = (deg: number): number =>
      BOT_Y + BOT_H - ((deg - phLo) / Math.max(1, phHi - phLo)) * BOT_H;

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let deg = phLo; deg <= phHi; deg += 90) {
      const py = yOfPh(deg);
      ctx.globalAlpha = deg === 0 ? 0.5 : 0.26;
      ctx.strokeStyle = cLine;
      ctx.beginPath();
      ctx.moveTo(PAD_L, py);
      ctx.lineTo(cssW - PAD_R, py);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = cMute;
      ctx.fillText(`${deg}°`, PAD_L - 8, py);
    }

    drawCurve(yOfPh, curve.ph, cA2);

    // ── 标记：截止频率的竖线（两张图共用）────────────
    const fx = xOf(f0, cssW);
    ctx.strokeStyle = cA3;
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fx, TOP_Y);
    ctx.lineTo(fx, TOP_Y + TOP_H);
    ctx.moveTo(fx, BOT_Y);
    ctx.lineTo(fx, BOT_Y + BOT_H);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // 在图顶写频率标签，靠左还是靠右取决于它离哪边更近
    const nearRight = fx > PAD_L + innerW * 0.72;
    ctx.fillStyle = cA3;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = nearRight ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${fmtHz(f0)}`, fx + (nearRight ? -7 : 7), TOP_Y + 2);

    // ── 横轴刻度 ─────────────────────────────────────
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = cMute;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    for (const hz of [20, 100, 1000, 10000, 20000]) {
      const px = xOf(hz, cssW);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(px, BOT_Y + BOT_H);
      ctx.lineTo(px, BOT_Y + BOT_H + 4);
      ctx.strokeStyle = cLine;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const align = hz === 20 ? 'left' : hz === 20000 ? 'right' : 'center';
      ctx.textAlign = align;
      ctx.fillText(fmtHz(hz), px + (hz === 20 ? -2 : hz === 20000 ? 2 : 0), BOT_Y + BOT_H + 7);
    }

    // 横轴标题与两图的小标题
    ctx.textAlign = 'center';
    ctx.fillStyle = cMute;
    ctx.fillText('频率（Hz，对数刻度）', PAD_L + innerW / 2, BOT_Y + BOT_H + 22);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = cA1;
    ctx.font = '13px "Cascadia Mono", Consolas, monospace';
    ctx.globalAlpha = 0.85;
    ctx.fillText('增益 |H|（dB）', PAD_L + 2, TOP_Y - 14);
    ctx.fillStyle = cA2;
    ctx.fillText('相位 ∠H', PAD_L + 2, BOT_Y - 14);
    ctx.globalAlpha = 1;
  };

  const fmtHz = (hz: number): string => {
    if (hz >= 1000) {
      const k = hz / 1000;
      return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
    }
    return `${Math.round(hz)}`;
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
    void kind;
    void f0;
    void qVal;
    void width;
    schedule();
  });

  // ── 听：同一段测试音，过不过滤波器 ────────────────────
  // 三个间隔很大的纯音叠在一起，低通一开，高的两截直接消失；
  // 这比看 dB 曲线直观——曲线上的 −40dB，耳朵里就是「没了」。
  const TONES = [220, 880, 3520];

  const makeTest = (): Float64Array => {
    const n = Math.round(0.8 * FS);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (const t of TONES) v += Math.sin((2 * Math.PI * t * i) / FS);
      x[i] = (v / TONES.length) * 0.85;
    }
    const fade = Math.round(0.02 * FS);
    for (let i = 0; i < fade; i++) {
      const g = i / fade;
      x[i] *= g;
      x[n - 1 - i] *= g;
    }
    return x;
  };

  const listen = async (filtered: boolean) => {
    if (playing) {
      stopAllSamples();
      playing = false;
      return;
    }
    const raw = makeTest();
    const sig = filtered ? applyFilter(raw, biquad(kind, FS, f0, qVal)) : raw;
    playing = true;
    try {
      await playSamples({ samples: sig, samplesPerSecond: FS, gain: 0.55 });
    } finally {
      playing = false;
    }
  };

  const setKind = (k: BiquadKind) => {
    if (playing) {
      stopAllSamples();
      playing = false;
    }
    kind = k;
  };

  const dbAtF0 = $derived.by(() => {
    const { mag } = responseAt(curve.c.b, curve.c.a, (2 * Math.PI * f0) / FS);
    return 20 * Math.log10(Math.max(mag, 1e-9));
  });
</script>

<div class="root" bind:this={host}>
  <div class="chips">
    {#each KINDS as k (k.id)}
      <button
        type="button"
        class="chip"
        class:on={kind === k.id}
        onclick={() => setKind(k.id)}>{k.label}</button>
    {/each}
  </div>

  <canvas bind:this={canvas}></canvas>

  <div class="knobs">
    <Slider
      label="截止 / 中心频率"
      bind:value={f0}
      min={20}
      max={20000}
      step={10}
      format={(v) => `${fmtHz(v)} Hz`} />
    <Slider
      label="Q（峰有多尖）"
      bind:value={qVal}
      min={0.5}
      max={12}
      step={0.01}
      format={(v) => v.toFixed(2)} />
  </div>

  <div class="readout">
    <div class="cell">
      <span class="k">在 {fmtHz(f0)} Hz 处</span>
      <span class="v">{dbAtF0 >= 0 ? '+' : ''}{dbAtF0.toFixed(1)} dB</span>
    </div>
    <div class="cell">
      <span class="k">Q = 0.707 时这里是</span>
      <span class="v dim">−3 dB（一半功率）</span>
    </div>
  </div>

  <div class="listen">
    <button type="button" class="btn" onclick={() => listen(false)}>
      {playing ? '■ 停' : '▶ 听原声（220 + 880 + 3520 Hz）'}
    </button>
    <button type="button" class="btn primary" onclick={() => listen(true)}>
      {playing ? '■ 停' : '▶ 听滤过之后'}
    </button>
  </div>
  <p class="hint">
    先在左边这种「低通」下点一下两个按钮——高音那两截会直接不见。这是曲线在耳朵里的样子。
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
    max-width: 700px;
    display: block;
    margin: 0 auto;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-width: 700px;
    margin: 0 auto;
    width: 100%;
  }
  .chip {
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--fg-dim);
    font: inherit;
    font-size: 14.5px;
    padding: 6px 14px;
    border-radius: 999px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .chip:hover {
    border-color: var(--a1);
    color: var(--fg);
  }
  .chip.on {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }
  .knobs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    max-width: 700px;
    margin: 0 auto;
    width: 100%;
  }
  .readout {
    display: flex;
    flex-wrap: wrap;
    gap: 22px;
    max-width: 700px;
    margin: 0 auto;
    width: 100%;
  }
  .cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .k {
    font-size: 13px;
    color: var(--fg-mute);
  }
  .v {
    font-family: var(--font-mono);
    font-size: 16px;
    color: var(--a1);
  }
  .v.dim {
    color: var(--fg-dim);
    font-size: 14.5px;
  }
  .listen {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 700px;
    margin: 0 auto;
    width: 100%;
  }
  .btn {
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--fg-dim);
    font: inherit;
    font-size: 14.5px;
    padding: 8px 14px;
    border-radius: 9px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .btn:hover {
    border-color: var(--a1);
    color: var(--fg);
  }
  .btn.primary {
    border-color: var(--a1);
    color: var(--a1);
    background: var(--a1-08);
  }
  .hint {
    max-width: 700px;
    margin: 0 auto;
    width: 100%;
    font-size: 14px;
    line-height: 1.7;
    color: var(--fg-mute);
  }
  @media (max-width: 560px) {
    .knobs {
      grid-template-columns: 1fr;
    }
  }
</style>
