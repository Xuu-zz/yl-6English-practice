/* =============================================================
   dictation.js —— 单词听写（第 1 关）
   -------------------------------------------------------------
   · 自动用浏览器语音播报英文单词（可调间隔、可循环）
   · 用网页键盘输入，避免手机输入法联想
   · 错的词自动进错题本，成绩计入关卡 l1
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;

  let D = null;        // 会话
  let loopTimer = null;
  let rootEl = null;

  function clearLoop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  }

  function destroy() {
    clearLoop();
    if (YL.tts) YL.tts.cancel();
    if (YL.kbd) YL.kbd.close();
    D = null;
  }

  /* ---------------- 设置页 ---------------- */
  function render(el, unitId) {
    rootEl = el;
    const unit = YL.units.get(unitId);
    if (!unit) { el.innerHTML = '<div class="empty">找不到这个单元。</div>'; return; }

    const total = unit.words.length;
    const best = YL.progress.best(unitId, "l1");

    el.innerHTML =
      '<div class="quiz-top">' +
        '<button class="back" id="dBack">←</button>' +
        '<div class="progress"><i style="width:' + best + '%"></i></div>' +
        '<span class="chip ' + (best >= 80 ? "ok" : "line") + '">最好 ' + best + " 分</span>" +
      "</div>" +

      '<div class="card">' +
        '<div class="card-h"><h2>单词听写</h2><span class="hint">' + esc(unit.title) + "</span></div>" +
        '<p class="muted small">听发音 → 用下方键盘拼写单词 → 提交。错的词会自动收进错题本。</p>' +

        '<div class="divider"></div>' +

        '<label class="field"><span>听写范围</span>' +
          '<select class="input" id="dCount">' +
            '<option value="' + total + '">全部 ' + total + " 个</option>" +
            '<option value="10"' + (total <= 10 ? " selected" : "") + ">前 10 个</option>" +
            '<option value="15"' + (total > 10 && total <= 15 ? " selected" : "") + ">前 15 个</option>" +
          "</select></label>" +

        '<label class="field"><span>自动重播间隔</span>' +
          '<select class="input" id="dInterval">' +
            '<option value="3">3 秒（快）</option>' +
            '<option value="5" selected>5 秒（推荐）</option>' +
            '<option value="8">8 秒（慢）</option>' +
            '<option value="0">不自动重播</option>' +
          "</select></label>" +

        '<label class="row" style="gap:10px;margin:6px 0 4px">' +
          '<input type="checkbox" id="dCn" style="width:20px;height:20px">' +
          '<span class="small">显示中文提示（先自己回忆，实在想不起来再看）</span>' +
        "</label>" +

        '<div class="btn-row mt16">' +
          '<button class="btn soft" id="dPreview">🔊 试听一个</button>' +
          '<button class="btn block" id="dStart">开始听写</button>' +
        "</div>" +
      "</div>" +

      (best >= 80 ? '<div class="card center mt16"><div class="empty" style="padding:16px">' +
        "这一关已经通过，再来一次可以刷新最好成绩。</div></div>" : "");

    $("#dBack").addEventListener("click", () => YL.go("#/unit/" + unitId));
    $("#dPreview").addEventListener("click", () => {
      const w = unit.words[0];
      if (w) YL.tts.speak(w.en);
    });
    $("#dStart").addEventListener("click", () => {
      const n = Number($("#dCount").value) || total;
      begin(unit, {
        count: Math.min(n, total),
        interval: Number($("#dInterval").value),
        showCn: $("#dCn").checked
      });
    });
  }

  /* ---------------- 开始 ---------------- */
  function begin(unit, cfg) {
    const words = unit.words.slice(0, cfg.count).map(w => ({
      en: w.en,
      cn: w.cn,
      qid: unit.id + "-w-" + w.en.replace(/\s+/g, "_")
    }));

    D = {
      unit,
      words,
      cfg,
      idx: 0,
      given: "",
      checked: false,
      results: [],
      startAt: Date.now()
    };

    renderStage();
    playCurrent();
  }

  /* ---------------- 听写舞台 ---------------- */
  function renderStage() {
    if (!D) return;
    const w = D.words[D.idx];
    if (!w) return finish();

    const isLast = D.idx >= D.words.length - 1;
    const score = YL.rate(D.results.filter(r => r.ok).length, D.results.length);

    rootEl.innerHTML =
      '<div class="quiz-top">' +
        '<button class="back" id="dQuit">←</button>' +
        '<div class="progress"><i style="width:' + Math.round((D.idx / D.words.length) * 100) + '%"></i></div>' +
        '<span class="chip line">' + (D.idx + 1) + " / " + D.words.length + "</span>" +
      "</div>" +

      '<div class="dictation-stage">' +
        '<div class="idx">DICTATION ' + (D.idx + 1) + "</div>" +
        '<div class="bigword" id="dWord">' + (D.checked ? '<span class="en">' + esc(w.en) + "</span>" : "🔊 听发音") + "</div>" +
        '<div class="cn">' + (D.cfg.showCn || D.checked ? esc(w.cn) : "（听不清可以点「再听一次」）") + "</div>" +

        '<div class="dictation-controls">' +
          '<button class="btn soft sm" id="dPlay">🔊 再听一次</button>' +
          '<button class="btn ghost sm" id="dLoop">' + (loopTimer ? "⏸ 停止循环" : "🔁 循环播放") + "</button>" +
        "</div>" +

        '<div class="dictation-input">' +
          '<div class="fillbox" id="dFill">' +
            '<span class="caret"></span>' +
            '<input id="dInput" class="val" readonly inputmode="none" autocomplete="off" ' +
              'autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="点这里输入单词">' +
            '<span class="kb">⌨︎</span>' +
          "</div>" +
        "</div>" +

        '<div class="btn-row mt16" style="justify-content:center">' +
          '<button class="btn block" id="dSubmit" style="max-width:260px">提交</button>' +
        "</div>" +
        '<div id="dFeedback"></div>' +
      "</div>" +

      '<div class="mt12 center muted small">' + (score ? "本轮正确率 " + score + "%" : "每题都有计时，慢慢来") + "</div>";

    const input = $("#dInput");
    const openKb = () => {
      if (D.checked) return;
      YL.kbd.open(input, { allowSpace: true, onEnter: submit });
      $("#dFill").classList.add("active");
    };
    $("#dFill").addEventListener("click", e => { e.preventDefault(); input.focus(); openKb(); });
    input.addEventListener("focus", openKb);
    input.addEventListener("input", () => {
      D.given = input.value;
      $("#dSubmit").disabled = !input.value.trim();
    });

    $("#dSubmit").addEventListener("click", submit);
    $("#dPlay").addEventListener("click", playCurrent);
    $("#dLoop").addEventListener("click", toggleLoop);
    $("#dQuit").addEventListener("click", () => {
      const unitId = D.unit.id;
      YL.confirm({ title: "退出听写？", body: "这一轮不会记成绩。", okText: "退出" })
        .then(ok => { if (ok) { destroy(); YL.go("#/unit/" + unitId); } });
    });

    if (!D.given) $("#dSubmit").disabled = true;
  }

  function playCurrent() {
    if (!D) return;
    const w = D.words[D.idx];
    if (w) YL.tts.speak(w.en, { rate: 0.8 });
  }

  function toggleLoop() {
    if (loopTimer) { clearLoop(); }
    else if (D && D.cfg.interval > 0) {
      loopTimer = setInterval(playCurrent, D.cfg.interval * 1000);
    }
    const btn = $("#dLoop");
    if (btn) btn.textContent = loopTimer ? "⏸ 停止循环" : "🔁 循环播放";
  }

  /* ---------------- 提交 ---------------- */
  function submit() {
    if (!D || D.checked) return;
    const w = D.words[D.idx];
    const val = (D.given || "").trim();
    if (!val) { YL.toast("先拼写再提交"); return; }

    D.checked = true;
    clearLoop();
    YL.kbd.close();

    const ok = YL.norm(val) === YL.norm(w.en);
    D.results.push({ qid: w.qid, en: w.en, cn: w.cn, ok, given: val });

    // 错题记录
    if (!ok) {
      const old = YL.state.wrong[w.qid];
      const entry = {
        qid: w.qid,
        unitId: D.unit.id,
        grade: D.unit.grade,
        type: "单词听写",
        k: "w",
        stem: "听写：" + w.cn,
        options: null,
        answer: w.en,
        explain: "「" + w.cn + "」的英文是 " + w.en + "。",
        point: "本单元核心词汇拼写",
        count: (old && old.count ? old.count : 0) + 1,
        streak: 0,
        lastAt: Date.now()
      };
      YL.state.wrong[w.qid] = entry;
      YL.db.saveWrong(entry).catch(e => console.warn(e));
    } else if (YL.state.wrong[w.qid]) {
      const old = YL.state.wrong[w.qid];
      old.streak = (old.streak || 0) + 1;
      if (old.streak >= 2) {
        delete YL.state.wrong[w.qid];
        YL.db.removeWrong(w.qid).catch(e => {});
      } else {
        YL.db.saveWrong(old).catch(e => {});
      }
    }

    // 反馈
    const fb = $("#dFeedback");
    fb.innerHTML =
      '<div class="feedback ' + (ok ? "ok" : "bad") + '" style="margin-top:16px;text-align:left">' +
        "<h3>" + (ok ? "✅ 写对了" : "❌ 拼写不对") + "</h3>" +
        '<div class="line"><b>正确拼写：</b><span class="en" style="font-size:20px">' + esc(w.en) + "</span></div>" +
        (ok ? "" : '<div class="line"><b>你写的：</b><span class="en">' + esc(val) + "</span></div>") +
        '<div class="line muted">' + esc(w.cn) + "</div>" +
      "</div>";

    const isLast = D.idx >= D.words.length - 1;
    const actions = document.createElement("div");
    actions.className = "btn-row mt12";
    actions.style.justifyContent = "center";
    actions.innerHTML = '<button class="btn block" id="dNext" style="max-width:260px">' +
      (isLast ? "看结果" : "下一个词") + "</button>";
    fb.appendChild(actions);

    $("#dNext").addEventListener("click", () => {
      D.idx += 1;
      D.given = "";
      D.checked = false;
      if (D.idx >= D.words.length) finish();
      else { renderStage(); playCurrent(); }
    });

    // 写对自动进入下一个词（写错时停下来看正确答案）
    if (ok) {
      setTimeout(() => {
        if (!D || !D.checked) return;
        const btn = $("#dNext");
        if (btn) btn.click();
      }, 1200);
    }
  }

  /* ---------------- 结果 ---------------- */
  async function finish() {
    if (!D) return;
    clearLoop();
    YL.kbd.close();

    const total = D.results.length;
    const correct = D.results.filter(r => r.ok).length;
    const rate = YL.rate(correct, total);
    const seconds = Math.round((Date.now() - D.startAt) / 1000);
    const unitId = D.unit.id;
    const unitTitle = D.unit.title;
    const wrongs = D.results.filter(r => !r.ok);

    await YL.progress.save(unitId, "l1", correct, total, seconds);
    try {
      await YL.db.afterSession({ unitId, mode: "dictation", correct, total, seconds });
    } catch (e) { console.warn(e); }

    if (!rootEl) return;

    const passed = rate >= Math.round(YL.site.passRate * 100);
    const medal = rate >= 95 ? "🏆" : rate >= 80 ? "🎉" : rate >= 60 ? "💪" : "🌱";

    rootEl.innerHTML =
      '<div class="result-hero">' +
        '<div class="medal">' + medal + "</div>" +
        '<div class="score">' + rate + "<small>分</small></div>" +
        '<div class="rate">单词听写 · ' + esc(unitTitle) + "</div>" +
        '<div class="mt12">' + (passed ? '<span class="chip ok">✓ 本关通过</span>'
          : '<span class="chip amber">还差一点，再听一遍</span>') + "</div>" +
      "</div>" +

      '<div class="stat-grid">' +
        '<div class="stat"><b>' + correct + "/" + total + "</b><span>写对</span></div>" +
        '<div class="stat"><b>' + YL.fmtDur(seconds) + "</b><span>用时</span></div>" +
        '<div class="stat"><b>' + wrongs.length + "</b><span>错词</span></div>" +
      "</div>" +

      (wrongs.length ? '<div class="card mt16"><div class="card-h"><h2>写错的词</h2>' +
        '<span class="hint">已收进错题本</span></div>' +
        wrongs.map(r =>
          '<div class="word"><span class="spk" data-say="' + esc(r.en) + '">🔊</span>' +
            '<span class="w-en">' + esc(r.en) + "</span>" +
            '<span class="w-cn">' + esc(r.cn) + "</span></div>"
        ).join("") + "</div>"
        : '<div class="card mt16 center"><div class="empty"><span class="big">🌟</span>全部写对，太棒了！</div></div>') +

      '<div class="btn-row mt16">' +
        '<button class="btn ghost" id="dBackUnit">回到单元</button>' +
        '<button class="btn block" id="dAgain">再听一遍</button>' +
      "</div>";

    YL.$$("[data-say]").forEach(b => b.addEventListener("click", () => YL.tts.speak(b.dataset.say)));

    const u = unitId;
    $("#dBackUnit").addEventListener("click", () => YL.go("#/unit/" + u));
    $("#dAgain").addEventListener("click", () => { destroy(); YL.go("#/dictation/" + u + "?t=" + Date.now()); });

    D = null;
  }

  YL.dictation = { render, destroy };

})(window.YL);
