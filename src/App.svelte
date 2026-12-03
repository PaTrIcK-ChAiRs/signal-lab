<script lang="ts">
  /**
   * App 根组件：只做三件事——读路由、发进度、挂右上角的两个入口。
   * 任何属于"页面"的逻辑都不该出现在这里。
   */
  import Home from '$lib/views/Home.svelte';
  import LessonPage from '$lib/views/LessonPage.svelte';
  import GlossaryPage from '$lib/views/GlossaryPage.svelte';
  import AboutDialog from '$lib/views/AboutDialog.svelte';
  import { parseHash, toGlossaryHash, type Route } from './lib/router.ts';
  import { loadProgress } from './lib/lesson/progress.ts';
  import type { ProgressMap } from './lib/lesson/types.ts';

  let route = $state<Route>(parseHash(location.hash));
  let progress = $state<ProgressMap>(loadProgress());
  let aboutOpen = $state(false);

  $effect(() => {
    const onHash = () => {
      route = parseHash(location.hash);
      // 换课后刷新进度，好让首页立即显示"已完成"
      progress = loadProgress();
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });

  // 首次加载时如果没 hash，补一个，保证 URL 可复制
  $effect(() => {
    if (!location.hash) history.replaceState(null, '', '#/');
  });
</script>

<nav class="topnav" aria-label="站点导航">
  <a class="nav-btn" href={toGlossaryHash()}>术语表</a>
  <button class="nav-btn" type="button" onclick={() => (aboutOpen = true)}>作者的话</button>
</nav>

<AboutDialog bind:open={aboutOpen} />

{#if route.name === 'home'}
  <Home />
{:else if route.name === 'glossary'}
  <GlossaryPage />
{:else}
  <LessonPage {route} {progress} />
{/if}

<style>
  .topnav {
    position: fixed;
    top: 16px;
    right: 20px;
    z-index: 60;
    display: flex;
    gap: 8px;
  }

  .nav-btn {
    font: inherit;
    font-size: 13px;
    line-height: 1;
    padding: 8px 13px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: rgba(10, 16, 28, 0.72);
    backdrop-filter: blur(8px);
    color: var(--fg-dim);
    text-decoration: none;
    cursor: pointer;
    transition:
      color 0.16s ease,
      border-color 0.16s ease;
  }

  .nav-btn:hover {
    color: var(--fg);
    border-color: var(--a1-24);
    text-decoration: none;
  }

  .nav-btn:focus-visible {
    outline: 2px solid var(--a1);
    outline-offset: 2px;
  }

  @media (max-width: 640px) {
    .topnav {
      top: 10px;
      right: 10px;
      gap: 6px;
    }
    .nav-btn {
      font-size: 12px;
      padding: 6px 10px;
    }
  }
</style>
