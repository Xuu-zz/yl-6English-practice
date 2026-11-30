/* =============================================================
   speaking.js —— 口语练习（第 4 关）
   -------------------------------------------------------------
   · 教材核心句逐句展示，点一下就能听、就能跟读
   · 可调语速、可连读全部、可隐藏中文当背诵
   · 全部句子读过一遍即可「朗读打卡」，计入关卡 l4
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;

  let state = null;    // { unit, items, played:Set, playing, rate, hideCn }
  let rootEl = null;
  let stopFlag = false;

  function destroy() {
    stopFlag = true;
    if (YL.tts) YL.tts.cancel();
    state = null;
  }

  function normalize(unit) {
    return (unit.speaking || []).map(function (s) {
      if (typeof s === "string") return { en: s, cn: "" };
      return { en: s.en || s.text || "", cn: s.cn || "" };
    }).filter(s => s.en);
  }

  function render(el, unitId) {
    rootEl = el;
    const unit = YL.units.get(unitId);
    if (!unit) { el.innerHTML = '<div class="empty">找不到这个单元。</div>'; return; }

    const items = normalize(unit);
    if (!items.length) {
      el.innerHTML = '<div class="card"><div class="empty"><span class="big">🗣</span>这个单元还没有口语素材。</div></div>';
      return;
    }

    state = {
      unit,
      items,
      played: {},
      playing: false,
      rate: 0.85,
      hideCn: false
    };

    const best = YL.progress.best(unitId, "l4");

    el.innerHTML =
      '<div class="quiz-top">' +
        '<button class="back" id="sBack">←</button>' +
        '<div class="progress"><i style="width:' + best + '%"></i></div>' +
        '<span class="chip ' + (best >= 100 ? "ok" : "line") + '">' +
          (best >= 100 ? "已打卡" : "未打卡") + "</span>" +
      "</div>" +

      '<div class="card">' +
        '<div class="card-h"><h2>口语练习</h2><span class="hint">' + esc(unit.title) + "</span></div>" +
        '<p class="muted small">先点句子听一遍，再跟着读。读熟以后可以关掉中文，看英文直接说出来。</p>' +
        '<div class="btn-row mt12">' +
          '<button class="btn soft" id="sAll">▶ 全部连读</button>' +
          '<button class="btn ghost" id="sStop">■ 停止</button>' +
          '<button class="btn ghost" id="sCn">隐藏中文</button>' +
        "</div>" +
        '<div class="row mt12">' +
          '<span class="small muted">语速</span>' +
          '<div class="seg" id="sRate">' +
            '<button data-rate="0.7">慢</button>' +
            '<button data-rate="0.85" class="on">正常</button>' +
            '<button data-rate="1">快</button>' +
          "</div>" +
          '<span class="spacer"></span>' +
          '<span class="small muted" id="sCount">0 / ' + items.length + "</span>" +
        "</div>" +
      "</div>" +

      '<div class="mt16" id="sList"></div>' +

      '<div class="btn-row mt16">' +
        '<button class="btn block" id="sDone" disabled>完成朗读打卡</button>' +
      "</div>" +

      '<div class="card mt16"><div class="card-h"><h2>朗读小贴士</h2></div>' +
        '<ul class="small muted" style="display:grid;gap:6px">' +
          "<li>先听整句，注意重音和语调，不要一个词一个词地蹦。</li>" +
          "<li>每句至少读 2 遍：第一遍跟读，第二遍自己读。</li>" +
          "<li>遇到不会的词，回到「资料包 → 单词」点小喇叭听发音。</li>" +
        "</ul></div>";

    renderList();
    bind();
  }

  function renderList() {
    const list = $("#sList");
    if (!list || !state) return;

    list.innerHTML = state.items.map((s, i) =>
      '<div class="speak-item" data-i="' + i + '">' +
        '<button class="play" data-play="' + i + '">🔊</button>' +
        '<div class="txt">' + esc(s.en) +
          (s.cn && !state.hideCn ? '<div class="cn">' + esc(s.cn) + "</div>" : "") +
        "</div>" +
      "</div>"
    ).join("");

    YL.$$("[data-play]", list).forEach(btn => {
      btn.addEventListener("click", () => playOne(Number(btn.dataset.play)));
    });
  }

  function bind() {
    $("#sBack").addEventListener("click", () => YL.go("#/unit/" + state.unit.id));
    $("#sAll").addEventListener("click", playAll);
    $("#sStop").addEventListener("click", () => {
      stopFlag = true;
      YL.tts.cancel();
      setPlaying(-1);
      YL.toast("已停止");
    });
    $("#sCn").addEventListener("click", () => {
      state.hideCn = !state.hideCn;
      $("#sCn").textContent = state.hideCn ? "显示中文" : "隐藏中文";
      renderList();
    });

    YL.$$("#sRate button").forEach(b => {
      b.addEventListener("click", () => {
        YL.$$("#sRate button").forEach(x => x.classList.remove("on"));
        b.classList.add("on");
        state.rate = Number(b.dataset.rate);
      });
    });

    $("#sDone").addEventListener("click", complete);
  }

  function setPlaying(i) {
    YL.$$(".speak-item").forEach(el => {
      el.classList.toggle("playing", Number(el.dataset.i) === i);
    });
    state.playing = i;
  }

  function markPlayed(i) {
    state.played[i] = true;
    const n = Object.keys(state.played).length;
    const c = $("#sCount");
    if (c) c.textContent = n + " / " + state.items.length;
    const done = $("#sDone");
    if (done) done.disabled = n < state.items.length;
  }

  async function playOne(i) {
    if (!state) return;
    const s = state.items[i];
    if (!s) return;
    setPlaying(i);
    await YL.tts.speak(s.en, { rate: state.rate });
    setPlaying(-1);
    markPlayed(i);
  }

  async function playAll() {
    if (!state) return;
    stopFlag = false;
    for (let i = 0; i < state.items.length; i++) {
      if (stopFlag) break;
      setPlaying(i);
      await YL.tts.speak(state.items[i].en, { rate: state.rate });
      markPlayed(i);
      if (stopFlag) break;
      await new Promise(r => setTimeout(r, 450));
    }
    setPlaying(-1);
  }

  async function complete() {
    if (!state) return;
    const unitId = state.unit.id;
    const n = Object.keys(state.played).length;
    const total = state.items.length;

    // 打卡：全部句子都读过才算完成
    const rate = n >= total ? 1 : n / total;
    await YL.progress.save(unitId, "l4", Math.round(rate * 100), 100, 0);
    try {
      await YL.db.afterSession({ unitId, mode: "speaking", correct: Math.round(rate * 100), total: 100, seconds: 60 });
    } catch (e) { console.warn(e); }

    if (n >= total) {
      YL.modal({
        title: "朗读打卡完成 🎉",
        body: '<p class="small muted">这个单元的 ' + total + ' 句核心句你都读过了。可以回到单元页看看四个关卡是不是都点亮了。</p>',
        actions: [
          { label: "再读一遍", kind: "ghost" },
          { label: "回单元页", kind: "primary", onClick: () => YL.go("#/unit/" + unitId) }
        ]
      });
    } else {
      YL.toast("还有 " + (total - n) + " 句没读，读完才能打卡");
    }
  }

  YL.speaking = { render, destroy };

})(window.YL);
