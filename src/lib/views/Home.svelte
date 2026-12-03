<script lang="ts">
  /**
   * 首页：只有站名和 8 课的入口。
   *
   * 成段的说明文字不放这里——作者自己的话走右上角「作者的话」弹窗，
   * 首页只负责两件事：报出名字，给出进课的路。
   */
  import { LESSONS } from '$lesson/index.ts';
  import { loadProgress } from '$lesson/progress.ts';
  import { toLessonHash } from '$lib/router.ts';

  const progress = loadProgress();

  const STAGE_LABEL: Record<string, string> = {
    time: '时域',
    freq: '频域',
    hybrid: '时频之间',
  };
</script>

<svelte:head>
  <title>Signal Lab · 让信号动起来</title>
</svelte:head>

<div class="home">
  <header class="hero">
    <p class="brand mono">Signal Lab</p>
    <h1>让信号动起来</h1>
  </header>

  <section class="map" aria-label="课程地图">
    {#each LESSONS as lesson, i (lesson.id)}
      {@const p = progress[lesson.id]}
      <a
        class="lesson-card"
        class:ready={lesson.ready}
        class:done={p?.completed}
        href={lesson.ready ? toLessonHash(lesson.id) : undefined}
        aria-disabled={!lesson.ready}
      >
        <div class="top">
          <span class="num mono">{lesson.index}</span>
          <span class="stage">{STAGE_LABEL[lesson.stage]}</span>
          {#if p?.completed}
            <span class="badge done-badge">已完成</span>
          {:else if !lesson.ready}
            <span class="badge">施工中</span>
          {/if}
        </div>
        <h3>{lesson.title}</h3>
      </a>
      {#if i < LESSONS.length - 1}
        <div class="link" aria-hidden="true"></div>
      {/if}
    {/each}
  </section>
</div>

<style>
  .home {
    max-width: 720px;
    margin: 0 auto;
    padding: 96px var(--pad) 96px;
  }

  .hero {
    margin-bottom: 52px;
  }

  .brand {
    font-size: 15px;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--a1);
    margin-bottom: 14px;
  }

  h1 {
    font-size: clamp(34px, 5vw, 52px);
    line-height: 1.18;
    letter-spacing: -0.02em;
  }

  /* 地图：用竖线串起来，表达"链"而不是"列表" */
  .map {
    display: flex;
    flex-direction: column;
  }

  .lesson-card {
    display: block;
    padding: 16px 22px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: linear-gradient(180deg, rgba(19, 28, 49, 0.5), rgba(15, 23, 42, 0.35));
    text-decoration: none;
    color: inherit;
    transition:
      border-color 0.18s ease,
      transform 0.18s ease;
  }

  .lesson-card.ready:hover {
    border-color: var(--a1-24);
    transform: translateX(3px);
    text-decoration: none;
  }

  .lesson-card[aria-disabled='true'] {
    opacity: 0.55;
    cursor: default;
  }

  .lesson-card.done {
    border-left: 2px solid var(--ok);
  }

  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }

  .num {
    font-size: 13px;
    color: var(--a1);
    letter-spacing: 0.06em;
  }

  .stage {
    font-size: 12.5px;
    color: var(--fg-mute);
  }

  .badge {
    font-size: 12px;
    padding: 1px 7px;
    border-radius: 999px;
    border: 1px solid var(--line);
    color: var(--fg-mute);
    margin-left: auto;
  }

  .done-badge {
    border-color: color-mix(in srgb, var(--ok) 40%, transparent);
    color: var(--ok);
  }

  .lesson-card h3 {
    font-size: 19px;
  }

  /* 卡片之间的连接线：细、短、不抢注意力 */
  .link {
    width: 1px;
    height: 14px;
    background: var(--line);
    margin-left: 32px;
  }

  @media (max-width: 640px) {
    .home {
      padding-top: 76px;
    }
  }
</style>
