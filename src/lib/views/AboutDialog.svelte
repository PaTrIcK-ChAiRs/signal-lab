<script lang="ts">
  /**
   * 「作者的话」弹窗：把作者写在 README 里的内容原样搬进来。
   *
   * 只做过病句和标点的整理，观点、例子、语气都不动——这是他自己的话。
   */
  let { open = $bindable(false) } = $props();

  function close() {
    open = false;
  }

  $effect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open = false;
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  });
</script>

{#if open}
  <div class="overlay">
    <button class="scrim" type="button" aria-label="关闭作者的话" onclick={close}></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="about-title">
      <div class="bar">
        <button class="close" type="button" aria-label="关闭" onclick={close}>×</button>
      </div>

      <article class="doc">
        <h2 id="about-title">作者想说的一些话</h2>

        <h3>关于网站</h3>
        <p>
          首先如你所见，这是一个动态可视化的信号学习网站，目的是用更直观的方式，讲解这门抽象但实用的课。
        </p>
        <p>
          其次，目前还在刚上线的阶段，知识讲述大概率有不少问题，主要是「人机味」太重、语言不够简单易懂。
          但我现在的重点是先上线 demo 版，保证它能用，并广泛收集大家的宝贵建议；后期会不断改进，最终让它更好地服务学习。
        </p>

        <h3>为什么做这个奇妙的网站？</h3>
        <p>
          先做一个简单的自我介绍：我既不是 985、211 的学生，也不是双一流院校的学生，
          只是一个非常非常普通的大学里、一个非常非常普通的学生。也正是这个身份，让我意识到自己的学习能力没有名校同学那么强；
          但也正因为这个身份，让我萌生了一个问题——「怎么让像我一样普通的学生理解 DSP（数字信号处理）？」
        </p>
        <p>
          大部分院校的专业课教师很可能只是照着 PPT 照本宣科。即便学生认真听，也很难理解这些变换和计算方式究竟是什么、怎么用、
          为什么这么做、在什么时候用。我发现身边很多同学学这门课，只是为了做对题目拿到分数，对本源的原理和构思毫无理解。
        </p>
        <p>
          回头看一些教材，大部分写得非常详细、非常专业，但有两个巨大的问题：一是缺少直观明了的图画和图表，去具体讲解各类变换以及卷积，
          导致教材信息量很大，学起来却很迷惑；二是过于注重详细的数学推导，缺少简单生动的文字讲解，对基础薄弱的读者自学非常不友好。
        </p>
        <p>
          同时我也看一些 B 站的讲解，他们讲得非常有意思，比如 3B1b、漫士沉思录。我非常喜欢他们用可视化的方式讲解这些「深奥」的数学和技术知识，
          他们在 B 站也广受好评。于是我从中获得灵感：能不能用一种更自由的方式，让学习者自己操控这些可视化的动态视图，
          更自由、更容易地发挥主观能动性去学习？于是，我开始借助 AI，做了这个东西。
        </p>

        <h3>为什么是 DSP？</h3>
        <p>
          仅从「数字信号处理」这个专业科目的名称来看，它是电子信息类专业的一门必修专业课。但它也是一把神奇的钥匙，能帮你撬开别的领域的大门，
          比如音乐、自动化控制等。所以，除了看懂、理解原理、帮助理解这门课以外，我也希望你能拿它做一些更有意思的事，比如玩玩音乐……
        </p>
        <p>
          同时，如果你愿意继续深入学习拉普拉斯变换的内容，也能很容易入门控制工程。也建议你读一读钱学森先生的《工程控制论》，会受益匪浅。
          （严格说，拉普拉斯变换并没有在 DSP 领域里详细展开。）
        </p>
        <p>
          那怎么用一段简单的话介绍这门课？拿听音乐来解释最清楚。假如你是一位钢琴家，琴键从左到右音调逐渐升高，弹下一个音符，观众听到声音，
          这就是信号的传递。你弹奏一串音符，在外行听来只是一阵响声；但在内行看来，要对这首曲子做各种分析，就得拆开它的和声——
          哪些音符构成了这支乐曲，它们分别在什么时候弹下、弹得多响。换到 DSP 里，这就是各种变换被发明、被应用的原因：听音乐时，
          我们看到的是各个音高构成的频谱；放在信息领域，我们看的是各个频率的信号构成的频谱，而得到这个频谱的过程，就是各种不同的变换。
          不同的变换解决不同的具体问题，各有各的特点。同时，如何把钢琴家的演奏录下来，这就涉及采样；如何对录音做后期修整（混音），
          这就涉及频率响应和滤波。在信号世界里，工程师也要对信号做同样的一些调整。以上只是用非常简单的比喻，帮你了解 DSP 到底是什么，
          也算解释了为什么选 DSP 作为这个网站的主题。当然，更深刻的内容还需要你不断学习了解。
        </p>

        <h3>我可以学习这个网站吗？</h3>
        <p>
          首先，无论怎么说，只要你愿意，怎么学都可以——哪怕你是小学生甚至幼儿园小朋友，只要觉得这个网站能给你带来启发和乐趣，
          想怎么用就怎么用（当然，别把它黑了就行）。
        </p>
        <p>
          其次，我认为这个网站更适合基础还没那么深厚的大学本科生，以及感兴趣的 DIY 爱好者。无论你是否是电子信息类专业，
          只要你有高数和复变的基础，我相信都足够你学到一些有价值的知识。同时，如果你恰好是某位高校教师，说不定也能辅助你的教学？
          真能帮上忙，那真是深感荣幸。
        </p>

        <h3>非常非常感谢你的支持</h3>
        <p>如果你想支持我把这个奇妙的网站运营下去，欢迎支持一下：</p>
        <div class="pay">
          <figure>
            <img src="./alipay.jpg" alt="支付宝收款码" loading="lazy" />
            <figcaption>支付宝</figcaption>
          </figure>
          <figure>
            <img src="./wechat-pay.png" alt="微信支付收款码" loading="lazy" />
            <figcaption>微信支付</figcaption>
          </figure>
        </div>

        <p>另外我也建了一个小群：如果你有任何建议，或者喜欢音乐、动漫、电子等等，都欢迎加群交流。</p>
        <figure class="group">
          <img src="./qq-group.jpg" alt="QQ 交流群二维码" loading="lazy" />
          <figcaption>QQ 交流群</figcaption>
        </figure>
      </article>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    padding: 24px;
  }

  .scrim {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    padding: 0;
    background: rgba(3, 7, 16, 0.74);
    backdrop-filter: blur(6px);
    cursor: default;
  }

  .sheet {
    position: relative;
    width: min(760px, 100%);
    max-height: min(86vh, 940px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 46px 48px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: linear-gradient(180deg, #111b30, #0a1120 62%);
    box-shadow:
      0 30px 80px rgba(0, 0, 0, 0.55),
      0 0 0 1px rgba(77, 210, 255, 0.04) inset;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
  }

  /* 关闭按钮贴着弹窗顶部，滚到哪儿都点得到 */
  .bar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    justify-content: flex-end;
    margin: 0 -46px;
    padding: 6px 14px 4px;
    background: linear-gradient(180deg, #111b30 72%, rgba(17, 27, 48, 0));
  }

  .close {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    font-size: 20px;
    line-height: 1;
    color: var(--fg-mute);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 50%;
    cursor: pointer;
  }

  .close:hover {
    color: var(--fg);
    border-color: var(--line);
  }

  .doc h2 {
    font-size: 22px;
    margin-bottom: 28px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line-soft);
  }

  .doc h3 {
    margin: 30px 0 12px;
    padding-left: 12px;
    border-left: 2px solid var(--a1);
    font-size: 17px;
    color: var(--fg);
  }

  .doc p {
    margin: 0 0 14px;
    font-size: 16px;
    line-height: 1.95;
    color: #b9c6da;
  }

  .pay {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
    margin: 20px 0 28px;
    max-width: 520px;
  }

  figure {
    margin: 0;
  }

  .pay img {
    width: 100%;
    height: 330px;
    object-fit: contain;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: #fff;
  }

  .pay figcaption,
  .group figcaption {
    margin-top: 8px;
    font-size: 13.5px;
    color: var(--fg-mute);
    text-align: center;
  }

  .group {
    max-width: 320px;
    margin: 20px 0 8px;
  }

  .group img {
    width: 100%;
    height: auto;
    aspect-ratio: 1541 / 2740;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: #fff;
  }

  @media (max-width: 640px) {
    .overlay {
      padding: 12px;
    }
    .sheet {
      padding: 0 20px 32px;
      max-height: 90vh;
      border-radius: 14px;
    }
    .bar {
      margin: 0 -20px;
      padding: 5px 10px 3px;
    }
    .doc p {
      font-size: 15.5px;
      line-height: 1.9;
    }
    .pay {
      gap: 12px;
    }
    .pay img {
      height: 250px;
    }
    .group {
      max-width: 260px;
    }
  }
</style>
