<script lang="ts">
  /**
   * Formula —— KaTeX 公式。
   *
   * 设计规则：公式用衬线体居中，左右留白，不套卡片背景。
   * 卡片会把公式压成「配图」，削弱它作为论据的分量。
   */
  import katex from 'katex';
  import 'katex/dist/katex.min.css';

  interface Props {
    tex: string;
    /** 行内还是独立成段 */
    display?: boolean;
    /** 公式下方的出处，如「Oppenheim §4.2」 */
    source?: string;
    /** 尺寸 */
    size?: 'sm' | 'md' | 'lg';
  }

  let { tex, display = true, source = '', size = 'md' }: Props = $props();

  let html = $derived.by(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        output: 'html',
        trust: false,
      });
    } catch {
      return `<code>${tex}</code>`;
    }
  });
</script>

<div class="formula" class:sm={size === 'sm'} class:lg={size === 'lg'}>
  <div class="tex">{@html html}</div>
  {#if source}
    <div class="source">{source}</div>
  {/if}
</div>

<style>
  .formula {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 10px 0;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .tex {
    font-size: 1.16rem;
    color: var(--fg);
    line-height: 1.5;
  }

  .sm .tex {
    font-size: 1rem;
  }

  .lg .tex {
    font-size: 1.4rem;
  }

  .source {
    font-size: 13px;
    color: var(--fg-mute);
    font-family: var(--font-mono);
  }

  /* KaTeX 默认色是黑的，这里统一到主题 */
  .tex :global(.katex) {
    color: var(--fg);
  }

  .tex :global(.katex .mord),
  .tex :global(.katex .mbin),
  .tex :global(.katex .mrel),
  .tex :global(.katex .mopen),
  .tex :global(.katex .mclose),
  .tex :global(.katex .mpunct),
  .tex :global(.katex .minner) {
    color: var(--fg);
  }
</style>
