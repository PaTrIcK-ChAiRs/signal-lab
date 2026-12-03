import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

/**
 * 别名必须在这里显式声明：
 * tsconfig 的 paths 只影响类型检查，打包器不认识。
 * 用 fileURLToPath 而不是字符串拼接，避免 Windows 盘符与中文路径出问题。
 */
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [svelte()],
  base: './',
  resolve: {
    alias: {
      $core: r('./src/lib/core'),
      $ui: r('./src/lib/ui'),
      $lesson: r('./src/lib/lesson'),
      $lib: r('./src/lib'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
    watch: {
      /*
       * 躲开编辑工具留下的 .xxx.svelte.<pid>.<uuid>.tmpdir。
       * 这些临时目录在被写入的同时若被 chokidar 拿去 watch，Windows 会抛
       * `Error: EBUSY: resource busy or locked, watch ...` 并把 dev server 直接干掉
       * （已经因此崩过两次，每次都得手动清目录再重启）。
       */
      ignored: ['**/.*tmpdir/**', '**/*.tmp'],
    },
  },
});
