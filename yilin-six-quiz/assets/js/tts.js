/* =============================================================
   tts.js —— 网页朗读（Web Speech API）
   -------------------------------------------------------------
   用途：单词听写自动播报、口语练习逐句朗读、单词表点读。
   注意：
   · 不需要任何服务器 / 音频文件，浏览器自带发音。
   · iOS 需要用户先点一下页面，之后才能出声（浏览器限制）。
   · 没有语音包时（少见）会静默失败，不影响其它功能。
   ============================================================= */

(function (YL) {
  "use strict";

  const synth = window.speechSynthesis || null;
  let voices = [];
  let voiceEn = null;      // 英式优先
  let voiceEnUS = null;
  let ready = false;

  function loadVoices() {
    if (!synth) return;
    try {
      voices = synth.getVoices() || [];
    } catch (e) { voices = []; }

    const en = voices.filter(v => /^en[-_]/i.test(v.lang));
    // 译林教材是英式发音，优先 en-GB；没有就退回 en-US
    voiceEn = en.find(v => /en[-_]GB/i.test(v.lang) && /female|samantha|kate|serena|google/i.test(v.name))
           || en.find(v => /en[-_]GB/i.test(v.lang))
           || en.find(v => /en[-_]US/i.test(v.lang))
           || en[0] || null;
    voiceEnUS = en.find(v => /en[-_]US/i.test(v.lang)) || voiceEn;
    ready = !!voiceEn;
  }

  if (synth) {
    loadVoices();
    // Chrome 的语音列表是异步加载的
    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", loadVoices);
    } else {
      synth.onvoiceschanged = loadVoices;
    }
    // 部分浏览器要等页面交互后才返回语音
    setTimeout(loadVoices, 600);
  }

  function speak(text, opt) {
    opt = opt || {};
    return new Promise(resolve => {
      if (!synth || !text) return resolve(false);
      try { synth.cancel(); } catch (e) {}

      const u = new SpeechSynthesisUtterance(String(text));
      const v = opt.us ? voiceEnUS : voiceEn;
      if (v) u.voice = v;
      u.lang = opt.lang || (v ? v.lang : "en-GB");
      u.rate = opt.rate == null ? 0.85 : opt.rate;
      u.pitch = opt.pitch == null ? 1 : opt.pitch;
      u.volume = 1;

      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve(ok);
      };

      u.onend = () => finish(true);
      u.onerror = e => {
        // canceled / interrupted 属于正常打断，不算错误
        finish(false);
      };

      // 兜底：某些浏览器不触发 onend
      const guard = setTimeout(() => finish(true), Math.max(2500, String(text).length * 160));

      try {
        synth.speak(u);
      } catch (e) {
        finish(false);
      }
    });
  }

  function cancel() {
    if (!synth) return;
    try { synth.cancel(); } catch (e) {}
  }

  /**
   * 依次朗读一组文本
   * items: [{ text, cn }]，onItem(index) 用于高亮
   */
  async function sequence(items, opt) {
    opt = opt || {};
    cancel();
    for (let i = 0; i < items.length; i++) {
      if (opt.stop && opt.stop()) break;
      if (opt.onItem) opt.onItem(i);
      await speak(items[i].text || items[i], opt);
      if (i < items.length - 1) {
        await new Promise(r => setTimeout(r, opt.gap == null ? 700 : opt.gap));
      }
    }
    if (opt.onItem) opt.onItem(-1);
  }

  YL.tts = {
    available: !!synth,
    speak,
    cancel,
    sequence,
    get voiceName() { return voiceEn ? voiceEn.name + " (" + voiceEn.lang + ")" : "系统默认"; },
    get ready() { return ready; }
  };

})(window.YL);
