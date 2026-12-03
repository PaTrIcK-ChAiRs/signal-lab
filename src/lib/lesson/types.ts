/**
 * 课程即配置。
 *
 * 这是整个项目压低内容成本的唯一手段：加一课 = 加一个 TS 文件，
 * 框架代码一行都不用碰。页面由 steps 数组驱动。
 */

import type { Component } from 'svelte';

/**
 * 正文块。
 *
 * 为什么要有 `view` 这一种：用户明确要求「把更多可视化夹在不同部分中间」。
 * 只有「一屏一个右侧分栏视图」时，可视化永远在文章旁边，读者要么先读文要么先玩图；
 * 而真正的教学节奏是「说两句 → 给你看一眼 → 再接着说」。
 * 所以正文必须能在段落之间直接插一块图，并且它比正文宽（突破 68ch）。
 */
export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'formula'; tex: string; source?: string }
  | { kind: 'note'; text: string }
  /** 引文/历史插叙，用小一号灰字，避免抢正文 */
  | { kind: 'quote'; text: string; cite?: string }
  /** 段落之间插入的交互视图。caption 是图注。 */
  | { kind: 'view'; component: Component; caption?: string }
  /** 小节标题，用来切分长文，不然十几段连续文字会失去节奏 */
  | { kind: 'h'; text: string };

export interface Step {
  /** 稳定的 id，用于进度记忆与深链接 */
  id: string;
  title: string;
  body: Block[];
  /** 这一屏的交互视图（右侧常驻分栏）；没有就只读 */
  view?: Component;
  /** 「你来试试」任务卡 */
  task?: string;
}

export interface Lesson {
  id: string;
  /** 显示用编号，如 '02' */
  index: string;
  title: string;
  /** 副标题：一句话说清这一课干嘛 */
  subtitle: string;
  /** 这一课要回答的核心问题，显示在首页与课内页头 */
  question: string;
  /** 学完应该能回答的三个「为什么」 */
  takeaways: string[];
  /** 首页知识地图里的位置，用于画连线 */
  stage: 'time' | 'freq' | 'hybrid';
  steps: Step[];
}

/** 进度：按课记录到第几步、是否完成 */
export interface LessonProgress {
  lastStep: number;
  completed: boolean;
  updatedAt: number;
}

export type ProgressMap = Record<string, LessonProgress>;
