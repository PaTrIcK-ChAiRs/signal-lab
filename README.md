# 信号实验室 · Signal Lab

一个纯前端的交互式 DSP 学习站。把《信号与系统》《数字信号处理》里看不见的概念，变成可以拧、可以听、可以拖的实验台。

**在线访问**：<https://patrick-chairs.github.io/signal-lab/>

## 这是什么

8 课，一条主线：复指数 → 傅里叶 → 卷积 → 采样 → DFT/窗 → 滤波器 → z 变换 → 拉普拉斯。

每课都有历史钩子、日常类比、数学推导和一个能拖的旋钮。改一个参数，立刻看到波形怎么变、听到声音怎么变。

面向电子 / 通信 / 自动化专业本科生：能接受公式，但被公式卡住。

## 本地运行

需要 Node.js 20+ 和 pnpm。

```bash
pnpm install
pnpm dev        # 开发服务器，http://127.0.0.1:5173
pnpm build      # 构建到 dist/
pnpm serve      # 用自带的静态服务器打开 dist/
pnpm check      # TypeScript / Svelte 类型检查
pnpm test       # 单元测试
```

## 打包成单文件

```bash
pnpm share
```

产出 `signal-lab.html`：JS、CSS、59 个 KaTeX 字体和二维码图片全部内联成 data URI，双击即开，不需要服务器。适合直接发给别人。

## 目录结构

```
src/
  lib/
    core/       FFT、滤波器、序列工具等自研内核
    ui/         Canvas 图表基座（Plot、坐标轴、系列绘制）
    views/      22 个交互视图 + 首页、术语表、作者的话
    lesson/     8 课正文（一课一个 TS 文件）+ 术语表数据
  App.svelte    路由与全局导航
scripts/
  serve.mjs     零依赖静态服务器
  share.mjs     单文件打包
  cdp.mjs       用 Chrome DevTools Protocol 截图 / 取数（视觉验证用）
docs/
  blueprint.md      项目定位、受众、课程地图
  content-review.md 8 课文字内容审读与优化建议
  style-guide.md    文案写作规范
  deploy.md         部署路线（GitHub Pages / Cloudflare / 阿里云）
```

## 技术栈

生产依赖只有 `svelte` 和 `katex`。图表基座、FFT、滤波器全部自研——为了可控，也为了护城河。

零后端：没有账号、没有云同步，进度存在 localStorage。构建产物是纯静态文件，任何静态托管都能放。

路由是 hash 路由（`#/lesson/dft/3`），所以部署时不需要配 404 重写。

## 部署

见 [docs/deploy.md](docs/deploy.md)。仓库已带 GitHub Pages 的 workflow（`.github/workflows/deploy.yml`）：推到 `main` 就自动构建发布。

## 许可

内容与代码版权归作者所有。
