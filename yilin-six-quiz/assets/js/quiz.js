/* =============================================================
   quiz.js —— 刷题引擎 + 刷题界面
   -------------------------------------------------------------
   一道题的完整流程：
     出题（计时开始）→ 选择 / 输入 → 提交 → 判分
     → 显示「答案 / 解析 / 核心知识点」→ 可一键生成同考点变式题
     → 下一题 → 结果页（自动写进度、错题、班级统计）
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;

  /* =========================================================
     闯关进度（各模块共用）
     ========================================================= */
  const LEVEL_OF = { grammar: "l2", comprehensive: "l3" };

  const progress = {
    unit(unitId) {
      return YL.state.progress[unitId] || { levels: {}, seconds: 0 };
    },

    best(unitId, level) {
      const u = this.unit(unitId);
      const lv = (u.levels || {})[level];
      return lv && typeof lv.best === "number" ? lv.best : 0;
    },

    passed(unitId, level) {
      return this.best(unitId, level) >= Math.round(YL.site.passRate * 100);
    },

    /** 关卡是否解锁：前一个关卡通过才解锁；allowSkipLock=true 时全开 */
    unlocked(unitId, level) {
      if (YL.site.allowSkipLock) return true;
      const order = ["l1", "l2", "l3", "l4"];
      const i = order.indexOf(level);
      if (i <= 0) return true;
      return this.passed(unitId, order[i - 1]);
    },

    passedCount(unitId) {
      const order = ["l1", "l2", "l3", "l4"];
      return order.filter(l => this.passed(unitId, l)).length;
    },

    /** 记录一次成绩（取最高分），写回 state + 云端 */
    async save(unitId, level, correct, total, seconds) {
      if (!unitId || !level) return;
      const data = Object.assign({ levels: {}, seconds: 0 }, this.unit(unitId));
      data.levels = Object.assign({}, data.levels || {});
      const best = Math.round((correct / Math.max(1, total)) * 100);
      const old = data.levels[level] || { best: 0 };
      if (best >= (old.best || 0)) {
        data.levels[level] = { best, correct, total, at: Date.now() };
      }
      data.seconds = (data.seconds || 0) + Math.max(0, Math.round(seconds || 0));
      data.updatedAt = Date.now();

      YL.state.progress[unitId] = data;
      try { await YL.db.saveProgress(unitId, data); } catch (e) { console.warn(e); }
    }
  };

  YL.progress = progress;

  /* =========================================================
     判分
     ========================================================= */
  function normAns(s) {
    return YL.norm(s).replace(/[.!?。！？]+$/g, "");
  }

  function judge(q, val) {
    if (q.options && q.options.length) {
      return YL.norm(val) === YL.norm(q.answer);
    }
    const accepts = (q.accept && q.accept.length ? q.accept : [q.answer]).map(normAns);
    return accepts.indexOf(normAns(val)) >= 0;
  }

  function answerText(q) {
    return q.options && q.options.length ? q.answer : q.answer;
  }

  /* =========================================================
     会话状态
     ========================================================= */
  let S = null;      // 当前会话
  let timerId = null;
  let qStart = 0;
  let elapsed = 0;
  let rootEl = null;

  function clearTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function destroy() {
    clearTimer();
    if (YL.tts) YL.tts.cancel();
    if (YL.kbd) YL.kbd.close();
    S = null;
    rootEl = null;
  }

  function buildList(unit, mode) {
    let list;
    if (mode === "grammar") list = unit.questions.grammar.slice();
    else if (mode === "comprehensive") list = unit.questions.comprehensive.slice();
    else list = unit.questions.grammar.concat(unit.questions.comprehensive);

    if (mode === "comprehensive" || mode === "all") list = YL.shuffle(list);
    return list;
  }

  function start(unitId, mode) {
    const unit = YL.units.get(unitId);
    if (!unit) return null;
    const list = buildList(unit, mode);
    S = {
      unitId,
      unit,
      mode: mode || "all",
      qs: list,
      idx: 0,
      picked: null,
      checked: false,
      results: [],
      totalSeconds: 0,
      startAt: Date.now()
    };
    return S;
  }

  /* =========================================================
     渲染
     ========================================================= */
  function render(el, unitId, mode) {
    rootEl = el;
    if (!S || S.unitId !== unitId || S.mode !== (mode || "all")) start(unitId, mode);
    if (!S) { el.innerHTML = '<div class="empty">找不到这个单元。</div>'; return; }
    if (!S.qs.length) {
      el.innerHTML =
        '<div class="card"><div class="empty"><span class="big">📚</span>' +
        "这个单元暂时还没有这类题目。<br>可以在 data/ 里补充题库，或先做单词听写。</div></div>";
      return;
    }
    if (S.idx >= S.qs.length) { renderResult(el); return; }
    renderQuestion(el);
  }

  function metaChips(q) {
    const u = S.unit;
    const g = YL.units.knowledge(u, q.k);
    return (
      '<span class="chip brand">' + esc(q.type || "练习") + "</span>" +
      '<span class="chip line">' + esc(g.title) + "</span>" +
      (q.isVariant ? '<span class="chip amber">同考点变式</span>' : "")
    );
  }

  function renderQuestion(el) {
    const q = S.qs[S.idx];
    const u = S.unit;

    el.innerHTML =
      '<div class="quiz-top">' +
        '<button class="back" id="qBack" title="退出">←</button>' +
        '<div class="progress"><i style="width:' + Math.round((S.idx / S.qs.length) * 100) + '%"></i></div>' +
        '<div class="timer" id="qTimer">00:00</div>' +
      "</div>" +

      '<div class="qcard">' +
        '<div class="qmeta">' + metaChips(q) +
          '<span class="chip line">第 ' + (S.idx + 1) + " / " + S.qs.length + " 题</span>" +
        "</div>" +
        '<div class="qstem">' + formatStem(q.stem) + "</div>" +
        (q.hint ? '<div class="qhint">' + esc(q.hint) + "</div>" : "") +
        '<div id="answerArea"></div>' +
        '<div id="feedback"></div>' +
        '<div class="btn-row mt16" id="qActions">' +
          '<button class="btn block" id="qSubmit">提交答案</button>' +
        "</div>" +
      "</div>";

    const area = $("#answerArea", el);

    if (q.options && q.options.length) {
      area.innerHTML = '<div class="options">' + q.options.map((opt, i) =>
        '<button class="opt" data-opt="' + esc(opt) + '">' +
          '<span class="k">' + String.fromCharCode(65 + i) + "</span>" +
          '<span class="t">' + esc(opt) + "</span>" +
        "</button>"
      ).join("") + "</div>";

      YL.$$(".opt", area).forEach(btn => {
        btn.addEventListener("click", () => {
          if (S.checked) return;
          YL.$$(".opt", area).forEach(b => b.classList.remove("sel"));
          btn.classList.add("sel");
          S.picked = btn.dataset.opt;
          $("#qSubmit").disabled = false;
        });
      });
    } else {
      area.innerHTML =
        '<div class="fillbox" id="fillBox">' +
          '<span class="caret"></span>' +
          '<input id="fillInput" class="val" readonly inputmode="none" autocomplete="off" ' +
            'autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="点这里，用下方键盘输入">' +
          '<span class="kb">⌨︎ 网页键盘</span>' +
        "</div>" +
        '<div class="qhint">提示：只填需要的那一个词，不用写整句。</div>';

      const input = $("#fillInput", area);
      const box = $("#fillBox", area);

      const openKb = () => {
        if (S.checked) return;
        YL.kbd.open(input, {
          allowSpace: true,
          onEnter: () => submit()
        });
        box.classList.add("active");
      };
      box.addEventListener("click", e => {
        e.preventDefault();
        input.focus();
        openKb();
      });
      input.addEventListener("focus", openKb);
      input.addEventListener("input", () => {
        S.picked = input.value;
        $("#qSubmit").disabled = !input.value.trim();
        box.classList.toggle("active", YL.kbd.isOpen());
      });
      S.picked = "";
    }

    // 事件
    $("#qBack", el).addEventListener("click", () => {
      if (!S.results.length) { YL.go("#/unit/" + S.unitId); return; }
      YL.confirm({ title: "退出本次练习？", body: "已经做过的题会保存，但这轮不算完成。", okText: "退出" })
        .then(ok => { if (ok) YL.go("#/unit/" + S.unitId); });
    });

    const submitBtn = $("#qSubmit", el);
    if (!S.picked) submitBtn.disabled = true;
    submitBtn.addEventListener("click", submit);

    startTimer();
  }

  function formatStem(s) {
    // 用 ____ 表示空格，渲染成下划线；换行保留
    return esc(s || "").replace(/_{2,}/g, '<span class="blank"></span>');
  }

  function startTimer() {
    clearTimer();
    qStart = Date.now();
    elapsed = 0;
    updateTimer();
    timerId = setInterval(updateTimer, 1000);
  }

  function updateTimer() {
    elapsed = Math.floor((Date.now() - qStart) / 1000);
    const t = $("#qTimer");
    if (t) t.textContent = YL.clock(elapsed);
  }

  /* =========================================================
     提交与反馈
     ========================================================= */
  function submit() {
    if (!S || S.checked) return;
    const q = S.qs[S.idx];
    const val = S.picked;
    if (val == null || String(val).trim() === "") { YL.toast("先作答再提交哦"); return; }

    S.checked = true;
    clearTimer();
    YL.kbd.close();
    const ok = judge(q, val);
    const sec = Math.max(1, elapsed);

    S.results.push({
      qid: q.id,
      stem: q.stem,
      type: q.type,
      k: q.k,
      ok,
      answer: q.answer,
      explain: q.explain || "",
      point: q.point || "",
      options: q.options || null,
      given: val,
      seconds: sec,
      isVariant: !!q.isVariant
    });
    S.totalSeconds += sec;

    // 选择题上色
    if (q.options && q.options.length) {
      YL.$$(".opt").forEach(b => {
        b.disabled = true;
        if (YL.norm(b.dataset.opt) === YL.norm(q.answer)) b.classList.add("right");
        else if (YL.norm(b.dataset.opt) === YL.norm(val)) b.classList.add("wrong");
      });
    } else {
      const input = $("#fillInput");
      if (input) input.disabled = true;
      const box = $("#fillBox");
      if (box) box.classList.add("locked");
    }

    // 错题入库 / 连对两次自动移出
    saveWrongIfNeeded(q, ok, sec);

    // 反馈
    const g = YL.units.knowledge(S.unit, q.k);
    const fb = $("#feedback");
    fb.innerHTML =
      '<div class="feedback ' + (ok ? "ok" : "bad") + '">' +
        "<h3>" + (ok ? "✅ 答对了" : "❌ 再想想") + "</h3>" +
        '<div class="line"><b>正确答案：</b><span class="en">' + esc(answerText(q)) + "</span></div>" +
        (ok ? "" : '<div class="line"><b>你的答案：</b><span class="en">' + esc(val) + "</span></div>") +
        (q.explain ? '<div class="line"><b>解析：</b>' + esc(q.explain) + "</div>" : "") +
        '<div class="kp"><b>核心知识点｜' + esc(g.title) + "</b><br>" +
          (q.point ? esc(q.point) : (g.points || []).join("；")) +
        "</div>" +
      "</div>";

    // 操作按钮
    const actions = $("#qActions");
    const last = S.idx >= S.qs.length - 1;
    actions.innerHTML =
      '<button class="btn ghost" id="qVariant">🔁 同考点变式</button>' +
      '<button class="btn block" id="qNext">' + (last ? "查看结果" : "下一题") + "</button>";

    $("#qNext").addEventListener("click", next);
    $("#qVariant").addEventListener("click", makeVariant);

    // 答错时把滚动条带到解析
    if (!ok && fb.scrollIntoView) fb.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function makeVariant() {
    const q = S.qs[S.idx];
    const v = YL.variant.make(q, S.unit);
    if (!v) { YL.toast("这个考点暂时没有可生成的变式"); return; }

    // 保留原题的成绩，把当前题替换为变式题，重新做一次
    S.qs[S.idx] = v;
    S.checked = false;
    S.picked = null;
    const el = rootEl;
    renderQuestion(el);
    window.scrollTo({ top: 0, behavior: "smooth" });
    YL.toast("已换成同考点变式题，难度不变");
  }

  function next() {
    S.idx += 1;
    S.checked = false;
    S.picked = null;
    if (S.idx >= S.qs.length) finish();
    else {
      renderQuestion(rootEl);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* =========================================================
     错题
     ========================================================= */
  function saveWrongIfNeeded(q, ok, sec) {
    const old = YL.state.wrong[q.id];

    if (!ok) {
      const entry = {
        qid: q.id,
        unitId: S.unitId,
        grade: S.unit.grade,
        type: q.type,
        k: q.k,
        stem: q.stem,
        options: q.options || null,
        answer: q.answer,
        explain: q.explain || "",
        point: q.point || "",
        count: (old && old.count ? old.count : 0) + 1,
        streak: 0,
        lastAt: Date.now()
      };
      YL.state.wrong[q.id] = entry;
      YL.db.saveWrong(entry).catch(e => console.warn(e));
      return;
    }

    // 答对：连对 2 次自动移出错题本
    if (old) {
      const streak = (old.streak || 0) + 1;
      if (streak >= 2) {
        delete YL.state.wrong[q.id];
        YL.db.removeWrong(q.id).catch(e => console.warn(e));
        YL.toast("这道题连对两次，已移出错题本 👍");
      } else {
        old.streak = streak;
        old.lastAt = Date.now();
        YL.state.wrong[q.id] = old;
        YL.db.saveWrong(old).catch(e => console.warn(e));
      }
    }
  }

  /* =========================================================
     结果页
     ========================================================= */
  async function finish() {
    if (!S) return;
    clearTimer();
    const total = S.results.length;
    const correct = S.results.filter(r => r.ok).length;
    const rate = total ? Math.round((correct / total) * 100) : 0;
    const passed = rate >= Math.round(YL.site.passRate * 100);
    const level = LEVEL_OF[S.mode];

    if (level) {
      await progress.save(S.unitId, level, correct, total, S.totalSeconds);
    }
    try {
      await YL.db.afterSession({
        unitId: S.unitId,
        mode: S.mode,
        correct, total,
        seconds: S.totalSeconds
      });
    } catch (e) { console.warn(e); }

    if (!rootEl) return;
    renderResult(rootEl, { total, correct, rate, passed });
  }

  function renderResult(el, stat) {
    const total = stat ? stat.total : S.results.length;
    const correct = stat ? stat.correct : S.results.filter(r => r.ok).length;
    const rate = stat ? stat.rate : Math.round((correct / Math.max(1, total)) * 100);
    const passed = stat ? stat.passed : rate >= Math.round(YL.site.passRate * 100);
    const level = LEVEL_OF[S.mode];

    const wrongs = S.results.filter(r => !r.ok);
    const medal = rate >= 95 ? "🏆" : rate >= 80 ? "🎉" : rate >= 60 ? "💪" : "🌱";

    el.innerHTML =
      '<div class="result-hero">' +
        '<div class="medal">' + medal + "</div>" +
        '<div class="score">' + rate + "<small>分</small></div>" +
        '<div class="rate">' + esc(S.unit.title) + " · " +
          (S.mode === "grammar" ? "语法专项" : S.mode === "comprehensive" ? "单元综合" : "全部题目") + "</div>" +
        '<div class="mt12">' +
          (passed ? '<span class="chip ok">✓ 本关通过</span>' : '<span class="chip amber">差一点，再练一次</span>') +
          (level ? '<span class="chip line">通过线 ' + Math.round(YL.site.passRate * 100) + "%</span>" : "") +
        "</div>" +
      "</div>" +

      '<div class="stat-grid">' +
        '<div class="stat"><b>' + correct + "/" + total + "</b><span>答对</span></div>" +
        '<div class="stat"><b>' + YL.fmtDur(S.totalSeconds) + "</b><span>用时</span></div>" +
        '<div class="stat"><b>' + wrongs.length + "</b><span>错题</span></div>" +
      "</div>" +

      (wrongs.length ?
        '<div class="card mt16"><div class="card-h"><h2>这一轮错的题</h2>' +
          '<span class="hint">已自动收进错题本</span></div>' +
          wrongs.map(r =>
            '<div class="wrong-item">' +
              '<div class="qmeta"><span class="chip bad">' + esc(r.type) + "</span>" +
                '<span class="chip line">' + esc(YL.units.knowledge(S.unit, r.k).title) + "</span></div>" +
              '<div class="stem">' + formatStem(r.stem) + "</div>" +
              '<div class="ans">正确答案：<b class="en">' + esc(r.answer) + "</b>" +
                (r.explain ? '<div class="muted small mt8">' + esc(r.explain) + "</div>" : "") + "</div>" +
            "</div>"
          ).join("") + "</div>"
        : '<div class="card mt16 center"><div class="empty"><span class="big">🌟</span>全对！这一轮没有错题。</div></div>') +

      '<div class="btn-row mt16">' +
        '<button class="btn ghost" id="rBack">回到单元</button>' +
        '<button class="btn ghost" id="rWrong">去错题本</button>' +
        '<button class="btn block" id="rAgain">再练一次</button>' +
      "</div>";

    $("#rBack").addEventListener("click", () => YL.go("#/unit/" + S.unitId));
    $("#rWrong").addEventListener("click", () => YL.go("#/wrong"));
    $("#rAgain").addEventListener("click", () => {
      const u = S.unitId, m = S.mode;
      destroy();
      YL.go("#/quiz/" + u + "/" + m + "?t=" + Date.now());
    });

    // 通过后提示解锁
    if (passed && !YL.site.allowSkipLock) {
      const order = ["l1", "l2", "l3", "l4"];
      const i = order.indexOf(level);
      if (i >= 0 && i < order.length - 1) {
        setTimeout(() => YL.toast("下一关「" + YL.levelNames[order[i + 1]] + "」已解锁"), 700);
      }
    }
  }

  YL.quiz = {
    render,
    destroy,
    judge,
    start,
    get session() { return S; }
  };

})(window.YL);
