<script lang="ts">
  /**
   * 术语表：8 课里出现过的名词，按课号排。
   * 每一条都带课号，读到不懂的词能直接跳回那一课。
   */
  import { GLOSSARY } from '$lesson/glossary.ts';
  import { LESSONS } from '$lesson/index.ts';
  import { toLessonHash, toHomeHash } from '$lib/router.ts';

  const byIndex = new Map(LESSONS.map((l) => [Number(l.index), l] as const));

  let q = $state('');

  const groups = $derived(
    GLOSSARY.map((g) => ({
      ...g,
      entries: q.trim()
        ? g.entries.filter((e) =>
            [e.term, e.sym, e.en, e.def, e.also].filter(Boolean).join(' ').includes(q.trim()),
          )
        : g.entries,
    })).filter((g) => g.entries.length > 0),
  );
</script>

<svelte:head>
  <title>术语表 · Signal Lab</title>
</svelte:head>

<div class="wrap">
  <header>
    <p class="eyebrow"><a href={toHomeHash()}>← 回到课程地图</a></p>
    <h1>术语表</h1>
    <p class="lede">
      同一个东西常有三个名字：一个中文译名、一个符号、一个和它只差一次翻转的兄弟。
      这张表按课号排，读完一课可以回来对一次——对不上的地方，就是还没真正读明白的地方。
    </p>
    <input class="search" bind:value={q} placeholder="搜词：群延迟、Q、补零、收敛域…" aria-label="搜索术语" />
  </header>

  {#each groups as g (g.lesson)}
    <section>
      <h2>
        <span class="num mono">{g.lesson}</span>
        <a href={toLessonHash(byIndex.get(g.lesson)?.id ?? 'lesson01')}>{byIndex.get(g.lesson)?.title ?? g.title}</a>
      </h2>
      <dl>
        {#each g.entries as e (e.term)}
          <div class="row">
            <dt>
              {e.term}
              {#if e.sym}<span class="sym mono">{e.sym}</span>{/if}
              {#if e.en}<span class="en">{e.en}</span>{/if}
            </dt>
            <dd>
              {e.def}
              {#if e.also}<span class="also">也叫：{e.also}</span>{/if}
            </dd>
          </div>
        {/each}
      </dl>
    </section>
  {/each}

  {#if groups.length === 0}
    <p class="empty">没有匹配的词。换个说法试试，或者回课程里翻一翻。</p>
  {/if}
</div>

<style>
  .wrap {
    max-width: var(--maxw);
    margin: 0 auto;
    padding: 64px var(--pad) 96px;
  }

  .eyebrow {
    font-size: 14px;
    letter-spacing: 0.06em;
    margin-bottom: 18px;
  }

  .eyebrow a {
    color: var(--a1);
    text-decoration: none;
  }

  h1 {
    font-size: clamp(28px, 3.4vw, 40px);
    letter-spacing: -0.02em;
    margin-bottom: 16px;
  }

  .lede {
    font-size: 17px;
    line-height: 1.85;
    max-width: 66ch;
    color: var(--fg-dim);
    margin-bottom: 24px;
  }

  .search {
    width: 100%;
    max-width: 460px;
    padding: 10px 14px;
    font: inherit;
    font-size: 15px;
    color: var(--fg);
    background: var(--bg-soft, rgba(255, 255, 255, 0.04));
    border: 1px solid var(--line, rgba(255, 255, 255, 0.14));
    border-radius: 8px;
  }

  section {
    margin-top: 44px;
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 18px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line, rgba(255, 255, 255, 0.12));
    margin-bottom: 6px;
  }

  h2 a {
    color: inherit;
    text-decoration: none;
  }

  h2 a:hover {
    color: var(--a1);
  }

  .num {
    font-size: 13px;
    color: var(--a1);
  }

  dl {
    margin: 0;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(140px, 220px) 1fr;
    gap: 6px 24px;
    padding: 12px 0;
    border-bottom: 1px dashed var(--line, rgba(255, 255, 255, 0.08));
  }

  dt {
    font-weight: 600;
    line-height: 1.7;
  }

  dd {
    margin: 0;
    line-height: 1.8;
    color: var(--fg-dim);
  }

  .sym {
    display: inline-block;
    margin-left: 8px;
    font-weight: 400;
    font-size: 14px;
    color: var(--a2, #8ab);
  }

  .en {
    display: block;
    font-weight: 400;
    font-size: 12.5px;
    color: var(--fg-dim);
    opacity: 0.75;
  }

  .also {
    display: block;
    margin-top: 4px;
    font-size: 13px;
    opacity: 0.75;
  }

  .empty {
    margin-top: 40px;
    color: var(--fg-dim);
  }

  @media (max-width: 640px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
