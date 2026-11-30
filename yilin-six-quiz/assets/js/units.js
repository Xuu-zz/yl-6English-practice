/* =============================================================
   units.js —— 单元题库加载
   -------------------------------------------------------------
   题库放在 data/6a/u1.js …，每个文件调用 YL.registerUnit({...})。
   data/manifest.js 里列一份清单，这里按清单动态插入 <script>。
   这样新增单元 = 加一个数据文件 + 清单加一行，不用改任何逻辑。
   ============================================================= */

(function (YL) {
  "use strict";

  const units = [];
  const byId = {};
  let loaded = false;

  function registerUnit(u) {
    if (!u || !u.id) {
      console.warn("[YL.units] 数据缺少 id，已跳过", u);
      return;
    }
    if (byId[u.id]) {
      console.warn("[YL.units] 重复的单元 id：" + u.id);
      return;
    }
    // 补齐缺省字段，避免页面报错
    u.words = u.words || [];
    u.phrases = u.phrases || [];
    u.grammar = u.grammar || [];
    u.speaking = u.speaking || [];
    u.questions = u.questions || { grammar: [], comprehensive: [] };
    u.questions.grammar = u.questions.grammar || [];
    u.questions.comprehensive = u.questions.comprehensive || [];

    units.push(u);
    byId[u.id] = u;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = resolve;
      s.onerror = () => reject(new Error("题库文件加载失败：" + src));
      document.head.appendChild(s);
    });
  }

  async function load() {
    if (loaded) return units;

    // manifest 用普通 script 引入，file:// 直接打开也能工作
    if (!window.YL_MANIFEST || !window.YL_MANIFEST.units) {
      throw new Error("缺少 data/manifest.js");
    }

    for (const item of window.YL_MANIFEST.units) {
      try {
        await loadScript(item.file);
      } catch (e) {
        console.error(e);
      }
    }

    units.sort((a, b) => (a.grade === b.grade) ? (a.no - b.no) : (a.grade < b.grade ? -1 : 1));
    loaded = true;
    YL.state.units = units;
    return units;
  }

  function all() { return units; }

  function grade(g) { return units.filter(u => u.grade === g); }

  function get(id) { return byId[id] || null; }

  function knowledge(u, k) {
    if (!u) return { title: "知识点", points: [] };
    if (!k || k === "w") {
      return {
        title: "本单元核心词汇与短语",
        points: ["先把单词表读熟，再做听写；错词会自动进错题本。"]
      };
    }
    const g = (u.grammar || []).find(x => x.id === k);
    return g || { title: "知识点", points: [] };
  }

  // 某个单元有多少题
  function questionCount(u, mode) {
    if (!u) return 0;
    if (mode === "grammar") return u.questions.grammar.length;
    if (mode === "comprehensive") return u.questions.comprehensive.length;
    return u.questions.grammar.length + u.questions.comprehensive.length;
  }

  YL.units = { load, all, grade, get, knowledge, questionCount, registerUnit };
  YL.registerUnit = registerUnit;

})(window.YL);
