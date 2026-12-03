/**
 * 课程注册表。
 *
 * 加新课时只改这一个文件 + 新增一个 lessonNN.ts。
 * 首页知识地图、侧边索引、上下课导航全部从这里读。
 */

import type { Lesson } from './types.ts';
import { lesson01 } from './lesson01.ts';
import { lesson02 } from './lesson02.ts';
import { lesson03 } from './lesson03.ts';
import { lesson04 } from './lesson04.ts';
import { lesson05 } from './lesson05.ts';
import { lesson06 } from './lesson06.ts';
import { lesson07 } from './lesson07.ts';
import { lesson08 } from './lesson08.ts';

export interface LessonMeta {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  stage: Lesson['stage'];
  /** 是否已经真正做完（有 step 内容）。未完成的课在首页显示为"施工中" */
  ready: boolean;
}

export const LESSONS: LessonMeta[] = [
  {
    id: lesson01.id,
    index: lesson01.index,
    title: lesson01.title,
    subtitle: lesson01.subtitle,
    stage: lesson01.stage,
    ready: true,
  },
  {
    id: lesson02.id,
    index: lesson02.index,
    title: lesson02.title,
    subtitle: lesson02.subtitle,
    stage: lesson02.stage,
    ready: true,
  },
  {
    id: lesson03.id,
    index: lesson03.index,
    title: lesson03.title,
    subtitle: lesson03.subtitle,
    stage: lesson03.stage,
    ready: true,
  },
  {
    id: lesson04.id,
    index: lesson04.index,
    title: lesson04.title,
    subtitle: lesson04.subtitle,
    stage: lesson04.stage,
    ready: true,
  },
  {
    id: lesson05.id,
    index: lesson05.index,
    title: lesson05.title,
    subtitle: lesson05.subtitle,
    stage: lesson05.stage,
    ready: true,
  },
  {
    id: lesson06.id,
    index: lesson06.index,
    title: lesson06.title,
    subtitle: lesson06.subtitle,
    stage: lesson06.stage,
    ready: true,
  },
  {
    id: lesson07.id,
    index: lesson07.index,
    title: lesson07.title,
    subtitle: lesson07.subtitle,
    stage: lesson07.stage,
    ready: true,
  },
  {
    id: lesson08.id,
    index: lesson08.index,
    title: lesson08.title,
    subtitle: lesson08.subtitle,
    stage: lesson08.stage,
    ready: true,
  },
];

/** 取完整的课程内容 */
export const getLesson = (id: string): Lesson | undefined => {
  switch (id) {
    case lesson01.id:
      return lesson01;
    case lesson02.id:
      return lesson02;
    case lesson03.id:
      return lesson03;
    case lesson04.id:
      return lesson04;
    case lesson05.id:
      return lesson05;
    case lesson06.id:
      return lesson06;
    case lesson07.id:
      return lesson07;
    case lesson08.id:
      return lesson08;
    default:
      return undefined;
  }
};

export const getNextLesson = (id: string): LessonMeta | undefined => {
  const i = LESSONS.findIndex((l) => l.id === id);
  return i >= 0 ? LESSONS[i + 1] : undefined;
};

export const getPrevLesson = (id: string): LessonMeta | undefined => {
  const i = LESSONS.findIndex((l) => l.id === id);
  return i > 0 ? LESSONS[i - 1] : undefined;
};
