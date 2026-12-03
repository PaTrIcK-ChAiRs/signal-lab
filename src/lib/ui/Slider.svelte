<script lang="ts">
  /**
   * Slider —— 带数值回显的滑块。
   *
   * 设计约束（来自蓝图第 7 章）：一个 widget 最多两个主旋钮。
   * 所以这里的视觉分量要轻：细轨、小圆点、数值用等宽字体对齐。
   */
  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
    /** 数值显示格式化，默认取整数或一位小数 */
    format?: (v: number) => string;
    /** 刻度提示，如 [{ v: 0, label: '直流' }] */
    ticks?: { v: number; label: string }[];
    oninput?: (v: number) => void;
  }

  let {
    label,
    value = $bindable(0),
    min,
    max,
    step = 1,
    unit = '',
    format,
    ticks = [],
    oninput,
  }: Props = $props();

  const display = (v: number) => {
    if (format) return format(v);
    const s = step >= 1 ? String(Math.round(v)) : v.toFixed(2);
    return s;
  };

  // 滑块进度用于给轨道上色
  const progress = $derived(
    max === min ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)))
  );

  const handle = (e: Event) => {
    const v = Number((e.currentTarget as HTMLInputElement).value);
    value = v;
    oninput?.(v);
  };
</script>

<div class="slider">
  <div class="row">
    <span class="label">{label}</span>
    <span class="value mono">{display(value)}<span class="unit">{unit}</span></span>
  </div>

  <div class="track-wrap" style:--p={`${progress * 100}%`}>
    <input
      type="range"
      {min}
      {max}
      {step}
      {value}
      oninput={handle}
      aria-label={label}
    />
  </div>

  {#if ticks.length > 0}
    <div class="ticks">
      {#each ticks as t (t.v)}
        <button
          type="button"
          class="tick"
          class:active={Math.abs(value - t.v) < (step || 1) / 2}
          onclick={() => {
            value = t.v;
            oninput?.(t.v);
          }}
        >
          {t.label}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .slider {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .label {
    font-size: 15px;
    color: var(--fg-dim);
    letter-spacing: 0.01em;
  }

  .value {
    font-size: 16px;
    color: var(--a1);
    font-variant-numeric: tabular-nums;
  }

  .unit {
    font-size: 13px;
    color: var(--fg-mute);
    margin-left: 3px;
  }

  .track-wrap {
    position: relative;
    height: 18px;
    display: flex;
    align-items: center;
  }

  /* 自绘轨道：默认的 range 样式在各浏览器里差异太大 */
  .track-wrap::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    border-radius: 2px;
    background: var(--line);
  }

  .track-wrap::after {
    content: '';
    position: absolute;
    left: 0;
    width: var(--p);
    height: 3px;
    border-radius: 2px;
    background: var(--a1);
    opacity: 0.75;
    pointer-events: none;
  }

  input[type='range'] {
    position: relative;
    z-index: 1;
    width: 100%;
    margin: 0;
    background: transparent;
    -webkit-appearance: none;
    appearance: none;
    height: 18px;
    cursor: pointer;
  }

  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: var(--a1);
    border: 2px solid var(--bg);
    box-shadow: 0 0 8px color-mix(in srgb, var(--a1) 55%, transparent);
    cursor: grab;
  }

  input[type='range']:active::-webkit-slider-thumb {
    cursor: grabbing;
    transform: scale(1.12);
  }

  input[type='range']::-moz-range-thumb {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: var(--a1);
    border: 2px solid var(--bg);
    box-shadow: 0 0 8px color-mix(in srgb, var(--a1) 55%, transparent);
    cursor: grab;
  }

  input[type='range']::-moz-range-track {
    background: transparent;
  }

  .ticks {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .tick {
    font-size: 13px;
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-mute);
    transition: all 0.14s ease;
  }

  .tick:hover {
    border-color: var(--a1-24);
    color: var(--fg-dim);
  }

  .tick.active {
    border-color: var(--a1-24);
    background: var(--a1-08);
    color: var(--a1);
  }
</style>
