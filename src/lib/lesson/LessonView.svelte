<script lang="ts">
  /**
   * 课程播放器：一屏一屏往前走。
   *
   * 为什么是"步骤"而不是长页面：每一屏只讲清一件事，
   * 并且只在需要交互的那一屏才出现可视化——如果全程都在，
   * 学生会在第一屏就开始乱拖，然后什么也没读到。
   */
  import { getLesson, getNextLesson, getPrevLesson } from './index.ts';
  import { markStep } from './progress.ts';
  import { toLessonHash, toHomeHash } from '$lib/router.ts';
  import Formula from '$ui/Formula.svelte';

  interface Props {
    lessonId: string;
    stepIndex: number;
    progress: Record<string, { lastStep: number; completed: boolean }>;
  }

  let { lessonId, stepIndex, progress }: Props = $props();

  const lesson = $derived(getLesson(lessonId));
  const total = $derived(lesson?.steps.length ?? 0);
  const idx = $derived(Math.max(0, Math.min(stepIndex, Math.max(0, total - 1))));
  const step = $derived(lesson?.steps[idx]);
  const View = $derived(step?.view);
  /**
   * 这一步里有没有「夹在段落之间」的图。
   * 有的话正文要放开 68ch 限制，否则图只能挤在文字栏里，
   * 而插图的意义就是「比文字宽，可以先看一眼再读」。
   */
  const hasInlineView = $derived(step?.body.some((b) => b.kind === 'view') ?? false);

  /**
   * 极简行内标记：只认 **加粗**、上下标、和行内代码（反引号）。
   *
   * 为什么不引 markdown 库：教案正文是我们自己写的 TS 字符串，
   * 需要表达的样式只有这几种，引一个 parser 进来反而要处理它带来的
   * 各种边界（代码块、链接、HTML 注入）。这里先把 HTML 转义再替换，
   * 宁可少支持，也不留注入口子。
   *
   * 为什么要管上下标：正文里写频率响应的时候难免要写 e^{jωt}。
   * 不处理的话它原样显示成「e^{jωt}」——花括号和脱字符直接印在
   * 正文里，读起来像没渲染完的公式。这里把它变成真正的上标，
   * 只认 `^{…}` / `_{…}` 这一种最朴素的写法，嵌套不做。
   *
   * 为什么要管反引号：写教案时很自然会把符号包成 `e^{st}`、`H(s)`，
   * 那是 markdown 的肌肉记忆。不认它的话反引号会原样印在正文里，
   * 而反引号在中文段落里格外扎眼——读者会以为是排版事故。
   * 放在最后一步替换，于是反引号里写的上标也能一起渲染。
   */
  const emphasize = (s: string): string =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      // 先转义，所以下面这几个 pattern 匹配到的都是「作者写的东西」，
      // 不可能匹配到我们自己刚插进去的标签（< 已经被换成 &lt; 了）。
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
      .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  const prev = $derived(getPrevLesson(lessonId));
  const next = $derived(getNextLesson(lessonId));

  // 每次换步都记进度：用户不需要点"保存"
  $effect(() => {
    if (lesson && total > 0) markStep(lesson.id, idx, total);
  });

  const go = (i: number) => {
    if (!lesson) return;
    const clamped = Math.max(0, Math.min(i, total - 1));
    location.hash = toLessonHash(lesson.id, clamped);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(idx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(idx - 1);
    }
  };
</script>

<svelte:window onkeydown={onKey} />

<svelte:head>
  <title>{lesson ? `${lesson.index} ${lesson.title} · Signal Lab` : '信号实验室'}</title>
</svelte:head>

{#if !lesson}
  <div class="missing">
    <h2>这一课还没开工</h2>
    <p class="dim">课程框架已经就位，内容正在逐步补齐。目前可以先去上第 2 课。</p>
    <a class="back" href={toHomeHash()}>← 回到课程地图</a>
  </div>
{:else}
  <div class="player">
    <nav class="crumbs">
      <a href={toHomeHash()}>课程地图</a>
      <span class="sep">/</span>
      <span class="cur">{lesson.index} {lesson.title}</span>
    </nav>

    <header class="head">
      <div class="title-row">
        <span class="num mono">{lesson.index}</span>
        <h1>{lesson.title}</h1>
      </div>
      <p class="q">{lesson.question}</p>
    </header>

    <div class="steps" role="tablist" aria-label="课程步骤">
      {#each lesson.steps as s, i (s.id)}
        <button
          type="button"
          class="pill"
          class:active={i === idx}
          class:visited={i < idx}
          role="tab"
          aria-selected={i === idx}
          onclick={() => go(i)}
          title={s.title}
        >
          {i + 1}
        </button>
      {/each}
    </div>

    <div class="split" class:with-view={!!View}>
      <article class="body" class:wide-body={hasInlineView}>
        <h2>{step?.title}</h2>
        {#each step?.body ?? [] as block, bi (bi)}
          {#if block.kind === 'p'}
            <p>{@html emphasize(block.text)}</p>
          {:else if block.kind === 'formula'}
            <Formula tex={block.tex} source={block.source ?? ''} />
          {:else if block.kind === 'note'}
            <div class="note">{@html emphasize(block.text)}</div>
          {:else if block.kind === 'h'}
            <h3 class="subsection">{block.text}</h3>
          {:else if block.kind === 'quote'}
            <blockquote class="quote">
              <p>{@html emphasize(block.text)}</p>
              {#if block.cite}<cite>— {block.cite}</cite>{/if}
            </blockquote>
          {:else if block.kind === 'view'}
            {@const Inline = block.component}
            <figure class="inline-view">
              <Inline />
              {#if block.caption}<figcaption>{block.caption}</figcaption>{/if}
            </figure>
          {/if}
        {/each}

        {#if step?.task}
          <div class="task">
            <span class="task-label">你来试试</span>
            <p>{@html emphasize(step.task)}</p>
          </div>
        {/if}
      </article>

      {#if View}
        <aside class="view">
          <View />
        </aside>
      {/if}
    </div>

    <footer class="nav">
      <button type="button" class="navbtn" onclick={() => go(idx - 1)} disabled={idx === 0}>
        ← 上一步
      </button>

      <span class="counter mono">{idx + 1} / {total}</span>

      {#if idx < total - 1}
        <button type="button" class="navbtn primary" onclick={() => go(idx + 1)}>
          下一步 →
        </button>
      {:else if next}
        <a class="navbtn primary" href={toLessonHash(next.id)}>
          下一课：{next.title} →
        </a>
      {:else}
        <a class="navbtn primary" href={toHomeHash()}>回到地图</a>
      {/if}
    </footer>

    {#if idx === total - 1}
      <section class="takeaways">
        <h3>离开这一课前，你应该能回答</h3>
        <ol>
          {#each lesson.takeaways as t (t)}
            <!-- 走 emphasize()：takeaways 里常写 e^{st} 这种上下标，
                 不渲染的话花括号会原样印在总结卡上。 -->
            <li>{@html emphasize(t)}</li>
          {/each}
        </ol>
        {#if prev}
          <p class="dim small">上一课：{prev.index} {prev.title}</p>
        {/if}
      </section>
    {/if}
  </div>
{/if}

<style>
  .player {
    max-width: var(--maxw);
    margin: 0 auto;
    padding: 28px var(--pad) 80px;
  }

  .crumbs {
    font-size: 14px;
    color: var(--fg-mute);
    margin-bottom: 22px;
  }

  .crumbs a {
    color: var(--fg-mute);
  }

  .crumbs a:hover {
    color: var(--a1);
  }

  .sep {
    margin: 0 7px;
    opacity: 0.5;
  }

  .cur {
    color: var(--fg-dim);
  }

  .head {
    margin-bottom: 22px;
  }

  .title-row {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 8px;
  }

  .num {
    font-size: 15px;
    color: var(--a1);
    letter-spacing: 0.08em;
  }

  h1 {
    font-size: clamp(25px, 3vw, 33px);
    letter-spacing: -0.015em;
  }

  .q {
    font-size: 17px;
    color: var(--fg-dim);
    font-style: italic;
    margin: 0;
    max-width: 64ch;
  }

  /* 步骤指示：小圆点，不是进度条——不需要让人感觉在"完成任务" */
  .steps {
    display: flex;
    gap: 7px;
    margin-bottom: 26px;
    flex-wrap: wrap;
  }

  .pill {
    width: 27px;
    height: 27px;
    border-radius: 50%;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-mute);
    font-size: 13px;
    font-family: var(--font-mono);
    display: grid;
    place-items: center;
    transition: all 0.16s ease;
  }

  .pill:hover {
    border-color: var(--a1-24);
    color: var(--fg-dim);
  }

  .pill.visited {
    border-color: var(--a1-24);
    color: var(--fg-dim);
  }

  .pill.active {
    border-color: var(--a1);
    background: var(--a1-12);
    color: var(--a1);
  }

  /* 分屏 */
  .split {
    display: block;
  }

  .split.with-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    gap: 40px;
    align-items: start;
  }

  .body h2 {
    font-size: 20px;
    margin-bottom: 14px;
  }

  /* 没有可视化面板时，正文不能铺满整屏——一行超过 75 个字符就开始丢行 */
  .split:not(.with-view) .body {
    max-width: 68ch;
  }

  /*
   * 正文里夹了插图时，正文容器放开到整栏宽，但**文字**仍然收在 78ch：
   * 一行超过 78ch（这里约 40 个汉字）就开始丢行，读起来很累。
   * 而图可以铺满整栏——一张图比周围的文字宽，阅读时天然形成「这里换了口气」。
   *
   * 之前只写了 max-width: 78ch 而没做这条分层，结果插图被压在正文栏里，
   * 右边大半个屏幕空着，图和文字一样窄，插图的意义就没了。
   */
  .split:not(.with-view) .body.wide-body {
    max-width: 100%;
  }

  .split:not(.with-view) .body.wide-body > :not(.inline-view) {
    max-width: 78ch;
  }

  .inline-view {
    margin: 26px 0;
    padding: 16px 18px 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: linear-gradient(180deg, rgba(19, 28, 49, 0.62), rgba(15, 23, 42, 0.42));
  }

  .inline-view figcaption {
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--fg-mute);
    text-align: center;
  }

  /* 小节标题：长文里没有这些小标题会失去节奏 */
  .body :global(h3.subsection) {
    font-size: 17px;
    color: var(--a1);
    letter-spacing: 0.02em;
    margin: 34px 0 6px;
    padding-bottom: 7px;
    border-bottom: 1px solid var(--line-soft);
  }

  /* 引文：历史插叙用，小一号灰字，不抢正文 */
  .quote {
    margin: 20px 0;
    padding: 2px 0 2px 18px;
    border-left: 2px solid var(--line);
  }

  .quote p {
    font-size: 16px !important;
    color: var(--fg-mute) !important;
    font-style: italic;
    margin: 0 !important;
  }

  .quote cite {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    font-style: normal;
    color: var(--fg-mute);
    opacity: 0.75;
  }

  .body :global(p) {
    font-size: 17px;
    line-height: 1.92;
    margin: 0.85em 0;
  }

  /* 正文里的强调。
     早先给加粗加了主色底纹 + 内边距，单看一处很跳，但一段里出现两三次时
     就变成一排高低不齐的色块，读起来像排印事故。改成「字重 + 提亮 + 一道很淡的
     下划线」：不占额外的水平空间，也不会在段落里切出方块。 */
  .body :global(strong) {
    color: var(--fg);
    font-weight: 600;
    background: none;
    padding: 0;
    box-shadow: inset 0 -1px 0 0 rgba(77, 210, 255, 0.42);
  }

  /* 正文里的上标/下标（e^{jωt} 这类）。
     浏览器默认的 <sup> 会把行高顶开，一整段读起来像被撑松的弹簧，
     所以显式压小字号并固定行高，让它只抬一点点。 */
  .body :global(sup),
  .body :global(sub) {
    font-size: 0.72em;
    line-height: 0;
    position: relative;
  }
  .body :global(sup) {
    top: -0.42em;
  }
  .body :global(sub) {
    bottom: -0.22em;
  }

  /* 正文里的行内代码（反引号写出来的 `e^{st}`、`H(s)` 这类）。
     目的只是「标出这是一个符号」，不是「这里有一段程序」——
     所以底色比强烈的主色块淡得多，也不加边框，免得每个公式
     都变成一个按钮。用的是等宽字体的窄版，字号随正文。 */
  .body :global(code) {
    font-family: "Cascadia Mono", Consolas, monospace;
    font-size: 0.94em;
    color: var(--a1);
    background: rgba(77, 210, 255, 0.1);
    padding: 1px 4px;
    border-radius: 3px;
  }

  /* 提示块：左侧竖线 + 极淡底色，不是实心填充 */
  .note {
    font-size: 16px;
    line-height: 1.85;
    color: var(--fg-dim);
    padding: 11px 16px;
    margin: 18px 0;
    border-left: 2px solid var(--a3);
    background: var(--a3-10);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  /* 任务卡：和提示块区分开——这是要动手的 */
  .task {
    margin: 24px 0 0;
    padding: 14px 18px;
    border-left: 2px solid var(--a1);
    background: var(--a1-08);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .task-label {
    font-size: 13px;
    letter-spacing: 0.08em;
    color: var(--a1);
    display: block;
    margin-bottom: 6px;
  }

  .task p {
    margin: 0;
    font-size: 16px;
    line-height: 1.8;
    color: var(--fg-dim);
  }

  /* 可视化区：粘住视口，滚动正文时不离开 */
  .view {
    position: sticky;
    top: 24px;
    padding: 18px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: linear-gradient(180deg, rgba(19, 28, 49, 0.55), rgba(15, 23, 42, 0.4));
  }

  /* 底部导航 */
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-top: 40px;
    padding-top: 22px;
    border-top: 1px solid var(--line);
  }

  .navbtn {
    padding: 9px 18px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--fg-dim);
    font-size: 15px;
    text-decoration: none;
    transition: all 0.16s ease;
  }

  .navbtn:hover:not(:disabled) {
    border-color: var(--a1-24);
    color: var(--fg);
    text-decoration: none;
  }

  .navbtn:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .navbtn.primary {
    border-color: var(--a1-24);
    background: var(--a1-08);
    color: var(--a1);
  }

  .navbtn.primary:hover {
    background: var(--a1-12);
  }

  .counter {
    font-size: 14px;
    color: var(--fg-mute);
  }

  .takeaways {
    margin-top: 44px;
    padding: 22px 24px;
    max-width: 72ch;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: linear-gradient(180deg, rgba(19, 28, 49, 0.45), transparent);
  }

  .takeaways h3 {
    font-size: 16px;
    color: var(--ok);
    margin-bottom: 12px;
    letter-spacing: 0.01em;
  }

  .takeaways ol {
    margin: 0;
    padding-left: 20px;
    color: var(--fg-dim);
    font-size: 16px;
    line-height: 1.9;
  }

  .takeaways li {
    margin-bottom: 7px;
  }

  .small {
    font-size: 14px;
    margin-top: 14px;
    margin-bottom: 0;
  }

  .missing {
    max-width: 560px;
    margin: 120px auto;
    padding: 0 var(--pad);
    text-align: center;
  }

  .missing h2 {
    font-size: 22px;
    margin-bottom: 10px;
  }

  .back {
    display: inline-block;
    margin-top: 20px;
    font-size: 15px;
  }

  @media (max-width: 900px) {
    .split.with-view {
      grid-template-columns: 1fr;
      gap: 26px;
    }
    .view {
      position: static;
    }
  }

  /* 窄屏底部导航：按钮文字可能很长（「下一课：傅里叶：把波形拆成旋转」），
     横着排会把「上一步」挤成两行、计数被压成竖排。改成竖排 + 全宽按钮，
     显式给 order，别依赖 DOM 顺序和 column-reverse 的叠加效果。 */
  @media (max-width: 560px) {
    .nav {
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }
    .navbtn {
      text-align: center;
      padding: 11px 16px;
    }
    .counter {
      text-align: center;
      order: 0;
    }
    .navbtn.primary {
      order: 1;
    }
    .navbtn:not(.primary) {
      order: 2;
    }
  }
</style>
