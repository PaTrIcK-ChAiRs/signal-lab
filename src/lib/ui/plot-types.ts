/**
 * Plot 的类型契约。
 *
 * 设计取舍：数据用 Float64Array 而不是对象数组。
 * 一帧要画 2048 个点、60fps 重画，对象数组的 GC 压力和缓存局部性都不可接受。
 * 代价是 x 必须另给——所以有了可选的 `x` 字段。
 */

export type SeriesKind = 'line' | 'step' | 'bars' | 'dots';

export interface Series {
  /** 纵坐标采样值。NaN / Infinity 会被当作断点跳过，不连线。 */
  data: ArrayLike<number>;

  /**
   * 纵坐标对应的横坐标。省略时横坐标 = 下标。
   *
   * 为什么需要它：一旦要画「放大到跳变附近的一段」或者「频率轴取对数」，
   * 下标就不再等于物理量。让传入方自己给 x，比在组件里猜要可靠。
   */
  x?: ArrayLike<number>;

  color?: string;
  width?: number;
  /** 是否画辉光。默认 true。低频数据或辅助线建议关掉。 */
  glow?: boolean;
  /** 是否填充到零线 */
  area?: boolean;
  /**
   * 填充的不透明度，缺省 0.14。
   *
   * 为什么单独给一个字段：`alpha` 同时管描线与填充，而缺省的填充透明度
   * （硬编码 0.14）只适合「衬在曲线下面的一层淡底」。当填充本身是主角时
   * ——比如要标出「这一块被压上了、再也拆不开」——0.14 根本看不见。
   */
  fillAlpha?: number;
  /**
   * 正负分开着色（正=主强调，负=次强调）。
   * 用于「面积相互抵消」这类教学点——用一张图的两种颜色说清，
   * 比画两张图有效得多。
   */
  signedArea?: boolean;
  /**
   * 柱状图的柱宽，**以数据坐标为单位**（不是像素）。
   *
   * 为什么不自动算：缺省的自动柱宽是「绘图区宽度 ÷ 数据点数」，
   * 这个式子只在「x 是下标且每个下标都有一根柱」时成立。
   * 一旦 x 是真实物理量（本例：50 个时间格上只有 9 根乘积柱），
   * 自动柱宽会把柱子画得比整个图形还宽，糊成一片橙色。
   * 给了这个值就按它画，柱子可以挤在一起也可以稀疏。
   */
  barWidth?: number;
  /**
   * 柱子的基线（起始高度）。省略时取 0，超出可视范围则夹到轴的下沿。
   *
   * 为什么需要：dB 谱的纵轴是 [-80, 2]，0 根本不是轴的下沿。柱子若仍从 0 长到
   * 数据值，视觉上就变成「从 0 掉到 -80」，所有柱子一样长，看不出高低——
   * 这是 dB 图最容易踩的坑。给 `barBase: -80` 让柱子从轴底往上长，
   * 高度才等于「这个 bin 有多强」。
   */
  barBase?: number;
  dash?: number[];
  kind?: SeriesKind;
  alpha?: number;
}

export interface PlotMarker {
  x: number;
  y: number;
  color?: string;
  label?: string;
  draggable?: boolean;
  /**
   * 从这个标记点向下画一条贯穿绘图区的虚线（到轴底）。
   *
   * 为什么需要：标记点默认只是个圆点，用来「指出某个位置」时够用；
   * 但要标「一条边界」（比如 f_max 的边缘、fs/2 的位置），圆点读不出
   * 「这条线以内 / 以外」的意思，必须真的有一条线。
   */
  vertical?: boolean;
  /**
   * 标签画在圆点的哪一侧。默认 'left'（即文字在圆点右边），'right' 表示画在左边。
   *
   * 为什么需要：两条相邻的边界线（比如 f_max 和 fs/2）都在图形右半边时，
   * 两个标签都往右写必然叠在一起。让靠近中间的那条往左写就分开了。
   */
  labelAlign?: 'left' | 'right';
}

export interface PlotProps {
  series: Series[];
  markers?: PlotMarker[];
  /** 绘图区高度（CSS 像素，不含坐标轴标签） */
  height?: number;
  yMin?: number;
  yMax?: number;
  xMin?: number;
  xMax?: number;
  yTicks?: number;
  /** 横轴刻度数量。0 = 不画（默认）。 */
  xTicks?: number;
  vGrid?: boolean;
  xLabel?: string;
  yLabel?: string;
  pad?: { l: number; r: number; t: number; b: number };
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
  /** 拖动取点。坐标已翻译成数据单位。 */
  onpick?: (p: { x: number; y: number }) => void;
}
