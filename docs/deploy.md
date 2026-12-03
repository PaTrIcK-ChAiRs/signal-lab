# 把它放到公网上

这份站是**纯静态**的：`dist/` 里只有 html、js、css、59 个 KaTeX 字体文件，没有后端、没有数据库、没有第三方 CDN 依赖。所以「变成公共网站」= 把 `dist/` 里的 62 个文件原样放到一个能公网访问的目录里，其余都是托管商的事。

三件已经替你做好的事，让部署少踩坑：
1. `vite.config.ts` 里 `base: './'`——产物用相对路径，放在根目录、子目录（如 `user.github.io/repo/`）都能跑，不用改配置。
2. 路由是 **hash 路由**（`#/lesson/dft/3`），没有真文件路径，所以**不需要 404 rewrite 规则**，任何静态托管都不会白屏。
3. 所有资源自托管（字体、KaTeX 都在包里），不请求 Google Fonts 之类，国内打开不会卡在外部域名上。

首屏约 1.8 MB（其中字体按需加载），任何免费额度都够用。

---

## 一、先选路线

| 路线 | 费用 | 默认域名 | 国内速度 | 备案 | 上手 |
|---|---|---|---|---|---|
| **Cloudflare Pages** | 免费 | `xxx.pages.dev` | 一般（境外节点，偶有抖动） | 不需要 | 5 分钟 |
| **GitHub Pages** | 免费 | `user.github.io/repo` | 一般偏慢 | 不需要 | 10 分钟（要建仓库） |
| **腾讯云 EdgeOne Pages** | 免费档 | `xxx.edgeone.app` | 好（有香港/境外加速） | 默认子域不需要，绑自己域名要 | 10 分钟 |
| **阿里云 OSS + CDN** | 几块钱/月 | `bucket.oss-cn-*.aliyuncs.com` | 最好 | 绑大陆域名必须 | 30 分钟 |
| Vercel | 免费 | `xxx.vercel.app` | 国内基本打不开 | 不需要 | 5 分钟（不推荐） |

**推荐顺序**：
- 只想发个链接给同学/老师看 → **Cloudflare Pages**（最快，免备案）。
- 想顺便把代码开源、以后接受 PR → **GitHub Pages**。
- 想让国内同学秒开、并且愿意买域名做备案 → **EdgeOne Pages 或阿里云 OSS**。

> 备案这件事只有一条硬规则：**域名解析到中国大陆的服务器/IP，就必须 ICP 备案**。用托管商给的默认子域（`*.pages.dev`、`*.edgeone.app`）走的是境外或香港节点，不需要备案；一旦绑自己的 `xxx.com` 且想用大陆节点，就要备案（个人备案约 1–3 周，免费）。

---

## 二、Cloudflare Pages（最省事）

1. 注册 Cloudflare（免费），左侧 **Workers & Pages → Create → Pages → Connect to Git**。
2. 先把代码推到 GitHub/GitLab（见下节「先把仓库建好」），选中仓库。
3. 构建设置：
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node 版本：环境变量 `NODE_VERSION=22`
4. 点 Deploy。之后每次 `git push` 自动重新发布，PR 还会给预览链接。
5. 想换域名：Pages → Custom domains → 输入域名，按提示加 CNAME。证书自动签。

不想连 Git 也行：`npm run build` 后把 `dist/` 拖进 **Direct Upload**，得到同样的站点，只是以后要手动重传。

## 三、GitHub Pages（顺便开源）

仓库里已经放好 `.github/workflows/deploy.yml`，推上去就能自动发布。

1. 新建 GitHub 仓库（public 或 private 都行，Pages 对 private 需要 Pro；public 免费）。
2. 本地：
   ```bash
   git init
   git add .
   git commit -m "signal lab: 8 lessons"
   git branch -M main
   git remote add origin https://github.com/<你>/<repo>.git
   git push -u origin main
   ```
3. 仓库 **Settings → Pages → Build and deployment → Source: GitHub Actions**。
4. 等 Actions 跑完，地址是 `https://<你>.github.io/<repo>/`。
   - 因为 `base: './'`，项目页的子路径直接可用，**不要**改成 `/repo/`。
   - 用自定义域名时，Settings → Pages → Custom domain，并在 DNS 加 CNAME 到 `<你>.github.io`。

## 四、EdgeOne Pages / 阿里云 OSS（国内快）

**EdgeOne Pages**：控制台 → Pages → 新建项目 → 关联 Git 仓库，构建命令 `npm run build`，输出目录 `dist`，Node 22。默认给 `*.edgeone.app`。要绑自己域名并享受大陆加速，按提示做备案与 CNAME。

### 阿里云 OSS

先把最大的坑说在前面：**用 Bucket 的默认域名访问 HTML，浏览器会直接下载而不是打开**（OSS 给 HTML 加了 `Content-Disposition: attachment`）。所以 OSS 当网站用，必须绑一个自己的域名——这一步绕不过去，也让「顺手试试」变成了「先买个域名」。

两条路线，差别只在 Bucket 放哪个地域。

**路线 A：香港 / 新加坡 Bucket——免备案，半小时能上线**

1. 开通 OSS → 建 Bucket：地域选**中国香港**，读写权限「公共读」；建完在 Bucket 概览里确认「阻止公共访问」是关闭的。
2. 基础设置 → **静态页面**：默认首页 `index.html`，默认 404 页可留空或传一个 `error.html`（子目录首页规则保持默认「Redirect」即可，本站是 hash 路由，不依赖服务器重写）。
3. 上传 `dist/` 里的**内容**（不是把 dist 这个文件夹整个传上去）：
   ```bash
   ossutil cp -r dist/ oss://signal-lab/ --update
   ```
4. 绑域名：Bucket → 域名管理 → 绑定域名，填 `dsp.你的域名.com`，按提示到 DNS 加一条 CNAME 指向该 Bucket 的外网 Endpoint（`oss-cn-hongkong.aliyuncs.com`）。
5. 开 HTTPS：同一页传证书（阿里云有免费 DV 证书，也可以在 Cloudflare 那边签好了再传上来）。
6. 缓存头：`assets/*` 文件名带 hash → `Cache-Control: max-age=31536000, immutable`；`index.html` → `no-cache`。
7. 更新站点就是再跑一次第 3 步（`--update` 只传变化的文件）。

费用按量计：几十 MB 的站，存储费是零头，真正花钱的是流量。香港节点的大陆访问延迟大约 30–80 ms，比大陆节点慢一点，但比免费档的 Cloudflare 稳。

**路线 B：大陆 Bucket + CDN——要备案，前后 1–3 周**

1. **先解决备案资格**。ICP 备案必须挂在阿里云**中国内地**的服务器上，**OSS 和 CDN 本身不提供备案服务码**。最便宜的办法是买一台轻量应用服务器（包年包月、时长 ≥3 个月），备案时能拿到 5 个服务码；ECS 也行（包年包月 ≥3 个月 + 公网带宽，同样 5 个）。其他的：云虚拟主机 5 个、万小智 AI 建站 1–3 个、函数计算套餐包（订单 ≥100 元且包月 ≥3 月）1 个。注意免费试用的 ECS **不满足**备案要求，按量付费的也要先转包年包月。
2. 域名先在阿里云做实名认证，**满 3 天后**才能提交备案。备案控制台填主体信息 + 网站信息（个人站名字取朴素一点，别带「中国」「国家」「平台」这类词）→ 人脸核验 → 等管局审核（官方口径 20 个工作日，实际通常 1–2 周）。
3. 备案通过后，**网页底部要挂备案号并链接到 `beian.miit.gov.cn`**——这是硬性要求，抽查会看。
4. 建大陆地域的 Bucket（如 `oss-cn-hangzhou`），静态网站托管与路线 A 第 2–3 步相同，再绑定这个已备案的域名。
5. 想更快就接 CDN：CDN 域名 → 源站类型选「OSS 域名」→ 回源到 Bucket。**注意**：源站在阿里云时，用于回源的域名要在阿里云做「新增接入」，否则回源会被阻断。
6. 上线 30 日内做公安备案（`beian.mps.gov.cn`），个人小站通常线上填表即可。

**选哪条**：只给同学、朋友看，走 A，当天就有地址；要国内秒开、给学校或公开场合用，走 B。两条路线都不用改代码——hash 路由（`#/lesson/...`）压根不经过服务器，不需要配 404 重写。

---

## 五、发布前检查清单

- [ ] `npm run build` 通过，`dist/` 里 `index.html` 引用的是 `./assets/...`（相对路径）。
- [ ] `public/favicon.svg`、`public/og.png` 在产物里（`dist/favicon.svg`、`dist/og.png`）。
- [ ] 把 `index.html` 里 `og:image` / `twitter:image` 从 `./og.png` 改成 `https://你的域名/og.png`——**分享卡片必须是绝对地址**，微信/Twitter 才抓得到。
- [ ] 手机开一眼：560px 以下图会上下排，正文没有横向滚动。
- [ ] 点一屏带声音的（第 3 课「听」），确认浏览器需要一次点击才出声——这是浏览器的自动播放策略，不是 bug。
- [ ] 直接打开 `https://域名/#/lesson/laplace/9` 这种深链接，确认不白屏（hash 路由应天然支持）。
- [ ] 打开 DevTools → Network，确认没有对 `fonts.googleapis.com`、`cdn.jsdelivr.net` 的请求。
- [ ] 想统计访问量：Cloudflare Web Analytics 或 Umami，一行 script，不种 cookie，不用改代码。

## 六、成本与维护

- 免费额度足够：1.8 MB × 每月几千次访问 ≈ 几 GB，各家免费档都在 100 GB 量级。
- 更新流程：改 `src/` → `git push` → 托管商自动构建（GH Pages 走 workflow，CF/EdgeOne 走 Git 集成）。
- 发单文件版仍是 `npm run share`，产物 `signal-lab.html` 适合微信直接发；**公网站点不要用它**——它把 2 MB 全塞进一个 html，首屏比 dist 慢，也不利于缓存。

## 七、几个别做的事

- 别把 `scripts/serve.mjs` 暴露到公网——它是本地开发用的静态服务器，没有并发、没有缓存头、没有 TLS。
- 别提交 `node_modules/`、`dist/`、`.tmp-esbuild/`、`preview/`（`.gitignore` 已写好）。
- 别为了「看起来专业」加登录、评论、后端——这个站的卖点是打开就能拖，多一层登录就少一半人。
- 别换掉 hash 路由去做「漂亮的 /lesson/dft」路径：那需要每台托管商都配 SPA fallback，换来的只是 URL 好看一点。

---

## 附：本机首次发布的三条命令

```bash
# 1. 构建（本机 node 不在 PATH 时用绝对路径，见 docs/notes.md）
npm run build

# 2. 建仓库并推上去（GitHub Pages / Cloudflare Pages / EdgeOne 都从这步开始）
git init && git add . && git commit -m "signal lab: first public build"
git branch -M main
git remote add origin https://github.com/<你>/<repo>.git
git push -u origin main

# 3. 打开托管商控制台，按上面第三节（Pages）或第四节（EdgeOne）点几下
```
