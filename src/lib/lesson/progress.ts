/**
 * 进度持久化。
 *
 * 只用 localStorage，没有后端也没有账号——这是「打开就能用」的前提。
 * 所有读写都 try/catch：隐私模式下 localStorage 会抛异常，
 * 不能让学习页面因此白屏。
 */

import type { LessonProgress, ProgressMap } from './types.ts';

const KEY = 'signal-lab-progress-v1';

export const loadProgress = (): ProgressMap => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as ProgressMap;
  } catch {
    return {};
  }
};

export const saveProgress = (map: ProgressMap): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // 存不下就算了，不打断学习
  }
};

export const markStep = (lessonId: string, stepIndex: number, total: number): ProgressMap => {
  const map = loadProgress();
  const prev = map[lessonId];
  map[lessonId] = {
    lastStep: stepIndex,
    completed: prev?.completed || stepIndex >= total - 1,
    updatedAt: Date.now(),
  };
  saveProgress(map);
  return map;
};

/** 已完成的课数 */
export const completedCount = (map: ProgressMap): number =>
  Object.values(map).filter((p) => p.completed).length;
