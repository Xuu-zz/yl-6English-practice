/* =============================================================
   variant.js —— 同考点变式题引擎
   -------------------------------------------------------------
   规则：只换「外壳」（人名、名词、动词、选项），不换考点、不加难度。
   每个题目在 data/*.js 里用 v:{kind:"..."} 声明它属于哪种考点模板，
   这里按 kind 从题库池里另取一道同结构题。

   支持的 kind：
     vocab-choice   单词英译中 / 中译英（从本单元单词表取词）
     vocab-spell    看中文写单词
     phrase-choice  短语中译英（从本单元短语表取）
     verb-form      用动词的适当形式填空（一般过去时）
     be-choice      was / were
     did-choice     did 的否定与疑问
     wh-choice      特殊疑问词
     will-choice    will 陈述句与否定
     will-question  Will 疑问句与简答
     ordinal        序数词与日期
     exclam         What / How 感叹句
     sva-choice     一般现在时第三人称单数
     modal-choice   must / mustn't + 动词原形
     quantity       a few / a little
     future         be going to
   ============================================================= */

(function (YL) {
  "use strict";

  /* ---------------- 共享题库池（同考点、同难度） ---------------- */
  const POOL = {

    "verb-form": [
      { stem: "We ____ (go) to the park last Sunday.", options: ["go", "goes", "went", "going"], answer: "went",
        explain: "last Sunday 是过去时间，go 的过去式是 went。", point: "一般过去时 · 不规则动词 go-went" },
      { stem: "She ____ (buy) a new storybook yesterday.", options: ["buy", "buys", "bought", "buying"], answer: "bought",
        explain: "yesterday 提示过去，buy 的过去式是 bought。", point: "一般过去时 · 不规则动词 buy-bought" },
      { stem: "My mother ____ (stop) the car and got out.", options: ["stop", "stops", "stoped", "stopped"], answer: "stopped",
        explain: "got out 说明整句在过去；stop 是重读闭音节，要双写 p 再加 -ed。", point: "一般过去时 · 双写末尾字母" },
      { stem: "They ____ (see) a film two days ago.", options: ["see", "sees", "saw", "seen"], answer: "saw",
        explain: "two days ago 是过去时间，see 的过去式是 saw。", point: "一般过去时 · 不规则动词 see-saw" },
      { stem: "It ____ (rain) hard last night.", options: ["rain", "rains", "rained", "raining"], answer: "rained",
        explain: "last night 表示过去，rain 是规则动词，直接加 -ed。", point: "一般过去时 · 规则动词 -ed" },
      { stem: "Sam ____ (find) a wallet on his way home.", options: ["find", "finds", "found", "finding"], answer: "found",
        explain: "这是已经发生的事，find 的过去式是 found。", point: "一般过去时 · 不规则动词 find-found" },
      { stem: "We ____ (have) a good time at the party.", options: ["have", "has", "had", "having"], answer: "had",
        explain: "party 已经结束，用过去式 had。", point: "一般过去时 · 不规则动词 have-had" },
      { stem: "Tom ____ (take) part in the running race last week.", options: ["take", "takes", "took", "taking"], answer: "took",
        explain: "last week 是过去时间，take 的过去式是 took。", point: "一般过去时 · take part in" },
      { stem: "The boy ____ (cry) because he lost his toy.", options: ["cry", "cries", "cried", "crying"], answer: "cried",
        explain: "lost 说明事情发生在过去；辅音字母+y 结尾，变 y 为 i 再加 -ed。", point: "一般过去时 · y 变 i 加 ed" },
      { stem: "Helen ____ (write) a diary entry yesterday.", options: ["write", "writes", "wrote", "written"], answer: "wrote",
        explain: "yesterday 提示过去，write 的过去式是 wrote。", point: "一般过去时 · 不规则动词 write-wrote" },
      { stem: "The children ____ (run) to the gate just now.", options: ["run", "runs", "ran", "running"], answer: "ran",
        explain: "just now 表示刚才，run 的过去式是 ran（双写 n 再加 ed 是错的）。", point: "一般过去时 · 不规则动词 run-ran" },
      { stem: "He ____ (not finish) his homework last night.", options: ["didn't finish", "didn't finished", "doesn't finish", "not finished"], answer: "didn't finish",
        explain: "didn't 已经承担过去时，后面必须用动词原形 finish。", point: "一般过去时 · didn't + 动词原形" }
    ],

    "be-choice": [
      { stem: "The children ____ at the park yesterday.", options: ["was", "were", "are", "is"], answer: "were",
        explain: "children 是复数，过去时用 were。", point: "was / were · 主语是复数用 were" },
      { stem: "It ____ cold and windy last Monday.", options: ["is", "was", "were", "are"], answer: "was",
        explain: "last Monday 是过去，主语 it 是单数，用 was。", point: "was / were · 描述过去的天气" },
      { stem: "There ____ a lot of rain last week.", options: ["was", "were", "is", "are"], answer: "was",
        explain: "rain 是不可数名词，看作单数，所以用 was。", point: "There be 句型 · 看后面名词" },
      { stem: "My parents ____ at home last night.", options: ["was", "were", "is", "are"], answer: "were",
        explain: "parents 是复数，过去时用 were。", point: "was / were · 复数主语" },
      { stem: "I ____ nine years old in 2020.", options: ["am", "was", "were", "be"], answer: "was",
        explain: "in 2020 是过去时间，主语 I 用 was。", point: "was / were · 时间状语 in 2020" },
      { stem: "The books ____ on the desk just now.", options: ["was", "were", "is", "are"], answer: "were",
        explain: "books 是复数，just now 表示刚才，用 were。", point: "was / were · 复数 + 过去时间" },
      { stem: "We ____ in Grade Five last year.", options: ["was", "were", "are", "am"], answer: "were",
        explain: "主语 we 用 were，last year 提示过去。", point: "was / were · we 用 were" },
      { stem: "Helen and Mike ____ late for school yesterday.", options: ["was", "were", "is", "are"], answer: "were",
        explain: "两个主语由 and 连接是复数，用 were。", point: "was / were · and 连接两个主语" }
    ],

    "did-choice": [
      { stem: "He didn't ____ to school yesterday.", options: ["go", "went", "goes", "going"], answer: "go",
        explain: "didn't 后面必须用动词原形 go。", point: "didn't + 动词原形" },
      { stem: "— Did you ____ the film last night?\n— Yes, I did.", options: ["see", "saw", "sees", "seeing"], answer: "see",
        explain: "Did 开头的疑问句，后面用动词原形 see。", point: "Did + 主语 + 动词原形" },
      { stem: "— Did Su Hai visit her grandma?\n— Yes, she ____.", options: ["did", "does", "was", "is"], answer: "did",
        explain: "Did 提问就用 did 回答，前后要一致。", point: "过去时简答 · Yes, she did." },
      { stem: "They ____ breakfast this morning.", options: ["didn't had", "didn't have", "don't have", "not had"], answer: "didn't have",
        explain: "this morning 已过去，用 didn't；have 不再变成 had。", point: "didn't had 是常见错" },
      { stem: "Sam didn't ____ the book. It was already broken.", options: ["break", "broke", "breaks", "breaking"], answer: "break",
        explain: "didn't 后面用原形 break。", point: "didn't + 动词原形" },
      { stem: "— ____ you see my storybook yesterday?\n— No, I didn't.", options: ["Did", "Do", "Was", "Were"], answer: "Did",
        explain: "yesterday 提示过去，实义动词 see 的疑问句用 Did。", point: "Did 引导一般疑问句" },
      { stem: "The boy ____ honest. He told a lie.", options: ["wasn't", "weren't", "didn't", "isn't"], answer: "wasn't",
        explain: "honest 是形容词，前面要用 be 动词；主语单数且在过去，用 wasn't。", point: "be 动词否定 · wasn't" },
      { stem: "We didn't ____ TV last night.", options: ["watch", "watched", "watches", "watching"], answer: "watch",
        explain: "didn't 已表示过去，watch 用原形。", point: "didn't + 动词原形" }
    ],

    "wh-choice": [
      { stem: "— ____ did you go last Sunday?\n— I went to the park.", options: ["What", "Where", "When", "Who"], answer: "Where",
        explain: "答句是地点 the park，问地点用 Where。", point: "疑问词看答句 · Where 问地点" },
      { stem: "— ____ was Yuan Longping?\n— He was a scientist.", options: ["Who", "What", "Where", "How"], answer: "Who",
        explain: "答句是人，问「是谁」用 Who。", point: "Who was ...? 问身份" },
      { stem: "— ____ did he do it?\n— He worked hard every day.", options: ["How", "What", "Why", "When"], answer: "How",
        explain: "答句说的是方式「努力地做」，问方式用 How。", point: "How did ...? 问方式" },
      { stem: "— ____ did you see a film?\n— Last night.", options: ["When", "Where", "Who", "What"], answer: "When",
        explain: "答句是时间，问时间用 When。", point: "When 问时间" },
      { stem: "— ____ did you go with?\n— My parents.", options: ["Who", "Where", "When", "How"], answer: "Who",
        explain: "答句是人，with 后面问「和谁」用 Who。", point: "Who ... with? 问和谁一起" },
      { stem: "— ____ was the weather yesterday?\n— It was sunny.", options: ["How", "What", "Where", "Who"], answer: "How",
        explain: "问天气固定用 How was the weather?，也可以用 What was the weather like?", point: "How was the weather?" },
      { stem: "— ____ did she cry?\n— Because she lost her book.", options: ["Why", "How", "When", "What"], answer: "Why",
        explain: "答句用 Because 说明原因，问原因用 Why。", point: "Why 问原因，Because 回答" }
    ],

    "will-choice": [
      { stem: "I ____ pick up the rubbish tomorrow.", options: ["will", "am", "did", "was"], answer: "will",
        explain: "tomorrow 是将来时间，用 will + 动词原形。", point: "will + 动词原形" },
      { stem: "We ____ use plastic bags. We'll use cloth bags.", options: ["will", "won't", "don't", "didn't"], answer: "won't",
        explain: "后半句说要改用布袋，说明前面是「不会用塑料袋」，用 won't。", point: "will not = won't" },
      { stem: "She will ____ part in the cleaning this Saturday.", options: ["take", "takes", "took", "taking"], answer: "take",
        explain: "will 后面永远接动词原形 take。", point: "will + 动词原形" },
      { stem: "It ____ be sunny tomorrow.", options: ["will", "is", "was", "did"], answer: "will",
        explain: "tomorrow 是将来时间，用 will be。", point: "will be 表将来" },
      { stem: "They ____ go plogging today. It's raining hard.", options: ["will", "won't", "didn't", "don't"], answer: "won't",
        explain: "雨下得很大，所以他们「不会去」，用 won't。", point: "will not = won't" },
      { stem: "There will ____ a meeting next week.", options: ["be", "is", "was", "have"], answer: "be",
        explain: "will 后面用原形 be：There will be ...", point: "There will be 句型" },
      { stem: "He will ____ his old toys to the recycling centre.", options: ["take", "takes", "took", "taking"], answer: "take",
        explain: "will 后面接动词原形。", point: "will + 动词原形" },
      { stem: "We will save water. We ____ waste it.", options: ["won't", "will", "aren't", "didn't"], answer: "won't",
        explain: "前面说节约用水，后面应是「不浪费」，用 won't。", point: "will 的否定形式" }
    ],

    "will-question": [
      { stem: "— ____ you go to the park tomorrow?\n— Yes, I will.", options: ["Will", "Do", "Did", "Are"], answer: "Will",
        explain: "tomorrow 是将来时间，一般疑问句把 Will 提到句首。", point: "Will + 主语 + 动词原形?" },
      { stem: "— Will he come to the party?\n— No, he ____.", options: ["won't", "will", "doesn't", "isn't"], answer: "won't",
        explain: "Will 提问用 will / won't 回答，否定简答是 No, he won't.", point: "Will 的简答" },
      { stem: "— ____ they clean the classroom?\n— Yes, they will.", options: ["Will", "Do", "Did", "Are"], answer: "Will",
        explain: "答句用 will，说明问句是 Will they ...?", point: "Will 引导一般疑问句" },
      { stem: "What ____ you do this Saturday?", options: ["will", "do", "did", "are"], answer: "will",
        explain: "this Saturday 指将来，特殊疑问句用 will + 动词原形。", point: "What will you do?" },
      { stem: "— Will you use a cloth bag?\n— Yes, I ____.", options: ["will", "do", "am", "did"], answer: "will",
        explain: "Will 提问就用 will 回答。", point: "Will 的简答" },
      { stem: "How long ____ you stay in Beijing?", options: ["will", "do", "did", "are"], answer: "will",
        explain: "问将来的计划用 will：How long will you stay?", point: "How long will ...?" }
    ],

    "ordinal": [
      { stem: "March is the ____ month of a year.", options: ["three", "third", "threeth", "thirty"], answer: "third",
        explain: "表示「第几个」要用序数词，three 的序数词是 third。", point: "序数词 · three → third" },
      { stem: "My birthday is on the ____ of June.", options: ["nine", "ninth", "nineth", "ninthth"], answer: "ninth",
        explain: "nine 的序数词是 ninth（去 e 加 th）。", point: "序数词 · nine → ninth" },
      { stem: "September is the ____ month of a year.", options: ["nine", "ninth", "nineth", "nineteen"], answer: "ninth",
        explain: "九月是一年中的第九个月，用序数词 ninth。", point: "序数词 · 第九" },
      { stem: "Sunday is the ____ day of a week.", options: ["one", "first", "oneth", "once"], answer: "first",
        explain: "one 的序数词是 first。", point: "序数词 · one → first" },
      { stem: "Today is the ____ of May. It's Labour Day.", options: ["one", "first", "oneth", "firstly"], answer: "first",
        explain: "日期用序数词，5 月 1 日写作 the first of May。", point: "日期表达 · the first of May" },
      { stem: "December is the ____ month of a year.", options: ["twelve", "twelfth", "twelveth", "twelvth"], answer: "twelfth",
        explain: "twelve 变序数词是 twelfth（ve 变 f 加 th）。", point: "序数词 · twelve → twelfth" }
    ],

    "exclam": [
      { stem: "____ a beautiful garden!", options: ["What", "How", "What a", "How a"], answer: "What",
        explain: "感叹名词用 What：What + a/an + 形容词 + 名词。", point: "What 引导的感叹句" },
      { stem: "____ nice the flowers are!", options: ["How", "What", "What a", "How a"], answer: "How",
        explain: "感叹形容词用 How：How + 形容词 + 主语 + be。", point: "How 引导的感叹句" },
      { stem: "____ clever boy he is!", options: ["What a", "What", "How", "How a"], answer: "What a",
        explain: "boy 是可数名词单数，用 What a + 形容词 + 名词。", point: "What a + 形容词 + 名词" },
      { stem: "____ fast the train is!", options: ["How", "What", "What a", "How a"], answer: "How",
        explain: "fast 是形容词/副词，感叹它用 How。", point: "How + 形容词/副词" },
      { stem: "____ wonderful journey!", options: ["What a", "What", "How", "How a"], answer: "What a",
        explain: "journey 是可数名词单数，用 What a wonderful journey!", point: "What a + 形容词 + 名词" },
      { stem: "____ cute the robot looks!", options: ["How", "What", "What a", "How a"], answer: "How",
        explain: "感叹形容词 cute 用 How，结构是 How + 形容词 + 主语 + 动词。", point: "How 引导的感叹句" }
    ],

    "sva-choice": [
      { stem: "He never ____ to school late.", options: ["go", "goes", "going", "went"], answer: "goes",
        explain: "never 表示习惯，用一般现在时；主语 he 是第三人称单数，go 变 goes。", point: "一般现在时 · 三单加 -es" },
      { stem: "My sister ____ her room every day.", options: ["tidy", "tidies", "tiding", "tidied"], answer: "tidies",
        explain: "every day 表示习惯；主语三单，辅音字母+y 结尾变 y 为 i 加 -es。", point: "三单 · y 变 i 加 es" },
      { stem: "The boy ____ his homework before dinner.", options: ["finish", "finishes", "finishing", "finished"], answer: "finishes",
        explain: "主语 the boy 是第三人称单数，finish 加 -es。", point: "三单 · 加 -es" },
      { stem: "They ____ breakfast at seven every morning.", options: ["has", "have", "having", "had"], answer: "have",
        explain: "主语 they 是复数，用 have。", point: "一般现在时 · 复数主语用原形" },
      { stem: "Sam ____ goes to bed late.", options: ["never", "doesn't", "not", "no"], answer: "never",
        explain: "句中已有实义动词 goes，表示频率要用 never，不能再用 doesn't。", point: "频率副词 never" },
      { stem: "____ your brother like playing football?", options: ["Do", "Does", "Is", "Did"], answer: "Does",
        explain: "主语 your brother 是第三人称单数，一般现在时疑问句用 Does。", point: "Does + 三单主语 + 原形" }
    ],

    "modal-choice": [
      { stem: "We ____ follow the traffic rules.", options: ["must", "musts", "musting", "to must"], answer: "must",
        explain: "must 是情态动词，没有人称变化，后面直接跟动词原形。", point: "must + 动词原形" },
      { stem: "You ____ cross the road when the light is red.", options: ["must", "mustn't", "needn't", "can"], answer: "mustn't",
        explain: "红灯不能过马路，用 mustn't 表示「禁止」。", point: "mustn't 表示禁止" },
      { stem: "We must ____ on the pavement.", options: ["walk", "walks", "walking", "walked"], answer: "walk",
        explain: "must 后面接动词原形。", point: "must + 动词原形" },
      { stem: "Children mustn't ____ in the street.", options: ["play", "plays", "playing", "played"], answer: "play",
        explain: "mustn't 后面接动词原形。", point: "mustn't + 动词原形" },
      { stem: "— Must I finish it today?\n— No, you ____.", options: ["mustn't", "needn't", "can't", "don't"], answer: "needn't",
        explain: "Must 提问的否定回答用 needn't（不必），不用 mustn't（禁止）。", point: "Must ...? 的否定回答" },
      { stem: "We should cross the road ____.", options: ["safe", "safely", "safety", "safer"], answer: "safely",
        explain: "修饰动词 cross 要用副词 safely。", point: "副词修饰动词" }
    ],

    "quantity": [
      { stem: "There are ____ eggs in the fridge.", options: ["a little", "a few", "much", "any"], answer: "a few",
        explain: "eggs 是可数名词复数，用 a few。", point: "a few + 可数名词复数" },
      { stem: "We need ____ water every day.", options: ["a few", "a little", "many", "some few"], answer: "a little",
        explain: "water 是不可数名词，用 a little。", point: "a little + 不可数名词" },
      { stem: "She eats ____ vegetables and ____ rice.", options: ["a few; a little", "a little; a few", "a few; a few", "a little; a little"], answer: "a few; a little",
        explain: "vegetables 可数用 a few，rice 不可数用 a little。", point: "a few 与 a little 的区别" },
      { stem: "Don't eat too much cola. Drink ____ cola.", options: ["a few", "a little", "many", "few"], answer: "a little",
        explain: "cola 是不可数名词，用 a little。", point: "a little + 不可数名词" },
      { stem: "There are only ____ students in the classroom.", options: ["a little", "a few", "much", "little"], answer: "a few",
        explain: "students 是可数名词复数，用 a few。", point: "a few + 可数名词复数" },
      { stem: "He has ____ money, so he can't buy the book.", options: ["a few", "a little", "many", "few"], answer: "a little",
        explain: "money 不可数，用 a little；句意是「有一点钱但不够」。", point: "a little + 不可数名词" }
    ],

    "future": [
      { stem: "We ____ going to have a party tomorrow.", options: ["am", "is", "are", "be"], answer: "are",
        explain: "主语 we 用 are going to。", point: "be going to · be 随主语变化" },
      { stem: "She is going to ____ a picture.", options: ["draw", "draws", "drawing", "drew"], answer: "draw",
        explain: "be going to 后面接动词原形。", point: "be going to + 动词原形" },
      { stem: "— What are you going to do?\n— I ____ visit my grandma.", options: ["am going to", "is going to", "are going to", "going to"], answer: "am going to",
        explain: "主语 I 搭配 am going to。", point: "be going to · I → am" },
      { stem: "It ____ rain this afternoon.", options: ["is going to", "are going to", "am going to", "going to"], answer: "is going to",
        explain: "主语 it 是单数，用 is going to。", point: "be going to · it → is" },
      { stem: "They ____ visit Australia next month.", options: ["will", "are", "is", "was"], answer: "will",
        explain: "next month 是将来时间，可以用 will + 动词原形。", point: "will + 动词原形" },
      { stem: "How long are you going to ____ there?", options: ["stay", "stays", "staying", "stayed"], answer: "stay",
        explain: "be going to 后面用动词原形 stay。", point: "be going to + 动词原形" }
    ]
  };

  /* ---------------- 工具 ---------------- */
  function otherWords(unit, excludeEn, count) {
    const words = (unit.words || []).filter(w => w.en && w.cn && w.en !== excludeEn);
    return YL.shuffle(words).slice(0, count);
  }

  function buildOptions(correct, others, key) {
    const list = [correct].concat(others.map(o => o[key]));
    // 去重后再打乱，保证 4 个选项互不相同
    const uniq = [];
    list.forEach(v => { if (!uniq.some(x => YL.norm(x) === YL.norm(v))) uniq.push(v); });
    return YL.shuffle(uniq);
  }

  function clonePool(kind, q) {
    const pool = POOL[kind];
    if (!pool || !pool.length) return null;

    let item = null;
    for (let i = 0; i < 12; i++) {
      const cand = YL.pick(pool);
      if (cand.stem === q.stem) continue;
      if (YL.norm(cand.answer) === YL.norm(q.answer) && cand.stem === q.stem) continue;
      item = cand;
      break;
    }
    if (!item) item = pool[0];

    return {
      id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
      type: item.options ? "单项选择" : "填空",
      k: q.k,
      stem: item.stem,
      options: item.options ? item.options.slice() : null,
      answer: item.answer,
      explain: item.explain,
      point: item.point,
      isVariant: true
    };
  }

  /**
   * 生成一道同考点变式题（内部实现）
   * @param {Object} q     原题
   * @param {Object} unit  所属单元（提供单词 / 短语表）
   */
  function build(q, unit) {
    const kind = (q.v && q.v.kind) || "";
    const dir = (q.v && q.v.dir) || "en2cn";

    /* --- 单词类：从本单元词表另取一词 --- */
    if (kind === "vocab-choice") {
      // 排除原题涉及的那个词（中英文两个方向都要排除）
      const pool = (unit.words || []).filter(w => w.en && w.cn &&
        w.en !== q.answer && w.cn !== q.answer && w.en !== (q.v && q.v.en));
      if (pool.length < 3) return null;
      const picked = YL.shuffle(pool).slice(0, 4);
      const w = picked[0];
      const others = picked.slice(1);
      if (!w) return null;

      if (dir === "cn2en") {
        return {
          id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
          type: "单项选择",
          k: q.k,
          stem: "「" + w.cn + "」的英文是：",
          options: buildOptions(w.en, others.slice(1), "en"),
          answer: w.en,
          explain: w.en + " 的意思是「" + w.cn + "」。",
          point: "本单元核心词汇 · " + w.en,
          isVariant: true
        };
      }
      return {
        id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
        type: "单项选择",
        k: q.k,
        stem: w.en + " 的意思是：",
        options: buildOptions(w.cn, others.slice(1), "cn"),
        answer: w.cn,
        explain: w.en + " 的意思是「" + w.cn + "」。",
        point: "本单元核心词汇 · " + w.en,
        isVariant: true
      };
    }

    if (kind === "vocab-spell") {
      const pool = (unit.words || []).filter(w => w.en && w.cn &&
        w.en !== q.answer && w.cn !== q.answer && ("根据中文写单词：" + w.cn) !== q.stem);
      const w = pool.length ? YL.pick(pool) : null;
      if (!w) return null;
      return {
        id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
        type: "词形变化",
        k: q.k,
        stem: "根据中文写单词：" + w.cn + "  ______",
        options: null,
        answer: w.en,
        accept: [w.en],
        explain: "「" + w.cn + "」的英文是 " + w.en + "。",
        point: "本单元核心词汇拼写",
        isVariant: true
      };
    }

    if (kind === "phrase-choice") {
      const phrases = (unit.phrases || []).filter(p => p.en && p.cn &&
        p.en !== (q.v && q.v.en) && p.en !== q.answer && p.cn !== q.answer);
      if (phrases.length < 4) return clonePool("verb-form", q);
      const picked = YL.shuffle(phrases).slice(0, 4);
      const chosen = picked[0];
      const others = picked.slice(1);
      return {
        id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
        type: "单项选择",
        k: q.k,
        stem: "「" + chosen.cn + "」用英语怎么说？",
        options: buildOptions(chosen.en, others, "en"),
        answer: chosen.en,
        explain: chosen.cn + " = " + chosen.en + "。",
        point: "本单元重点短语",
        isVariant: true
      };
    }

    /* --- 语法类：从共享考点池取同结构题 --- */
    if (POOL[kind]) return clonePool(kind, q);

    /* --- 兜底：从同单元、同知识点、同题型里另取一题 --- */
    const brothers = (unit.questions.grammar || [])
      .concat(unit.questions.comprehensive || [])
      .filter(x => x.id !== q.id && x.k === q.k && x.type === q.type &&
        (!!(x.options && x.options.length)) === (!!(q.options && q.options.length)));

    if (brothers.length) {
      const b = YL.pick(brothers);
      return {
        id: q.id + "-v" + Math.random().toString(36).slice(2, 6),
        type: b.type,
        k: b.k,
        stem: b.stem,
        options: b.options ? b.options.slice() : null,
        answer: b.answer,
        explain: b.explain,
        point: b.point,
        isVariant: true
      };
    }

    return null;
  }

  /**
   * 对外入口：连续点「变式题」时尽量不重复最近出现过的题干
   */
  function make(q, unit) {
    const seen = q.__vSeen || [];
    let out = null;
    for (let i = 0; i < 6; i++) {
      out = build(q, unit);
      if (!out) break;
      if (seen.indexOf(out.stem) < 0) break;
    }
    if (out) q.__vSeen = seen.concat([out.stem]).slice(-6);
    return out;
  }

  YL.variant = { make, kinds: Object.keys(POOL) };

})(window.YL);
