import { defineConfig } from 'vitest/config';

/**
 * 独立的 vitest 配置。
 *
 * 不用 vite.config.ts：那个要加载 Svelte 插件，而测试只跑纯数学函数，
 * 不需要编译 .svelte 文件。配置越小，测试启动越快。
 */
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globals: false,
  },
});
