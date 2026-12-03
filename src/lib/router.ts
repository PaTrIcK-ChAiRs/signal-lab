/**
 * 极简哈希路由。
 *
 * 为什么不用库：路由只有两个形态（首页 / 课程页），
 * 引入 router 依赖会破坏「生产依赖只有 svelte + katex」这条决定。
 * 哈希路由的好处是静态部署到任何地方都不用配 rewrite 规则。
 */

export type Route =
  | { name: 'home' }
  | { name: 'glossary' }
  | { name: 'lesson'; id: string; step: number };

export const parseHash = (hash: string): Route => {
  const h = hash.replace(/^#\/?/, '').trim();
  if (!h) return { name: 'home' };

  const parts = h.split('/').filter(Boolean);
  if (parts[0] === 'glossary') return { name: 'glossary' };
  if (parts[0] === 'lesson' && parts[1]) {
    const step = parts[2] ? Number.parseInt(parts[2], 10) : 0;
    return {
      name: 'lesson',
      id: decodeURIComponent(parts[1]),
      step: Number.isFinite(step) && step >= 0 ? step : 0,
    };
  }
  return { name: 'home' };
};

export const toLessonHash = (id: string, step = 0): string =>
  `#/lesson/${encodeURIComponent(id)}/${step}`;

export const toHomeHash = (): string => '#/';

export const toGlossaryHash = (): string => '#/glossary';
