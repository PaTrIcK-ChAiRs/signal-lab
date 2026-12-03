# 信号实验室 · 实况笔记

> 这份文件记录「已经跑起来的东西」和「踩过的坑」，与蓝图（`docs/blueprint.md`，讲设计意图）分开。
> 每次改完代码、验证过页面后更新。写给未来的自己看：结论 + 为什么，不写过程。

---

## 当前状态（2026-11-25）

**八课全部完成，85 屏：第 1 课 7 屏、第 2 课 12 屏、第 3 课 10 屏、第 4 课 11 屏、第 5 课 12 屏、第 6 课 12 屏、第 7 课 10 屏、第 8 课 11 屏。** 结构用的是「开场节奏」——场景 → 类比 → 数学 → 特例，但不是每课都齐（第 5 课没有类比屏，第 8 课没有类比，第 6 课历史与类比挤在前两屏）；不要把它当硬模板，哪一段该长哪一段该短由内容决定。首页八张卡片全部可点，不再有「施工中」。

2026-11-26 内容改造（详版见 `docs/content-review.md` 第 10 节）：全站文字按 10 条编辑规范（`docs/style-guide.md`）过了一遍——引号统一成「」（正文 866 段 + 6 个视图 28 处）、加粗 274 → 90（每屏 ≤ 3）、8 课收尾统一成「动手 30 秒 + 三句话 + 下一课引子」、每课首屏加「这一课要用到」、补了 `/glossary` 术语表约 50 条、第 5/6 课三个讲了两件事的屏拆开、`kind: 'task'` 的 4 段（Block 联合里没有这个类型，一直没渲染出来）改成 `note`。

2026-11-25 的两轮打磨：① 第 5 课第 8 屏（补零）、第 6 课第 5 屏（振铃）、第 6 课第 6 屏（相位）三屏**重写正文 + 重写视图**，统一加「先看清楚这一屏在画什么 → 参数逐项认 → 这一屏要发现的一件事」三段式；② 全站字号统一 **+2px**（38 个文件，正文 15→17px，canvas 内 11→13px）。

```bash
# 日常打开（推荐）：双击桌面「信号实验室」，或直接开浏览器
#   http://127.0.0.1:5173   ← 服务器已注册开机自启，不需要任何命令
# 手动起服务（纯静态，只读 dist/，没有 watcher 和子进程）
node scripts/serve.mjs
# 改了内容要重新构建（也可直接双击 scripts\build.cmd）
New-Item -ItemType Directory -Force -Path ".\.tmp-esbuild" | Out-Null
$env:TEMP = (Resolve-Path ".\.tmp-esbuild").Path; $env:TMP = $env:TEMP
node node_modules/vite/bin/vite.js build    # 产物在 dist/
# 打包成单文件（双击即开，用于分享）
node scripts/share.mjs                      # 产物 signal-lab.html
# 开发模式（带 HMR，只在写代码时用；会话结束会被带走）
node node_modules/vite/bin/vite.js dev
# 局域网分享（同一 WiFi 下别人能开）
node node_modules/vite/bin/vite.js preview --port 4173 --host 0.0.0.0
# 数学内核回归测试（62 项）
node --experimental-strip-types tests/native-check.mjs
# 热传导内核（14 项）
node --experimental-strip-types tests/heat-check.mjs
# 相量内核（107 项）
node --experimental-strip-types tests/phasor-check.mjs
# 卷积核工具箱（45 项）
node --experimental-strip-types tests/kernels-check.mjs
# 采样与混叠内核（40 项）
node --experimental-strip-types tests/sample-check.mjs
# 频谱内核（61 项）
node --experimental-strip-types tests/spectrum-check.mjs
# 滤波器内核（29 项）
node --experimental-strip-types tests/filter-check.mjs
# z 变换内核（50 项）
node --experimental-strip-types tests/zplane-check.mjs
# 连续世界（拉普拉斯）内核回归测试（81 项）
node --experimental-strip-types tests/laplace-check.mjs
# 视觉验证（CDP 驱动 Edge）
node scripts/cdp.mjs shot "http://127.0.0.1:5173/#/lesson/fourier/2" 1440 1250 preview/x.png
```

### 已实现
| 模块 | 文件 | 说明 |
|---|---|---|
| 数学内核 | `src/lib/core/*.ts` | 纯函数、零 DOM，62 项断言通过 |
| 热传导内核 | `src/lib/core/heat.ts` | 傅里叶级数的出生地，14 项断言通过 |
| 相量内核 | `src/lib/core/phasor.ts` | 旋转、投影、i 的幂、相位差，107 项断言通过 |
| 卷积核工具箱 | `src/lib/core/kernels.ts` | rect/tri/gauss/exp/cable/echo 各种 h，45 项断言通过 |
| 采样内核 | `src/lib/core/sample.ts` | 混叠折叠（**落在 [-fs/2, fs/2)，保住符号**）、混叠族、采样时刻，40 项断言通过 |
| 频谱内核 | `src/lib/core/spectrum.ts` | bin↔频率（与第 4 课 `perceivedFreq` 逐点一致）、单 bin O(N)、窗自身连续谱、补零、分辨率，61 项断言通过 |
| 声音 | `src/lib/core/audio.ts` | 加法合成，可实时改谐波比例；`playSamples` 播任意波形数组（按 48000 重建缓冲 + 线性插值，`stopAllSamples()` 可立刻掐断） |
| 绘图基座 | `src/lib/ui/Plot.svelte` | Canvas 2D，辉光、网格、四种序列、拖动取点、自定 x 轴、正负分色、左边距按刻度实测自适应、`barWidth` 按数据坐标 |
| 滑块 / 公式 | `src/lib/ui/{Slider,Formula}.svelte` | 自绘轨道 / KaTeX |
| 路由 | `src/lib/router.ts` | 哈希路由，静态部署零配置 |
| 课程框架 | `src/lib/lesson/{types,index,progress}.ts` + `LessonView.svelte` | step 数组驱动，六种 Block（含段落间插图），localStorage 记进度 |
| 第 1 课 | `src/lib/lesson/lesson01.ts` + `views/{PowersOfI,AcPhase,Spinner,NegativeFreq}.svelte` | 6 步，4 张交互图：i 的幂 / 交流相位 / 单位圆转盘 / 负频率 |
| 第 2 课 | `src/lib/lesson/lesson02.ts` + `views/{HeatRod,MusicSpectrum,Orthogonality,SquareSum,GibbsZoom}.svelte` | 11 步，4 张交互图夹在正文里 |
| 第 3 课 | `src/lib/lesson/lesson03.ts` + `views/{CableISI,KernelZoo,ConvSlide,FlipWhy,ConvTheorem}.svelte` | 9 步，5 张交互图：海底电缆 ISI / 卷积核动物园 / 滑动重叠 / 翻转 vs 相关 / 卷积定理 |
| 第 4 课 | `src/lib/lesson/lesson04.ts` + `views/{WagonWheel,SampleScope,SampleComb,AliasEar}.svelte` | 10 步，4 张交互图 + 2 张听音：车轮效应 / 采样点连线 / 频谱复制（带 fs 自动下降动画）/ 耳朵验证（可随时停、拖滑块即断） |
| 第 5 课 | `src/lib/lesson/lesson05.ts` + `views/{CostCurve,RootPointer,LeakView,WindowCompare,FftButterfly,ZeroPadMyth}.svelte` | 10 步，6 张交互图：复杂度曲线 / 根指针接箭 / 泄漏圆盘 / 四窗对照 / 蝶形逐层 / 补零神话 |
| 第 6 课 | `src/lib/lesson/lesson06.ts` + `views/{BodeTone,RingShow,PZLink,PhaseMatter}.svelte` | 8 步，4 张交互图：对数 Bode + 听音 / 冲激与阶跃（振铃）/ 拖极点看频响 / 相位清零对照 |
| z 变换内核 | `src/lib/core/zplane.ts` | 斐波那契与比内公式、二次求根、递推→极点、`rⁿcos(θn)`、稳定判据、收敛域，50 项断言通过 |
| 第 7 课 | `src/lib/lesson/lesson07.ts` + `views/{FeedbackBox,FibBinet,PoleSeq,RocView}.svelte` | 9 步，4 张交互图：反馈回路 → 极点 / 比内公式两支笔 / 包络与音高 / 同一分式两条序列 |
| 滤波器内核 | `src/lib/core/filters.ts` | RBJ biquad、freqz、极点零点、**从极点零点直接算 |H|**（`freqzFromPZ`）、对数频率取点、滚降斜率、冲激/阶跃响应、谐振反推，29 项断言通过 |
| 连续世界内核 | `src/lib/core/laplace.ts` | 二阶标准型、ζ/ωₙ ↔ 极点往返、阶跃/冲激**解析解**（ζ→1 分三支）、超调/峰值/调节时间、稳定性、`z = e^{sT}` 正反映射，81 项断言通过 |
| 第 8 课 | `src/lib/lesson/lesson08.ts` + `views/{SPlane,ZetaOmega,MapSToZ}.svelte` | 8 步，3 张交互图：拖 s 平面极点看包络 / ζ 与 ωₙ 两个旋钮 / s 平面竖带卷成 z 平面圆盘（带动画） |

---

## 关键设计决定的「为什么」

### 分屏布局是必须的，不是审美
左边正文、右边可视化，且可视化区 `position: sticky`。原因是这些概念的因果链太短：
读到「过冲」和看到波形在动必须是同一秒。滚动翻页会把因果切断，学生就退化成看两张不相干的图。

### 只有需要交互的那一步才显示可视化
`Step.view` 是可选的。如果全程都有图，学生会在第一屏就开始乱拖然后什么也没读到。

### `.split:not(.with-view) .body { max-width: 68ch }`
没有可视化面板时正文若铺满整屏，一行超过 75 字符就开始丢行（回读上一行要眼跳）。
这个 max-width 不是排版洁癖，是阅读正确性。

### 进度用圆点不用进度条
进度条暗示「完成任务」，而这个站的设计意图是探索。圆点只告诉你在哪，不催你走完。

### 课的结构：历史 → 比喻 → 数学 → 特例
用户看过第一版后判「讲解问题很大」，理由是它一上来就是数学。重写后的顺序是：
1. 一个具体的、historical 的问题（傅里叶：烧红的铁杆多久传热）
2. 一个日常的、你已经会的类比（同样的事在音乐里叫音色）
3. 才把公式写出来，且每个公式前面先说「不做这一步会死在哪」
4. 最后处理那个不听话的特例（Gibbs）

这个顺序不是教学法上的偏好，而是**降低第一次接触的防御心**。学生对「傅里叶变换」这四个字的恐惧，来自这四个字本身，不是来自积分。

### 正文里夹图，而不是右侧挂一个大图
`Block` 新增 `kind: 'view'`，让图能出现在任意两段之间。原来的「左正文右可视化」只能表达「一屏一个主题」，
而讲历史那一屏需要的是「读完这段话，看一眼这个，再读下一段」——图必须跟着叙述走。

### 插图的 CSS 分两层：容器放开，文字收窄
```css
.split:not(.with-view) .body.wide-body { max-width: 100%; }
.split:not(.with-view) .body.wide-body > :not(.inline-view) { max-width: 78ch; }
```
一开始只写了 `max-width: 78ch`，结果插图被压进正文栏，右边半屏空白——插图反而比文字还窄，失去「换口气」的作用。

### 有交互图的那一屏必须交代三件事
用户连判三屏「没看明白」（第 5 课补零、第 6 课振铃与相位），三次都是同一个病根：**图摆在那儿，但没人告诉读者该看什么**。
现在这三屏统一成三段式，也是以后写交互屏的模板：
1. **先看清楚这一屏在画什么**——横轴是什么单位、纵轴是什么、每条颜色的线各代表谁、为什么只画这一段。
2. **参数与读数逐项认**——每个滑块的物理含义、每一格读数量的是哪个量、它的基准是什么（例如相位屏的基准必须取平台而不是 1）。
3. **这一屏要发现的一件事**——用一个加粗的短句收尾，并且让它能在图上被指出来。

配套的视图改动：只要一个量能被量出来，就不要只写一句「看起来不一样」——要给它具体的数（紫线提前 17 个采样点 / 2.13 ms，粉线 0 个点）。
**能报数的地方不报数，是「没讲明白」的另一种写法。**

### 全站字号 +2px 是阅读问题，不是审美
用户反馈「整体字体略小」。原来的正文 15px、canvas 内刻度 11px 在 1440 宽的笔记本上偏小，
长段落读起来费劲。现在正文 **17px**、canvas 内字号 **13px**，行高 1.92 不变。
实现上写了一个脚本按三类规则批量改（`font-size: Npx`、`clamp()` 里的两个 px、`ctx.font` 里的字号），
38 个文件一次改完——**这类全局调整必须脚本化，手改必然漏**，而漏一处就会在某个视图里显眼。

---

## 踩过的坑

### 1. `msedge --screenshot --window-size=430,900` 的视口不是 430
**症状**：手机截图里内容被裁掉右边，看起来像水平溢出。
**实测**：用 CDP 执行 `document.documentElement.scrollWidth` → 430，`clientWidth` → 430，`offenders` 数组为空。
**结论**：根本没有溢出，是 `--window-size` 在 headless 下不等于视口宽度造成的假象。
**解法**：用 `scripts/cdp.mjs`（CDP + `Emulation.setDeviceMetricsOverride`）做所有视觉验证。
**教训**：视觉验证要「量一下」而不是「看一眼」。一次 eval 胜过五张截图。

### 2. canvas 用 `style.width` 会造成 ResizeObserver 反馈环
**症状**：窄屏下 canvas 撑破容器，且缩不回来。
**原因**：`canvas.style.width = '640px'` → 撑宽容器 → ResizeObserver 量到 640 → 永远是 640。
**解法**：布局宽度完全交给 CSS（`width: 100%`），JS 只设 `canvas.width/height`（后备像素）与 `style.height`。

### 3. tsconfig 的 `paths` 不影响打包
**症状**：`Rollup failed to resolve import "$lib/views/Home.svelte"`。
**原因**：`paths` 只喂给类型检查器，Vite/Rollup 不认识。
**解法**：在 `vite.config.ts` 里显式写 `resolve.alias`，用 `fileURLToPath(new URL(p, import.meta.url))`。

### 4. 别名键里不要带点
`$router: r('./src/lib/router.ts')` 匹配 `$router.ts` 会失败。统一写成 `$lib/router.ts`。

### 5. 方波两次跳变，一次在画面边缘
`square()` 的跳变落在 `i=0` 与 `i=N/2`，前者正好被裁掉——而那是学生第一眼看到的地方。
**解法**：把波形整体转 1/4 个周期（`rotate(x, N/4)`），数学上只是换时间窗口，但两次跳变都进了画面内部。

### 6. 采样点数决定 Gibbs 尖刺能不能被看见
尖刺宽度约为 `1/N` 个周期。N=199 时用 1024 点采样会把它采糊，必须 2048。

### 7. PowerShell 内联脚本会被引号与中文破坏
`python -c "..."`、`node -e "..."` 里含中文、正则、花括号都会解析失败。
**解法**：一律写成 `.py` / `.mjs` 文件再执行。

### 7b. 视觉复核不要只看全页截图
2560px 宽的全页截图被缩到 1600 后，柱状图的空隙、轴标签有没有压字都看不清。
**解法**：先全页截图定位，再用 Pillow 裁局部（`scripts/_crop.py`）放大检查。

### 8. Edge headless 截图在受限沙箱下不可用（已解除）
旧报错：`Check failed. : 拒绝访问。 (0x5)` at `mojo/public/cpp/platform/platform_channel.cc:187`。
是命名管道被沙箱阻断。文件策略改为 danger-full-access 后，截图与 CDP 都恢复正常。

### 9. 编辑工具留下的 `.xxx.tmpdir` 能把 dev server 直接搞崩
**症状**：改完文件后 vite 进程退出，报
`Error: EBUSY: resource busy or locked, watch '...src/lib/ui/.Plot.svelte.<pid>.<uuid>.tmpdir/Plot.svelte.tmp'`。
**原因**：edit 工具用「写临时目录再替换」的方式保存，chokidar 恰好去 watch 那个正在被写入的临时目录，Windows 上会 EBUSY。
**解法（两层）**：
1. `vite.config.ts` 的 `server.watch.ignored` 加 `['**/.*tmpdir/**', '**/*.tmp']`，从源头不让它 watch；
2. 已经崩了的：`Get-ChildItem -Path src -Recurse -Force -Directory -Filter ".*tmpdir" | Remove-Item -Recurse -Force` 再重启。
**另外**：用 PowerShell `Start-Job` 起的 server 会随 pwsh 进程退出而消失，必须用 `run_in_background` 起。

### 10. Plot 的 `xMin` 默认是 0，画负时间轴必须显式给
GibbsZoom 的横轴是 −0.06..+0.06，忘了给 `xMin={-HALF}` 时左半边整段被裁掉，
跳变点被顶到画面最左边，「冲过头再绕回来」的形状完全看不见——而那是这一屏唯一的教学点。

### 11. 居中的高斯团只有偶次余弦模式
热传导第一版把热源放在杆正中，`cos(kπx)` 在 k 为奇数时关于 x=0.5 反对称，奇次系数严格为 0。
画成柱状图就是「空柱、实柱」交替的等高栅栏，看起来像 bug。
**解法**：把热源刻意偏心到 `x=0.32`（真实实验也没人能把热源放在正中），每根柱子都非零，衰减过程一眼可见。

### 12. 滑块上限要给「真的会发生变化」的那一段
HeatRod 的时间上限原来是 0.12，但最慢的一阶模式按 e^{−π²t} 衰减，t>0.04 之后画面几乎不动——半个滑块是死的。
改成 0..0.04 后每一格都有变化。

### 13. 教案正文里的 `**加粗**` 不会自己渲染
`Block.text` 是纯文本，`**...**` 会原样显示成星号。
**解法**：`LessonView.svelte` 里加 `emphasize()`——先转义 `& < >` 再替换 `**x**` 成 `<strong>`，用 `{@html}` 注入。
不引 markdown 库：只需要「强调几个字」，引 parser 反而要处理它的各种边界和注入口子。

### 14. 自绘 canvas 的 `VIEW_W` 必须和 CSS 的 `max-width` 一致
Spinner 里 `VIEW_W = 820` 而 CSS 是 `max-width: 760px`，canvas 被压窄 8%，圆看起来略扁。
两处数字必须同步；`cssW = Math.min(width, VIEW_W)` 只在两者相等时才是对的。

### 15. 横向排布的组合图在窄屏会整体失效
Spinner 是「圆在左 + 两条波形在右」，430px 手机上圆吃 139px、左边距 70px，留给一个完整周期的只剩 26px，
波形被压成两条竖线。**这类「并排元素共用宽度」的图必须做两套布局**：
以 `cssW < 560` 为界，宽屏左右排、窄屏改成上下排（圆在上、波形在下拿整行宽度），画布高度跟着变。
不能只靠 CSS 媒体查询——canvas 内部坐标是 JS 算的，布局逻辑必须写进 `draw()`。

### 16. 正文里的方位词会和自适应的图打架
「右边那两条曲线」「左边那个点」在宽屏对、窄屏错。凡是描述图内位置的正文，
一律改用与布局无关的说法（「圆上那个点」「青色那条曲线」）。

### 17. `Plot` 的 `pad.l` 写死会裁掉刻度文字
`0.15` 显示成 `.15`、`−1.05` 丢首字符。52px 在窄图里不够，在画 `1` 时又浪费。
**解法**：`draw()` 里先用 `ctx.measureText` 量出最宽的那个刻度文字，
算出 `effL = max(24, maxW + 12)`，再用 `effL` 替换所有原来用 `pad.l` 的地方；
调用方显式给了更大的 `pad.l` 时尊重它（`if (pad.l > effL) effL = pad.l`）。
`effL` 是普通 `let` 不是 `$state`——只在 `draw()` 里算一次，不需要触发响应式。

### 18. 轴标题必须在布局里占一行
`Plot` 的 `xLabel` 原来直接画在 `cssH - 3`，而横轴刻度画在 `pad.t + innerH + 7`，
两者在 `pad.b` 小的时候叠在一起。
**解法**：`const labelPad = xLabel ? 14 : 0;` 从 `innerH` 里扣掉。
不是浮在画布外面的东西，是排版的一部分。

### 19. 归一化语义会让「指纹图」变成一条平线
KernelZoo 直接用卷积核 `gaussKernel(13, 4.2)` 画图，它的峰值只有 0.1（总和为 1），
在 `yMax=1.1` 的图里贴地成一条线，看起来像「系统什么都没做」。
**解法**：卷积用的 `h` 和画图用的 `hDraw` 分开——`h` 保持归一化语义（总和 1），
`hDraw = unitPeak(h)` 只管画图高度。这是显示问题不是数据问题。

### 20. 演示用的卷积核不能归一化成 1/n
`rectKernel(7)` 每项 1/7，乘积柱只有 0.14 高，在 ±1.3 的画布里肉眼不可见。
**解法**：演示「滑动重叠」时用 `unitPeak(rectKernel(9))`（全 1 的矩形窗），
乘积柱高度直接等于窗内 x 的值，「h 的形状原样印在输入上」从"大概"变成字面真话。
代价是这条 h 有 K_W 倍增益，所以正文里要说明「这个窗不归一化，只看形状」。

### 21. 「等价性」演示不能两边算同一个东西
FlipWhy 初版想展示「翻转前后等价」，但两条路径实际都在倒序读 h，
算出来的形状完全一样——学生看到的是「废话」，不是「为什么必须翻」。
**正确做法**：对比「倒着读 = 卷积」vs「正着读 = 相关」，两者输出是镜像的。
两个配套要求：
1. **h 必须不对称，且峰值偏在一边**。峰值在中间的话，反转数组后峰值还在原位，两个结果会被巧合对齐。
2. **滑块初值要挑一个差别明显的时刻**。初值 13 时两者碰巧都是 0.5000，一进页面就看不见差别；改成 17 后是 0.54 vs 0.18，差三倍。

### 22. `bars` 的 `barWidth` 必须用数据坐标，不能用像素
`Plot` 原来按「画布宽 / 数据点数」算柱宽。中图只画 9 根乘积柱，但它们散布在 50 个时间格里，
每根柱就被算成 50px 宽、彼此重叠，糊成一整片橙色。
**解法**：`Series` 新增 `barWidth?: number`，**单位是数据坐标**（0.78 表示 0.78 个时间格），
在 `draw()` 里乘 `pxPerUnit = plotW / (hiX - xMin)` 换成像素。
凡是「柱子数量 ≠ 数据点数」的图（频谱、乘积、直方图）都必须显式给这个值。

### 23. 频谱对齐的前提是长度一致
ConvTheorem 里 `|X|` 是 512 点、`|H|` 是 22 点、`|Y|` 是 `conv()` 出来的 533 点。
各自 `fftOf` 之后频率格分别是 k/512、k/22、k/1024，**三张谱的频率轴互相对不上**，
画出来全是错位之后的泄漏，真正的柱子一根都看不到。
**解法**：三条路都要先统一到同一个 N。
- `|H|`：`h` 补零到 N 再 FFT（补零不改变已有采样点上的频谱内容，只是换了频率网格）。
- `|Y|`：改用时域**循环卷积** `y[i] = Σⱼ x[(i−j+N) mod N]·h[j]`，长度天然是 N。
  它和线性卷积只差首尾绕回，而频谱严格对齐——「补零才能得到线性卷积」这件事留给正文说明。
这是 DSP 里最经典的坑之一，图上看不出来，只能靠「长度对不上」这条规则防。

### 24. 归一化基准要取「可见段内的峰值」，不能取某个固定 bin
`const scaleX = mag(X.re[1], X.im[1]) || 1` 用 bin 1 做基准，但这条信号在 bin 1 上**没有成分**，
值是 1e-15 量级的浮点噪声。`|| 1` 兜不住非零极小值，于是所有柱子被放大 1e16 倍顶到上沿，
看起来像「青色根本没画」。
**解法**：`Math.max(...rawX) || 1`（只在全是 0 时才退化成 1）。
用 `||` 给浮点小值兜底是无效的——它只挡 `0`/`NaN`/`null`，挡不住 `1e-15`。
想判断「是不是可忽略」，必须显式写阈值（如 `v > 1e-9`）。

### 25. 纵轴上限不能靠「猜几个会叠在一起」
CableISI 第 ③ 张图原来写 `irPeak * (merged ? 2 : 1.15)`，假设「最多两个包叠在一起」。
实测最坏组合（`spacing=8, sigma=34`）叠加峰是 **2.87 倍**指纹峰，旧上限只给 2 倍 → 裁掉 30%。
**解法**：直接扫一遍输出取真实峰值 `outPeak = max(abs) * 1.12`，下限 `irPeak * 1.15`（只有一次按键时不该贴满画框）。
凡是「多个未知数量的东西会叠在一起」的图，纵轴都必须实测，不能按「大概几下」估算。

### 26. `vite build` 报 `Access is denied`（esbuild 临时目录）
报错形如 `[vite:esbuild-transpile] remove C:\Users\...\AppData\Local\Temp\esbuild-<hash>: Access is denied.`，
连试两次都失败，不是偶发。
**解法**：把 esbuild 的临时目录指进工作区：
```powershell
New-Item -ItemType Directory -Force -Path ".\.tmp-esbuild" | Out-Null
$env:TEMP = (Resolve-Path ".\.tmp-esbuild").Path; $env:TMP = $env:TEMP
```
另外 `vite build` 在本环境里总以 `[exit code: 1]` 收尾，但输出里有 `✓ built in X.XXs` —— 那是 pwsh 管道的既有现象，不是构建失败。

### 27. 两条曲线的「总和」不能当独立一条画
SampleComb 里黄色虚线（原始谱 + 所有副本）在绝大多数位置**精确等于某一条分量本身**，
画在最上层就盖住青色（像「青色没画」），画在最下层就被紫色盖住（等于没画），
描粗一点又会在每座紫山周围描一圈假边。
**解法**：不画总和，画**只有两者都非零时才存在**的重叠带（`min(a, b)`，其余 NaN）。
它标出的才是新信息：那里不是重叠，是相加之后再也拆不开。
配套给 `Series` 加了 `fillAlpha`（`alpha` 同时管描线和填充，缺省 0.14 只适合衬底的淡色；
填充本身是主角时必须能单独调）。另外 `ctx.lineWidth = 0` 是**非法值、会被忽略**，
要「只填不描」必须在 `drawSeries` 里显式跳过描线。

---

### 坑 28：`Plot` 的 bars 基线写死 0，画 dB 谱时全部柱子一样长
dB 频谱的轴是 `yMin=-80 yMax=2`，0 在轴的顶端附近；基线取 0 就等于让每根柱从顶端垂到自己的值——
视觉上变成「从 0 掉到 −80」，长度全都一样，看起来像「泄漏特别严重」。
`Series` 因此加了 `barBase`（显式给基线值，超出范围就夹到轴沿）。所有画 dB 柱状图的地方都要给 `barBase: -80`。

### 坑 29：`canvas` 的 `lineWidth = 0` 是非法值，会被**忽略**
想「只填面积、不描线」时必须显式跳过 `strokePath`，不然会得到一条 1px 的描边。
`Series.width` 传 0 现在表示「只填不描」，同时另加了 `fillAlpha`——因为 `alpha` 同时管描线与填充，
缺省填充透明度 0.14 只适合「衬在曲线下面的一层淡底」，当填充本身是主角时根本看不见。

### 坑 30：两条曲线的「总和」不能当独立一条画
它绝大多数位置**就等于某一条分量本身**：画在最上会盖住别人，画在最下会被别人盖住。
真正的新信息只有「两者都非零、相加后拆不开」的那一块，所以画 `min(a, b)`（其余 NaN）的重叠带。

### 坑 31：演示「等价性」必须让两边算不同的东西
`FlipWhy` 初版两边都在倒序读 h，算出来形状完全一样——等价性看得出来，但「为什么必须翻」完全看不出，
演示等于废话。改成「倒着读 = 卷积 vs 正着读 = 相关」之后两者输出是镜像的，差别肉眼可见。
配套要求：h 必须**不对称**、峰值偏在一侧，滑块初值要挑差别明显的那一刻。

### 坑 32：自绘 canvas 的列坐标要写成函数，别内联算
`FftButterfly` 里「第 s 层」的 x 坐标内联写成 `left + colW * (s - 0.5)`，而「上一层」写成
`layerNo - 1 + 0.5`——在第 1 层算出 0.5 列，输入列被推到半列外，和上面的列标题错开，
看起来像画错了。改成 `xOfLayer(s)`（`s <= 0` 一律返回 `left`）之后才对齐。
同屏另一个教训：只画当前层会让点击「下一层」时整张图跳变，学生看到的是三张不相干的图；
必须三层全画、只把当前层点亮，才能看出「分组在逐层变宽」。

### 坑 33：`windowSpectrumDb` 量不出教材上的旁瓣高度
教材写「矩形窗 −13dB、Hann −31dB」，说的是窗的**连续**频率响应 W(f)。
对加窗信号直接做 N 点 DFT 时，谱线只落在整数 bin 上，旁瓣峰往往正好卡在两个 bin 之间——
Hann 在 8.5 周期处量到的是 **−80dB**（画图用的 dB 地板），因为那一段是单调下降的「尾巴」。
必须用 `windowTransformDb`（把窗补零到 8192 再 FFT，等于在 W(f) 上密采样）才量得到真峰。

### 坑 34：单位不一致会让判据和图形各说各话
`ZeroPadMyth` 里 `gap` 的单位是「周/样本」（与 `1/T` 同一把尺子），但 cos 里时间写成 `i/BASE_N`，
频率单位变成「周/窗口」，两者差 `BASE_N` 倍。第一版漏了这个 64，滑块写着「1.28 格」而实际间隔
只有 0.02 格——判据说「分得开」，图上永远是一座山，同一屏自相矛盾。
**教训：凡是「格」这种相对单位，必须在定义处写清它相对于什么。**

### 坑 36：`dist/index.html` 双击打不开，不是 bug 是 CORS
`dist/index.html` 里是 `<script type="module" src="./assets/*.js">`。浏览器对 `file://` 下的
module 脚本走 CORS 检查，而 `file://` 是 opaque origin，于是**双击只会白屏**（实测 `cards=0`、
`links=0`、背景色为空）。同一个文件走 `http://` 就完全正常。
解法是 `scripts/share.mjs`：把 JS / CSS / 59 个 KaTeX 字体全部内联成 data URI，
产出 `signal-lab.html`（1.9MB）。页面不再请求任何外部资源，`file://` 下就跑得起来。
**教训：分享路径必须实测，不能假设「build 出来就能双击」。**

### 坑 37：`String.replace` 传字符串会把 `$` 当特殊模式
`html.replace(tag, `<script>${js}</script>`)` 里，JS 打包产物中只要出现 `$'`，
它会被解释成「匹配位置之后的整段」，于是整份 HTML 被**再插一遍**——
实测单文件里出现 4 个 `<script>` 标签，浏览器提前闭合脚本，页面正文变成一段乱码 JS。
解法：替换值写成函数 `html.replace(tag, () => \`...\`)`，函数返回值不参与 `$` 模式解析。
**这是拼装大字符串时的通用陷阱，任何 `replace` 注入都要用函数形式。**

### 坑 38：`AudioBuffer` 的采样率有下限，低于它 `createBuffer` 直接抛错
`playSamples` 原来写 `c.createBuffer(1, n, sps)`，把「这段数据自己的采样率」当成 AudioBuffer 的采样率。
Chrome 的 `AudioBuffer` 采样率下限是 **3000Hz**；第 4 课把 fs 拖到 1000 时 `createBuffer` 抛 `NotSupportedError`。
更糟的是调用方 `busy` 没有 `try/finally`，抛错后永久为真 → 按钮永久 disabled，表现成「播不了也停不了」。
**解法**：缓冲一律按 48000 建，再按 `pos = i * sps / 48000` 做线性插值把原始样本铺上去——
音高和时长都不变，只是补上台阶去满足声卡下限。附带补了 `stopAllSamples()` 让视图能「立刻掐断」。
**教训：浏览器 API 的合法取值范围要当约束写进注释；任何「播放中」状态都必须 `try/finally` 复位。**

### 坑 39：加粗用得太密，看起来像排印事故
用户反馈「正文部分字体隔行后自动加粗」。扫描 `lesson01–05.ts` 全部的 `**` 配对，五个文件都 0 处奇数个，
`emphasize()` 也没有 bug——真正的原因是 `.body :global(strong)` 带 `background: var(--a1-12)` + `padding: 1px 4px`，
每个加粗都是一个青色色块，一段里出现三四次就像排版坏了。
**解法**：样式改成「字重 600 + 提亮 + 一道 inset 下划线」（`box-shadow: inset 0 -1px 0 0 rgba(77,210,255,0.42)`），
不占水平空间也不切出方块；同时把文案里的加粗收紧到「一屏只标一两个真正的重点」。
**教训：强调手段的强度要配得上内容密度；色块级别的强调，一段最多出现一次。**

### 坑 40：「谱的宽度」画成常数，图上「贴上」的位置就和定理对不上
`SampleComb` 第一版给每份谱固定底宽 `BANDWIDTH = 2.6` 的三角形，于是黄色贴近青色发生在
`fs = 2·f_max + 2.6`，而定理说 `fs = 2·f_max`——图和公式差一截，学生会以为自己算错。
**解法**：谱的底宽直接取 `half = f_max`（这块图形代表「信号占用的频带」，不是随手画的装饰），
`gap = fs − 2·f_max` 归零的位置就是「贴上」的位置，图和不等式变成同一条线。
**教训：示意图里任何几何量，要么等于它代表的物理量，要么必须在图上明说是示意。**

### 坑 41：`freqz` 的群延迟在相位 ±π 跳变处会炸出假尖峰
低通 `freqz(b, a, 512)` 的 `groupDelay` 末尾出现 `-255.4` / `-510.9`，最小值 `-511`。
根因是对 `atan2` 的输出做单点差分：相位在 `±π` 处绕一圈，被当成巨大导数。
**解法**（`freqz` 与 `freqzFromPZ` 两处都改）：先把相位卷回成连续曲线（`|d| > π` 就 ∓2π），
再用**加宽窗** `lo = max(0, i-2)` / `hi = min(points-1, i+2)` 求导；
幅度真为 0 的点（`mag[i] < magMax * 1e-6`）把 groupDelay 标 `NaN` 让画图断线。
**教训：凡是「某个量的导数」，先检查那个量有没有跳变；阈值要按实测量级定，1e-9 挡不住 4e-8。**

### 坑 42：正文里写 `e^{jωt}` 会原样印出花括号
`Block.text` 走的是 `emphasize()` 的极简标记，原来只认 `**加粗**`。
教案里写复指数难免要写 `e^{jωt}`，结果花括号和脱字符直接印在正文里，像没渲染完的公式。
**解法**：`emphasize()` 再认两条：`^{…}` → `<sup>`、`_{…}` → `<sub>`（先转义 HTML 再替换，不留注入口子）；
配套 CSS 把 `sup/sub` 的 `line-height` 压成 0、`font-size` 0.72em，否则默认样式会顶开段落的行高。
自绘 canvas 里的说明文字（`RootPointer` 的 `.cap` / `.aside`）要直接写 `<sup>`，那里不过 `emphasize()`。
**教训：凡是「自己发明的小标记语言」，必须把用户会自然写出的写法（数学上下标）算进去。**

### 坑 43：自绘 canvas 的高度不够，最后一行字被切
`BodeTone` 的 `H = 352`、`PZLink` 的 `WIDE_H = 300` 都出现横轴标题被切掉半行。
根因：标题画在 `fy1 + 22`，而 10.5px 的字从 `textBaseline='top'` 往下还要占约 11px，
`fy1` 已经接近画布底边。
**解法**：`H` 改成 372、`WIDE_H` 改成 322，并在常量旁注释「横轴刻度在 +7、标题在 +22，所以底部要留 44px」。
同一轮还修了 `Plot` 的 `yLabel`：`pad.t` 小于 16 时按 `pad.t - 5` 画会跑出画布上沿，改成 `Math.max(11, pad.t - 5)`。
**教训：自绘 canvas 里，「文字占的空间」要按 baseline + 字高一起算，不能只算基线位置。**

### 坑 44：演示图的默认值必须挑「差异最明显的那一档」
`PhaseMatter` 初值 `fc = 900` 时粉线（真实相位）与紫线（相位清零）几乎重合——截止频率高于方波大部分谐波，
相位只把整段挪一点点，学生看不出这一屏在讲什么。改成 `fc = 300` 后粉线边缘明显更斜、过冲更大，紫线则完全对称。
**教训：凡是「A 与 B 的差异」的演示，初值要选在差异最大处，不能选在「参数看起来最典型」处。**

### 坑 45：窄屏上下排版时，两块之间的间距必须按「两行文字」算
`FibBinet` 与 `PoleSeq` 都是「宽屏左右并排、窄屏上下排」。窄屏时上面那块的图注画在 `zH − 12`、
下面那块的标题画在 `tailY0 − 8`，`tailY0 = zH + 12` 时两行间距只有 4px，实测直接叠成一片
（图上出现「两个根都在实轴上——所以斐波那契不振荡」压着「圆内那个根每步的贡献」）。
**解法**：`H_NARROW` 从 330 加到 360、`tailY0` 从 `zH + 12` 改到 `zH + 26`；
`PoleSeq` 同理把 320 加到 420、`ty0` 从 190 改到 214，并把「单位圆」这行在窄屏改成收进圆内左下角画。
**教训：上下排版的间距不能用「看起来够」估，要按上一块最后一行的 baseline + 字高 + 下一块第一行的 baseline 一起算。**

### 坑 46：窄屏的 `窄` 要按「宽度 < 560」判，而不是按容器满不满
`FibBinet` / `PoleSeq` / `RootPointer` / `Spinner` / `AcPhase` 都用 `const narrow = cssW < 560`，
而 CSS 的断点是 720/900。这两个数字不必一致——CSS 管的是「正文和图谁在上面」，
canvas 里的 `narrow` 管的是「圆和波形并排还是上下」。但**必须都往 draw() 里读 `cssW`**：
`ResizeObserver` 给的 `host.clientWidth` 在窄屏下才是真实可用宽度，模块级的 `VIEW_W` 永远不对。

### 坑 47：纵轴上限取「最大值 ×1.08」会让刻度变成 1.1 / 0.4 / −0.4
`FeedbackBox` 的 `yBound = max|seq| * 1.08` 在 `a = 0.82` 时给出 1.08，`yTicks=3` 于是刻度是
`1.1 / 0.4 / −0.4 / −1.1`——数字本身没错，但读不出规律，还容易被误读成「这里有个 1.1 的峰」。
**解法**：上限取成「好读的数」——`1/2/3/4/6/8 × 10ⁿ` 里第一个大于等于最大值的，
同时把 `yTicks` 降到 2，刻度就变成 `1.0 / 0.0 / −1.0`。柱顶正好压在刻度上，
`Plot` 自己还会再把 y 范围外扩 6%，所以不会裁。
**教训：刻度的价值在于「一眼读出量级」，自动缩放的上下限也要服从这个目标。**


### 坑 51：讲「两条曲线的差别」时，窗口必须窄到差别能显形
`PhaseMatter` 原来按四个完整周期画方波，真实相位与相位清零两条线的差别只有几十个采样点宽，
摊到四周期后不到一格宽的十分之一，学生只会觉得「这两条不是一样吗」。
**解法**：真的把数组切片（`slice(x)` 返回 `{xs, ys}`），只画边沿前后各 80 点，横轴单位改成「离边沿多少个采样点」。
**注意：只把 `xMin`/`xMax` 设小是不行的——`Plot` 不裁剪，传进去的点会画到画布外面。**

### 坑 52：因果性的判据要拿「平台」当基准，不能拿 1
低通会把方波边沿前的平台压到 0.92 左右（`plateauDrop` 一节就是量这个的）。
如果按「偏离 1 超过 3%」找起振点，会在离边沿很远的地方就误判。
**解法**：先取边沿前 41 点（`edge-100 … edge-60`）的平均当基准，再往回找第一个偏离超过 3% 的点。
量出来：fc=300 时紫线提前 17 点（2.13 ms），粉线在所有参数下都是 0 点——**它从不提前，这就是因果性。**

### 坑 53：marker 的 y 必须落在它标记的那条曲线上
`PhaseMatter` 的「紫线从这里就开始动了」第一版把 `y` 写死成 `0.12`，标记点孤零零悬在曲线外面。
第二版改成 `src[edge]`（方波刚掉下去那一点，值约 −1），又掉到轴上去了。
**解法**：`y: out.b[edge - probe.leadZero]`——直接读那条曲线在同一个 x 上的值。
灰线那条「方波在这一刻掉下去」用 `y: 1.06` 是**刻度值**（标在顶部），与曲线无关，这种要单独判断。

### 坑 57：正文里的行内标记有三种，`emphasize()` 必须全都认
教案是我们自己写的 TS 字符串，写的时候会自然用上三种肌肉记忆：
`**加粗**`、`e^{st}`（上下标）、`` `H(s)` ``（行内代码）。
`emphasize()` 只认前两种时，第三种的反引号会原样印在正文里——
中文段落里冒出一个反引号格外扎眼，读者会当成排版事故。
**解法**：HTML 转义之后再加一条 `` .replace(/`([^`]+)`/g, '<code>$1</code>') ``，
配上 `code` 的等宽字体 + 极淡主色底（不是「这是代码块」的强色块，只是「这是一个符号」）。
顺序放在最后，于是反引号里写的 `^{}` 也能一起渲染。
**顺带**：`takeaways` 卡片当时还是 `{t}` 裸插值，`e^{st}` 的花括号会印在总结卡上——改成 `{@html emphasize(t)}`。

### 坑 54：演示振荡的动态图，窗口至少要装下 3 个周期
`SPlane` 初值 σ=−4.5、ω=9，时间窗按 `6.2/omega` 算——只剩不到一个周期，学生看到的是一条单调下坡，
根本看不出「它在振荡」，而这一屏的全部论点就是「实部管包络、虚部管振荡」。
**解法**：`byWave = 18 / omega`（≈3 个周期），初值改成 σ=−1.2、ω=12——包络明显在收，同时看得见三四个来回。
判断标准不是「参数看起来典型」，而是「这一屏想让人看见的东西，在默认状态下是否一眼可见」。

### 坑 55：纵轴上限要对齐到「好读的格子」
`ZetaOmega` 原来给 `yMax = max(1.12, peak*1.08)`，ζ=0.35 时刻度变成 1.41 / 0.92 / 0.42——
数字没错，但读不出规律，学生也没法在两个 ζ 之间用眼睛比高低。
**解法**：`niceAxis(lo0, hi0, ticks)`——把步长吸到 1/2/2.5/5×10ⁿ，上下界各自向外取整。
改完刻度是 1.25 / 0.75 / 0.25 这类，柱顶压线也不浪费空间。
（第 7 课 `FeedbackBox` 犯的是同一个错，那里的解法是取 1/2/3/4/6/8×10ⁿ——**同一条原则，两种允许的步长集**。）

### 坑 56：刻度被图形盖住时，让「数字」但保留「短线」
`SPlane` 的极点外圈会随拖动走到任意高度，正好压住 y 轴刻度「10」——数字被圆切成半截，看着像渲染坏了。
但直接把刻度删掉，轴上就没有那个位置的记号了。
**解法**：先画一小段刻度短线（`cx-1 → cx-7`），再按 `Math.abs(py - polePy) < 16` 决定这个数字要不要画。
**少一个数字不影响读数，被盖住半截的字才像 bug。**

---

## 分享给别人：三条路，按场景选

| 场景 | 做法 | 代价 |
|---|---|---|
| **随手发给同学 / 微信 / 邮件** | 发 `signal-lab.html` 单文件（1.9MB） | 对方双击即开，无需任何环境 |
| **同一 WiFi 下手机看** | `vite preview --port 4173 --host 0.0.0.0`，对方开 `http://<本机IP>:4173` | 本机 IP 会变；电脑关机就没了 |
| **长期公开** | 把 `dist/` 传到任意静态托管（GitHub Pages / Vercel / Cloudflare Pages / 学校服务器） | 需要账号；`base: './'` 已配好，子路径也能用 |

**为什么推荐单文件：** dev server 是后台进程，宿主会话一结束就被带走（退出码 `0x40010004`），
每次都得手动重启——它只适合自己开发时看。单文件没有这个依赖，也不受 IP 变化影响。

**单文件的两个限制：** ① 1.9MB 对邮件附件尚可，微信传文件也行，但不能再压（字体已是最小集）；
② 它是构建快照，改了内容要重跑 `node scripts/share.mjs`。

**局域网那条路要注意：** `vite.config.ts` 里 `server.host` 是 `'127.0.0.1'`，只监听本机回环，
所以别人连不上——必须用 `--host 0.0.0.0` 覆盖（`npm run dev` 默认不带这个参数）。

---

## 自己怎么打开：三个入口，都不怕关机

之前的痛点是 `npm run dev`：dev server 带文件监听 + esbuild 子进程，宿主会话一结束就被系统带走
（退出码 `0x40010004`），于是**每次开机网页都打不开**。现在改成一个只读 `dist/` 的静态服务器
（`scripts/serve.mjs`，零依赖、没有 watcher、没有子进程），再配三层入口：

| 入口 | 怎么用 | 说明 |
|---|---|---|
| **开机自启 + 书签** | 开机后直接开 `http://127.0.0.1:5173` | 注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 里名为 `SignalLab` 的值，跑 `wscript.exe scripts\start-hidden.vbs`（隐藏窗口、不弹浏览器） |
| **桌面快捷方式** | 双击桌面「信号实验室」 | 指向 `scripts\open.vbs`：没在跑就起服务并打开浏览器，已经在跑就只打开浏览器 |
| **两个都能用时** | 直接双击 `signal-lab.html` | 单文件，什么都不用装 |

`scripts/serve.mjs` 的两个关键行为：

1. **不重复起第二份。** 启动前先探一下 5173，应答的是我们自己的页面就只打印地址、不再监听。
   这条是必需的：开机自启和手动双击几乎同时发生时，端口顺延到 5174 会让书签里的 5173 打不开。
2. **抢端口抢输了也认。** `listen()` 收到 `EADDRINUSE` 时再探一次，如果占着的是我们自己，
   就返回 `{ port, existing: true }` 让主流程收工，而不是继续往后找端口。

改了内容要重新构建：双击 `scripts\build.cmd`（里面已经处理好 esbuild 临时目录和 `dist/index.html` 的产检），
或跑 `打开信号实验室.cmd`（没有 `dist/` 时会自动先构建一次）。

### 坑 48：`.cmd` 必须 UTF-8 无 BOM + CRLF + 首行 `chcp 65001`

三个条件缺一不可：

| 尝试 | 结果 |
|---|---|
| UTF-8 无 BOM + **LF** | cmd 逐行错位，报 `'----' is not recognized as an internal or external command` |
| **GBK** + CRLF | 能跑，但控制台中文全是乱码 |
| **UTF-8 无 BOM + CRLF + 首行 `chcp 65001 > nul`** | ✅ 正确 |

普通的 write 工具满足不了，所以留了 `scripts/write_cmds.py` 专门生成这两个 `.cmd`（改文案后跑它重写）。

### 坑 49：`.vbs` 必须 ASCII-only

`cscript` 拒绝带 BOM 的 UTF-8（报 `无效字符`），无 BOM 的 UTF-8 又按 ANSI 解码（中文注释变乱码后连解析都过不去）。
所以 `scripts/start-hidden.vbs` 和 `scripts/open.vbs` 里的注释全用英文，中文只出现在快捷方式名里。

### 坑 50：桌面上新建的 `.lnk` 会自己消失（不是代码问题）
用 `WScript.Shell.CreateShortcut` 直接创建 `信号实验室.lnk` / `SignalLab.lnk` 都会在 1–5 秒内消失，
但 `T1_wscript_open.lnk`、指向 notepad 的 `信号实验室-打开.lnk` 能活下来——排除了「文件夹保护」和「中文名」两个猜测，
未定位确切原因（疑似桌面被某个第三方工具监视）。**有效绕法**：先用 ASCII 名创建，再 `Rename-Item` 改名，改名后能长期存活。

### 环境备忘

- 系统 PATH 里**没有** `node`，只有 DSH 自带的运行时。所以所有启动脚本都自己找 node：
  先试 `%ProgramFiles%\nodejs\`，再**枚举** `%USERPROFILE%\.dsh\dsh-runtimes\*\dependencies\node\bin\node.exe`。
  别写死 `dsh-primary-runtime`——DSH 升级改名后启动会静默失效。
- 查当前是否有服务在跑：`Get-NetTCPConnection -LocalPort 5173 -State Listen`。
- 想彻底关掉开机自启：删掉注册表 Run 键里的 `SignalLab` 值即可，桌面快捷方式仍然可用。

---

## 待办：下一步优先级

1. **钱学森《工程控制论》前半部分** —— 用户要求先读、汇报逻辑与流程，再决定要不要据此调第 8 课的内容。目前**受阻**：本机 `web_search` 报 `DeepSeek search has no API key for "DEEPSEEK_API_KEY"`、`web_fetch` 报 `TypeError: fetch failed`（无外网）。已请用户把 PDF 放进工作区根目录，收到后再读。**不编造读后笔记。**
2. **声音 A/B 对比组件** —— 第 2、3、4、6 课都在各自视图里写了播放逻辑，应该抽成 `src/lib/ui/` 的通用组件。
3. **首页进度刷新** —— 目前换课后 `App.svelte` 会重新读 localStorage，但首页如果一直开着不会自己更新。够用，暂不修。
4. **代码分割** —— 打包产物 671kB（gzip 238kB）已触发 Vite 的 chunk 警告。按课做 `import()` 懒加载可以砍掉首屏一半体积。

## 已知但不打算修

- `[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: esbuild@0.25.12`：平台二进制自带 `esbuild.exe`，不影响构建。
- `package.json` 里的 `pnpm.onlyBuiltDependencies` 字段：pnpm 11 已不读，但留着无害。
- vitest 跑不了：esbuild 的服务模式依赖命名管道。用 `tests/native-check.mjs` 代替。
