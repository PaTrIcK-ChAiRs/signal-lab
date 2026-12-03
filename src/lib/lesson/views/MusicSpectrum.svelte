<script lang="ts">
  /**
   * 音乐频谱视图 —— 第 2 课第 3 屏（日常比喻）。
   *
   * 教学目标只有一个：一个音不等于一根柱子，而是「一根柱子 + 一串越来越矮的柱子」。
   * 所以有三档预设（纯音 / 单簧管 / 小提琴）让学生自己听出差别，
   * 再对照同屏的频谱图——听到的和看到的必须是同一件事。
   */
  import Plot from '$ui/Plot.svelte';
  import { startVoice, playBlip, type Voice } from '$core/audio.ts';

  /** 三档预设：都是「同一个音高 A，不同音色」。
   *  这直接对应本课的主题——基频相同，谐波比例不同，得到不同的波形。
   */
  type Preset = {
    id: string;
    name: string;
    hint: string;
    /** 各次谐波相对幅度，下标 0 = 基频 */
    amps: number[];
  };

  const PRESETS: Preset[] = [
    {
      id: 'pure',
      name: '纯音',
      hint: '只有一根柱子：正弦波，任何乐器都发不出来',
      amps: [1, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      id: 'clarinet',
      name: '单簧管',
      hint: '只有奇次谐波——每半个周期翻个面，偶次谐波被这一翻抵消',
      amps: [1, 0, 0.42, 0, 0.2, 0, 0.1, 0],
    },
    {
      id: 'violin',
      name: '小提琴',
      hint: '谐波齐全且衰减慢，听起来亮——亮的本质是高频多',
      amps: [1, 0.62, 0.44, 0.32, 0.22, 0.16, 0.11, 0.08],
    },
  ];

  const BASE_FREQ = 220; // A3
  let active = $state('violin');
  let playing = $state(false);
  let voice: Voice | null = null;

  const preset = $derived(PRESETS.find((p) => p.id === active) ?? PRESETS[2]);
  const barX = $derived(Array.from({ length: preset.amps.length }, (_, i) => i + 1));

  /**
   * 把这组谐波真的加起来，画出波形。
   *
   * 为什么这一屏必须有它：柱状图只说明了「配方」，而学生听到的音色
   * 来自「配方做出来的形状」。只看柱子，音色仍然是个抽象词；
   * 三档一换、形状一变，图和耳朵才对得上。
   * 顺带还能看见一件关键的事：形状差别这么大，周期却一样长
   * ——这就是「同音高、不同音色」。
   */
  const CYCLES = 2; // 只画两个周期：再密就看不出形状了
  const WAVE_N = 600;

  const waveX = $derived.by(() => {
    const a = new Float64Array(WAVE_N);
    for (let i = 0; i < WAVE_N; i++) a[i] = (CYCLES * i) / (WAVE_N - 1);
    return a;
  });

  const wave = $derived.by(() => {
    const a = new Float64Array(WAVE_N);
    for (let i = 0; i < WAVE_N; i++) {
      const t = waveX[i];
      let v = 0;
      for (let k = 0; k < preset.amps.length; k++) {
        const amp = preset.amps[k];
        if (!amp) continue;
        v += amp * Math.sin(2 * Math.PI * (k + 1) * t);
      }
      a[i] = v;
    }
    // 归一化到 ±1，三档之间才能直接比形状（否则「响」会被误看成「形状更怪」）
    let peak = 1e-9;
    for (let i = 0; i < WAVE_N; i++) if (Math.abs(a[i]) > peak) peak = Math.abs(a[i]);
    for (let i = 0; i < WAVE_N; i++) a[i] /= peak;
    return a;
  });

  const toggle = async () => {
    if (playing) {
      voice?.stop();
      voice = null;
      playing = false;
      return;
    }
    voice = await startVoice({ freq: BASE_FREQ, amplitudes: preset.amps });
    playing = true;
  };

  const pick = async (id: string) => {
    active = id;
    const p = PRESETS.find((x) => x.id === id);
    if (p && voice) voice.setAmplitudes(p.amps);
    if (!voice) await playBlip({ freq: BASE_FREQ, amplitudes: p?.amps ?? [], duration: 0.7 });
  };
</script>

<div class="music-view">
  <div class="row">
    {#each PRESETS as p (p.id)}
      <button
        type="button"
        class="chip"
        class:on={active === p.id}
        onclick={() => pick(p.id)}
      >
        {p.name}
      </button>
    {/each}

    <button type="button" class="play" class:on={playing} onclick={toggle}>
      {playing ? '■ 停' : '▶ 听'}
    </button>
  </div>

  <div class="pair">
    <div class="half">
      <span class="cap">这根波形长什么样</span>
      <Plot
        height={130}
        yMin={-1.12}
        yMax={1.12}
        yTicks={2}
        xTicks={0}
        formatY={(v) => v.toFixed(0)}
        series={[{ data: wave, x: waveX, color: '#4dd2ff', width: 2 }]}
      />
    </div>
    <div class="half">
      <span class="cap">它由哪些柱子组成</span>
      <Plot
        height={130}
        yMin={0}
        yMax={1.05}
        yTicks={2}
        xTicks={0}
        formatY={(v) => v.toFixed(1)}
        series={[{ data: preset.amps, x: barX, kind: 'bars', color: '#4dd2ff' }]}
      />
    </div>
  </div>

  <p class="hint">{preset.hint}</p>

  <p class="foot">
    横轴是「第几次谐波」——220Hz、440Hz、660Hz… 同一个音高的乐器和人声，
    差别几乎全在这排柱子的高低比例里。注意上面两张图的周期始终一样长（都是 220 Hz），
    变的只是形状——这就是「同音高，不同音色」。
  </p>
</div>

<style>
  .music-view {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .chip {
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-mute);
    font-size: 14px;
    transition: all 0.16s ease;
  }

  .chip:hover {
    border-color: var(--a1-24);
    color: var(--fg-dim);
  }

  .chip.on {
    border-color: var(--a1);
    background: var(--a1-12);
    color: var(--a1);
  }

  .play {
    margin-left: auto;
    padding: 6px 16px;
    border-radius: 999px;
    border: 1px solid var(--ok);
    background: transparent;
    color: var(--ok);
    font-size: 14px;
    transition: all 0.16s ease;
  }

  .play.on {
    background: color-mix(in srgb, var(--ok) 16%, transparent);
  }

  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }

  .half {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .cap {
    font-size: 13px;
    color: var(--fg-mute);
    padding-left: 2px;
  }

  @media (max-width: 720px) {
    .pair {
      grid-template-columns: 1fr;
    }
  }

  .hint {
    margin: 0;
    font-size: 14px;
    line-height: 1.7;
    color: var(--fg-dim);
    padding-left: 10px;
    border-left: 2px solid var(--a1-24);
  }

  .foot {
    margin: 0;
    font-size: 13px;
    line-height: 1.7;
    color: var(--fg-mute);
  }
</style>
