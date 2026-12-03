/**
 * 把 dist/ 打成一个「双击就能开」的单文件 HTML：signal-lab.html
 *
 * 为什么需要它：
 *   dist/index.html 里是 <script type="module" src="./assets/*.js">。
 *   浏览器对 file:// 下的 module 脚本走 CORS 检查，而 file:// 是 opaque origin，
 *   于是双击打开只会白屏（实测 cards=0、links=0、背景色为空）。
 *   把 JS / CSS / 字体全部内联进 HTML 之后，页面不再请求任何外部资源，
 *   file:// 下就能正常跑——这是唯一不依赖任何服务器进程的分享方式。
 *
 * 字体为什么要转 base64：
 *   CSS 里有 60 个 url(KaTeX_*.woff2)。file:// 下加载字体同样被 CORS 挡，
 *   公式会退化成系统字体、上下标全乱。内联后体积约 2MB，可接受。
 *
 * 用法：node scripts/share.mjs
 * 产物：signal-lab.html（放在仓库根，方便直接拖进微信/邮件）
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const assets = join(dist, 'assets');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('找不到 dist/index.html，先跑一次 npm run build');
  process.exit(1);
}

const MIME = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

/** 读一个资源文件并转成 data URI；找不到就返回 null，让调用方决定怎么退化。 */
function dataUri(file) {
  if (!existsSync(file)) return null;
  const ext = file.slice(file.lastIndexOf('.'));
  const mime = MIME[ext];
  if (!mime) return null;
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`;
}

let html = readFileSync(join(dist, 'index.html'), 'utf8');

// ---- 1. 内联 CSS ----
const cssLink = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/);
if (!cssLink) {
  console.error('index.html 里找不到 stylesheet link');
  process.exit(1);
}
const cssFile = join(dist, cssLink[1].replace(/^\.\//, ''));
let css = readFileSync(cssFile, 'utf8');
const cssBefore = css; // 留一份：下面会被 data URI 替换掉，最后统计时要靠它

// CSS 里的字体路径是相对 assets/ 的，所以要按 css 所在目录解析
const cssDir = join(cssFile, '..');
let inlinedFonts = 0;
let missingFonts = 0;
css = css.replace(/url\((['"]?)([^'")]+)\1\)/g, (whole, _q, ref) => {
  if (ref.startsWith('data:')) return whole;
  // 兼容 ./x、x、../x
  const file = resolve(cssDir, ref);
  const uri = dataUri(file);
  if (!uri) {
    missingFonts++;
    return whole;
  }
  inlinedFonts++;
  return `url(${uri})`;
});

// ---- 2. 内联 JS ----
const scriptTag = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/);
if (!scriptTag) {
  console.error('index.html 里找不到 script src');
  process.exit(1);
}
const jsFile = join(dist, scriptTag[1].replace(/^\.\//, ''));
let js = readFileSync(jsFile, 'utf8');

/*
 * 内联进 <script> 之前必须挡住 </script。
 * 打包产物里出现这个序列的概率极低，但只要出现一次，HTML 解析器就会在那里
 * 提前闭合脚本，后半截变成页面上的乱码文字。用 <\/script 等价转义。
 */
js = js.replace(/<\/script/gi, '<\\/script');

// ---- 2.5 内联「作者的话」里的三张图 ----
/*
 * 支付码和群二维码是 <img src="./xxx"> 编译进 JS 的字面量，
 * 不内联的话单文件版打开就是三个裂图。三张共约 0.5 MB，值得换「双击就能看」。
 */
let inlinedImages = 0;
for (const name of ['alipay.jpg', 'wechat-pay.png', 'qq-group.jpg']) {
  const uri = dataUri(join(dist, name));
  if (!uri) continue;
  const before = js;
  js = js.split(`"./${name}"`).join(`"${uri}"`);
  if (js !== before) inlinedImages++;
}

// ---- 3. 拼装 ----
/*
 * 这里必须用「函数形式的 replace」而不是直接给字符串。
 * 字符串替换里 $'、$&、$`、$1 都有特殊含义：打包后的 JS 里到处是 $，
 * 一旦命中 $' 就会把匹配位置之后的整段 HTML 再插一遍——
 * 实测就是因此多出三个 <script> 标签，浏览器提前闭合脚本、正文变成乱码。
 */
html = html.replace(cssLink[0], () => `<style>\n${css}\n</style>`);
html = html.replace(
  scriptTag[0],
  () => `<script type="module">\n${js}\n</script>`,
);

// 去掉已经内联后无意义的 crossorigin（留着也不报错，但没必要）
html = html.replace(/ crossorigin/g, '');

const out = join(root, 'signal-lab.html');
writeFileSync(out, html, 'utf8');

const kb = (n) => (n / 1024).toFixed(0);
console.log(`内联字体 ${inlinedFonts} 个${missingFonts ? `，缺失 ${missingFonts} 个` : ''}，图片 ${inlinedImages} 张`);
console.log(`已写出 signal-lab.html（${kb(Buffer.byteLength(html))} kB）`);

// 提醒：assets 里还有没被 CSS 引用的字体（woff/ttf 三件套），
// 它们留着不影响单文件，但会让 dist 看起来比实际需要的大。
const orphan = readdirSync(assets).filter(
  (f) => /\.(woff2?|ttf)$/.test(f) && !cssBefore.includes(f),
);
if (orphan.length) console.log(`（另有 ${orphan.length} 个字体未被引用，未内联）`);
