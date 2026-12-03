<script lang="ts">
  /**
   * 课程页外壳。
   *
   * 分屏理由：左边正文、右边可视化，是这类教学内容唯一稳定的布局——
   * 学生需要在读到"过冲"的同一秒看到波形在动，滚动翻页会把因果链切断。
   * 手机上退化成上下堆叠。
   */
  import LessonView from '$lesson/LessonView.svelte';
  import type { Route } from '$lib/router.ts';
  import type { ProgressMap } from '$lesson/types.ts';

  interface Props {
    route: Extract<Route, { name: 'lesson' }>;
    progress: ProgressMap;
  }

  let { route, progress }: Props = $props();
</script>

<LessonView lessonId={route.id} stepIndex={route.step} {progress} />
