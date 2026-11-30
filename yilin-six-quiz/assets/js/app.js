/* =============================================================
   app.js —— 入口：路由 + 页面
   -------------------------------------------------------------
   页面（hash 路由）：
     #/login              登录 / 注册
     #/home               首页
     #/book               资料包（单元列表）
     #/practice           刷题入口
     #/unit/6a-u1         单元主页（资料 + 四个关卡）
     #/quiz/6a-u1/grammar 刷题（quiz.js）
     #/dictation/6a-u1    单词听写（dictation.js）
     #/speaking/6a-u1     口语练习（speaking.js）
     #/wrong              错题本（wrongbook.js）
     #/class              班级（classroom.js）
     #/me                 账号与同步
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;
  const view = () => $("#view");

  /* =========================================================
     启动
     ========================================================= */
  async function boot() {
    // 1) 载入题库
    try {
      await YL.units.load();
    } catch (e) {
      console.error(e);
      view().innerHTML = '<div class="card"><div class="empty"><span class="big">📚</span>' +
        esc(e.message) + "</div></div>";
      return;
    }

    // 2) 载入账号
    try {
      await YL.auth.init();
    } catch (e) {
      console.warn(e);
    }

    YL.state.grade = YL.store.get("grade", "6a");
    YL.state.ready = true;

    YL.auth.onChange(() => {
      updateUserChip();
      route();
    });

    window.addEventListener("hashchange", route);
    document.addEventListener("click", onNavClick);
    route();
  }

  /* =========================================================
     路由
     ========================================================= */
  function currentPath() {
    const h = location.hash.replace(/^#/, "") || "/home";
    return h.split("?")[0];
  }

  function go(hash) {
    if (location.hash === hash) { route(); return; }
    location.hash = hash;
  }
  YL.go = go;

  function leave() {
    try { YL.quiz.destroy(); } catch (e) {}
    try { YL.dictation.destroy(); } catch (e) {}
    try { YL.speaking.destroy(); } catch (e) {}
    try { YL.classroom.destroy(); } catch (e) {}
    try { YL.tts.cancel(); } catch (e) {}
    try { YL.kbd.close(); } catch (e) {}
  }

  function route() {
    if (!YL.state.ready) return;
    leave();

    const path = currentPath();
    const parts = path.split("/").filter(Boolean);
    const el = view();

    // 未登录：只放行 login / home
    const needAuth = ["unit", "quiz", "dictation", "speaking", "wrong", "me", "practice"].indexOf(parts[0]) >= 0;
    if (!YL.state.user && needAuth) {
      YL._afterLogin = location.hash;
      el.innerHTML = "";
      return renderLogin(el, "请先登录，再开始练习。");
    }

    switch (parts[0]) {
      case "login":
        YL._afterLogin = null;   // 手动进登录页时，清掉之前的跳转目标
        return renderLogin(el);
      case "book": return renderBook(el);
      case "practice": return renderPractice(el);
      case "unit": return renderUnit(el, parts[1]);
      case "quiz": return renderQuiz(el, parts[1], parts[2]);
      case "dictation": return renderDictation(el, parts[1]);
      case "speaking": return renderSpeaking(el, parts[1]);
      case "wrong": return YL.wrongbook.render(el);
      case "class": return renderClass(el);
      case "me": return renderMe(el);
      case "home":
      default: return renderHome(el);
    }
  }

  function onNavClick(e) {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const key = nav.dataset.nav;
      const map = { home: "#/home", book: "#/book", quiz: "#/practice", wrong: "#/wrong", class: "#/class", me: "#/me" };
      if (map[key]) { e.preventDefault(); go(map[key]); }
    }
  }

  function setActive(key) {
    YL.$$("[data-nav]").forEach(b => {
      b.classList.toggle("on", b.dataset.nav === key &&
        (b.parentElement.id === "tabbar" || b.parentElement.id === "topnav"));
    });
    document.body.classList.toggle("grade-6b", YL.state.grade === "6b");
  }

  function updateUserChip() {
    const p = YL.state.profile;
    $("#userAv").textContent = p && p.name ? p.name.slice(0, 1) : "游";
    $("#userNm").textContent = p ? (p.name || "我的账号") : "登录";
  }

  /* =========================================================
     登录 / 注册
     ========================================================= */
  let loginTab = "in";

  function renderLogin(el, tip) {
    setActive("");
    const demo = !YL.auth.hasFirebaseConfig();

    el.innerHTML =
      '<div class="card" style="max-width:520px;margin:0 auto">' +
        '<div class="card-h"><h2>欢迎来到英语闯关台</h2>' +
          '<span class="chip ' + (demo ? "amber" : "ok") + '">' + (demo ? "演示模式" : "云端同步") + "</span></div>" +

        (tip ? '<p class="small" style="color:var(--amber);margin-bottom:10px">' + esc(tip) + "</p>" : "") +

        '<div class="seg" id="loginSeg" style="margin-bottom:16px">' +
          '<button data-tab="in"' + (loginTab === "in" ? ' class="on"' : "") + ">登录</button>" +
          '<button data-tab="up"' + (loginTab === "up" ? ' class="on"' : "") + ">注册新账号</button>" +
        "</div>" +

        '<div id="loginForm"></div>' +

        (demo ?
          '<div class="divider"></div>' +
          '<div class="small muted">当前没有配置 Firebase，账号和数据只保存在这台设备的浏览器里。想多端同步，按 README 第 3 节填好 <b>assets/js/firebase-config.js</b> 即可。</div>'
          : '<div class="divider"></div><div class="small muted">已连接 Firebase。换设备登录同一个邮箱，进度和错题会自动同步。</div>') +
      "</div>";

    YL.$$("#loginSeg button", el).forEach(b => {
      b.addEventListener("click", () => { loginTab = b.dataset.tab; renderLogin(el, tip); });
    });

    paintForm(el);
  }

  function paintForm(el) {
    const box = $("#loginForm", el);
    const isUp = loginTab === "up";
    const allow = (YL.site.teacherEmails || []).length > 0;

    box.innerHTML =
      (isUp ?
        '<label class="field"><span>姓名（显示在排行榜上）</span>' +
          '<input class="input" id="fName" maxlength="12" placeholder="例如 王小明"></label>' : "") +

      '<label class="field"><span>邮箱</span>' +
        '<input class="input" id="fEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></label>' +

      '<label class="field"><span>密码</span>' +
        '<input class="input" id="fPwd" type="password" autocomplete="' + (isUp ? "new-password" : "current-password") + '" placeholder="至少 6 位"></label>' +

      (isUp ?
        '<label class="field"><span>身份</span>' +
          '<select class="input" id="fRole">' +
            '<option value="student">我是学生</option>' +
            '<option value="teacher">我是教师</option>' +
          "</select>" +
          (allow ? '<div class="small muted" style="margin-top:-8px;margin-bottom:10px">只有名单内的邮箱会被识别为教师。</div>'
                 : '<div class="small muted" style="margin-top:-8px;margin-bottom:10px">教师账号可以创建班级、查看全班数据；学生账号用邀请码加入班级。</div>') +
        "</label>" : "") +

      (isUp ?
        '<label class="field"><span>班级邀请码（选填）</span>' +
          '<input class="input" id="fCode" maxlength="8" placeholder="有就填，没有可以以后再加" style="letter-spacing:3px"></label>' : "") +

      '<div id="loginErr" class="small" style="color:var(--bad);min-height:20px"></div>' +

      '<button class="btn block mt8" id="loginBtn">' + (isUp ? "注册并进入" : "登录") + "</button>" +

      '<div class="center small muted mt12">' +
        (isUp ? "注册即表示同意：本网站只用于英语练习，不收集与学习无关的信息。"
              : "忘记密码？云端模式可在登录页用 Firebase 的重置邮件找回。") +
      "</div>";

    $("#loginBtn", box).addEventListener("click", async () => {
      const btn = $("#loginBtn", box);
      const err = $("#loginErr", box);
      err.textContent = "";

      const email = ($("#fEmail", box).value || "").trim();
      const pwd = $("#fPwd", box).value || "";
      if (!email || !pwd) { err.textContent = "邮箱和密码都要填。"; return; }

      btn.disabled = true;
      btn.textContent = isUp ? "注册中…" : "登录中…";

      try {
        if (isUp) {
          await YL.auth.signUp({
            name: ($("#fName", box).value || "").trim(),
            email, password: pwd,
            role: ($("#fRole", box) && $("#fRole", box).value) || "student",
            inviteCode: ($("#fCode", box) && $("#fCode", box).value.trim().toUpperCase()) || ""
          });
        } else {
          await YL.auth.signIn(email, pwd);
        }
        YL.toast(isUp ? "账号创建成功" : "登录成功");
        const next = YL._afterLogin || "#/home";
        YL._afterLogin = null;
        go(next);
      } catch (e) {
        err.textContent = e.message || "操作失败";
        btn.disabled = false;
        btn.textContent = isUp ? "注册并进入" : "登录";
      }
    });

    // 回车提交
    YL.$$("input", box).forEach(inp => {
      inp.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); $("#loginBtn", box).click(); }
      });
    });
  }

  /* =========================================================
     首页
     ========================================================= */
  function renderHome(el) {
    setActive("home");
    const p = YL.state.profile;
    const st = (p && p.stats) || { correct: 0, total: 0, seconds: 0, sessions: 0 };
    const acc = st.total ? Math.round((st.correct / st.total) * 100) : 0;
    const passed = YL.units.all().reduce((s, u) => s + YL.progress.passedCount(u.id), 0);
    const wrongN = Object.keys(YL.state.wrong || {}).length;
    const units = YL.units.grade(YL.state.grade);

    el.innerHTML =
      '<div class="hero">' +
        '<div class="hero-main">' +
          '<div class="kicker">YL ENGLISH · GRADE 6</div>' +
          '<h2>' + (p ? esc(p.name) + "，今天也来闯一关吧" : "六年级英语，一关一关来") + "</h2>" +
          '<p>单词听写 · 语法专项 · 单元综合 · 口语朗读，错题自动收集。</p>' +
          '<div class="hero-stats">' +
            '<div><b>' + st.total + "</b><span>累计做题</span></div>" +
            '<div><b>' + acc + "%</b><span>正确率</span></div>" +
            '<div><b>' + passed + "</b><span>已过关卡</span></div>" +
            '<div><b>' + wrongN + "</b><span>错题在库</span></div>" +
          "</div>" +
        "</div>" +

        '<div class="card" style="display:flex;flex-direction:column;justify-content:space-between">' +
          '<div>' +
            '<div class="card-h"><h2>今日建议</h2><span class="hint">约 15 分钟</span></div>' +
            '<p class="small muted">' + suggestText() + "</p>" +
          "</div>" +
          '<div class="btn-row mt12">' +
            (p ? '<button class="btn block" data-go="' + suggestLink() + '">开始今天的练习</button>'
               : '<button class="btn block" data-go="#/login">登录 / 注册</button>') +
          "</div>" +
        "</div>" +
      "</div>" +

      '<div class="grade-switch mt16">' +
        gradeBtn("6a", "六年级上册", "8 个单元 · 过去时 · will · 感叹句") +
        gradeBtn("6b", "六年级下册", "8 个单元 · 习惯 · 安全 · 梦想") +
      "</div>" +

      '<div class="quick">' +
        quickBtn("🎧", "单词听写", "听音拼写，自动判分", "#/practice") +
        quickBtn("✏️", "语法专项", "每个单元一个考点", "#/practice") +
        quickBtn("📘", "资料包", "单词 / 短语 / 语法", "#/book") +
        quickBtn("🚩", "错题本", wrongN ? wrongN + " 道待复习" : "做错自动收集", "#/wrong") +
      "</div>" +

      '<div class="card mt16">' +
        '<div class="card-h"><h2>' + (YL.state.grade === "6a" ? "六上" : "六下") + ' 单元</h2>' +
          '<span class="hint">' + units.length + " 个单元</span></div>" +
        '<div class="units">' + units.map(unitCard).join("") + "</div>" +
      "</div>" +

      '<div class="card mt16">' +
        '<div class="card-h"><h2>账号与同步</h2>' +
          '<span class="chip ' + (YL.state.mode === "cloud" ? "ok" : "amber") + '">' +
            (YL.state.mode === "cloud" ? "云端同步中" : "本机演示") + "</span></div>" +
        '<p class="small muted">' + (YL.state.mode === "cloud"
          ? "做题记录、错题、闯关进度、背诵记录都跟着账号走，手机 / 平板 / 电脑登录同一个邮箱即可。"
          : "当前数据只存在这台设备。按 README 填好 Firebase 配置后，就能多端同步、用班级功能。") + "</p>" +
      "</div>" +

      '<p class="center small muted mt24">译林版六年级英语 · 单元资料与题库可在 data/ 目录按格式扩展</p>';

    bindCommon(el);
  }

  function suggestText() {
    if (!YL.state.user) return "先用邮箱注册一个账号，进度才能保存下来。";
    if (YL.state.profile && YL.state.profile.role === "teacher") {
      return "你是教师账号：去「班级」创建班级、把邀请码发给学生，就能看到全班的进度与薄弱知识点。";
    }
    const units = YL.units.grade(YL.state.grade);
    for (const u of units) {
      for (const lv of ["l1", "l2", "l3", "l4"]) {
        if (!YL.progress.passed(u.id, lv)) {
          const name = YL.levelNames[lv];
          return "先从「" + u.title + "」的" + name + "开始，这一关还没拿到 " +
            Math.round(YL.site.passRate * 100) + " 分。";
        }
      }
    }
    return "八个单元都过关了，可以复习错题，或者去班级排行榜看看。";
  }

  function suggestLink() {
    if (YL.state.profile && YL.state.profile.role === "teacher") return "#/class";
    const units = YL.units.grade(YL.state.grade);
    for (const u of units) {
      for (const lv of ["l1", "l2", "l3", "l4"]) {
        if (!YL.progress.passed(u.id, lv)) {
          if (lv === "l1") return "#/dictation/" + u.id;
          if (lv === "l4") return "#/speaking/" + u.id;
          return "#/quiz/" + u.id + "/" + (lv === "l2" ? "grammar" : "comprehensive");
        }
      }
    }
    return "#/wrong";
  }

  function gradeBtn(g, title, sub) {
    return '<button class="grade-btn' + (YL.state.grade === g ? " on" : "") + '" data-grade="' + g + '">' +
      "<b>" + title + "</b><span>" + sub + "</span></button>";
  }

  function quickBtn(ico, title, sub, href) {
    return '<button data-go="' + href + '">' +
      '<span class="ico">' + ico + "</span>" +
      "<span><b>" + title + "</b><small>" + sub + "</small></span>" +
    "</button>";
  }

  function unitCard(u) {
    const done = YL.progress.passedCount(u.id);
    const dots = ["l1", "l2", "l3", "l4"].map(l =>
      '<span style="width:7px;height:7px;border-radius:50%;background:' +
      (YL.progress.passed(u.id, l) ? "var(--ok)" : "var(--line-2)") + '"></span>').join("");

    return '<button class="unit-card" data-go="#/unit/' + u.id + '">' +
      '<span class="unit-no">U' + u.no + "</span>" +
      '<span class="unit-info">' +
        "<b>" + esc(u.title) + "</b>" +
        '<span class="cn">' + esc(u.titleCn || "") + "</span>" +
        '<span class="unit-meta">' +
          '<span class="chip line">' + u.words.length + " 词</span>" +
          '<span class="chip line">' + u.phrases.length + " 短语</span>" +
          '<span class="chip ' + (done === 4 ? "ok" : "brand") + '">' + (done === 4 ? "已通关" : done + "/4 关") + "</span>" +
        "</span>" +
      "</span>" +
      '<span class="row" style="gap:4px">' + dots + "</span>" +
      '<span class="unit-arrow">›</span>' +
    "</button>";
  }

  /* =========================================================
     资料包 / 刷题入口
     ========================================================= */
  function renderBook(el) {
    setActive("book");
    const units = YL.units.grade(YL.state.grade);

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>单元资料包</h2><span class="hint">先看懂，再刷题</span></div>' +
        '<p class="small muted">每个单元都有：单词表（可点读、可打背诵卡）、短语汇总、核心语法知识点。</p>' +
        '<div class="grade-switch mt12">' +
          gradeBtn("6a", "六年级上册", "U1–U8") + gradeBtn("6b", "六年级下册", "U1–U8") +
        "</div>" +
      "</div>" +
      '<div class="card mt16"><div class="units">' + units.map(u =>
        '<button class="unit-card" data-go="#/unit/' + u.id + '?tab=words">' +
          '<span class="unit-no">U' + u.no + "</span>" +
          '<span class="unit-info"><b>' + esc(u.title) + "</b>" +
            '<span class="cn">' + esc(u.titleCn || "") + "</span>" +
            '<span class="unit-meta"><span class="chip line">单词 ' + u.words.length + "</span>" +
            '<span class="chip line">语法 ' + u.grammar.length + "</span></span>" +
          "</span><span class=\"unit-arrow\">›</span>" +
        "</button>").join("") + "</div></div>";

    bindCommon(el);
  }

  function renderPractice(el) {
    setActive("quiz");
    const units = YL.units.grade(YL.state.grade);

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>刷题</h2><span class="hint">四个关卡，从听写开始</span></div>' +
        '<div class="grade-switch">' +
          gradeBtn("6a", "六年级上册", "U1–U8") + gradeBtn("6b", "六年级下册", "U1–U8") +
        "</div>" +
      "</div>" +

      '<div class="mt16">' + units.map(u => {
        const lv = ["l1", "l2", "l3", "l4"].map(l => {
          const best = YL.progress.best(u.id, l);
          const map = {
            l1: ["#/dictation/" + u.id, "🎧", "听写"],
            l2: ["#/quiz/" + u.id + "/grammar", "✏️", "语法"],
            l3: ["#/quiz/" + u.id + "/comprehensive", "📘", "综合"],
            l4: ["#/speaking/" + u.id, "🗣", "口语"]
          }[l];
          const on = best > 0;
          return '<button class="btn ' + (on ? "soft" : "ghost") + ' sm" data-go="' + map[0] + '" style="flex:1">' +
            map[1] + " " + map[2] + (on ? " " + best : "") + "</button>";
        }).join("");

        return '<div class="card" style="padding:14px">' +
          '<div class="row">' +
            '<span class="unit-no" style="width:38px;height:38px;border-radius:11px">U' + u.no + "</span>" +
            '<span style="flex:1;min-width:0"><b style="display:block;font-size:15px">' + esc(u.title) + "</b>" +
              '<span class="small muted">' + esc(u.titleCn || "") + "</span></span>" +
            '<button class="btn ghost sm" data-go="#/unit/' + u.id + '">资料</button>' +
          "</div>" +
          '<div class="btn-row mt12">' + lv + "</div>" +
        "</div>";
      }).join("") + "</div>";

    bindCommon(el);
  }

  /* =========================================================
     单元页
     ========================================================= */
  function renderUnit(el, unitId) {
    setActive("book");
    const u = YL.units.get(unitId);
    if (!u) { el.innerHTML = '<div class="card"><div class="empty">没有这个单元。</div></div>'; return; }

    if (YL.state.grade !== u.grade) {
      YL.state.grade = u.grade;
      YL.store.set("grade", u.grade);
      document.body.classList.toggle("grade-6b", u.grade === "6b");
    }

    const tab = (location.hash.split("?")[1] || "").replace("tab=", "") || "words";
    const recite = (YL.state.recite[u.id] || {}).items || [];

    el.innerHTML =
      '<button class="btn ghost sm mb12" id="uBack">← 返回单元列表</button>' +

      '<div class="unit-head">' +
        '<div class="no">UNIT ' + u.no + " · " + (u.grade === "6a" ? "六上" : "六下") + "</div>" +
        '<h2 class="en">' + esc(u.title) + "</h2>" +
        '<div class="cn">' + esc(u.titleCn || "") + "</div>" +
        (u.bigQuestion ? '<div class="bq">Big question: ' + esc(u.bigQuestion) + "</div>" : "") +
      "</div>" +

      '<div class="levels mt16">' + levelRows(u) + "</div>" +

      '<div class="tabs" id="uTabs">' +
        tabBtn("words", "单词 " + u.words.length, tab) +
        tabBtn("phrases", "短语 " + u.phrases.length, tab) +
        tabBtn("grammar", "语法 " + u.grammar.length, tab) +
        tabBtn("recite", "背诵 " + recite.length + "/" + (u.words.length + u.phrases.length), tab) +
      "</div>" +

      '<div id="uBody"></div>';

    $("#uBack").addEventListener("click", () => go("#/book"));
    YL.$$("#uTabs button").forEach(b => {
      b.addEventListener("click", () => go("#/unit/" + u.id + "?tab=" + b.dataset.tab));
    });

    const body = $("#uBody");
    if (tab === "phrases") renderPhrases(body, u, recite);
    else if (tab === "grammar") renderGrammar(body, u);
    else if (tab === "recite") renderRecite(body, u, recite);
    else renderWords(body, u, recite);

    YL.$$("[data-level]", el).forEach(b => {
      b.addEventListener("click", () => {
        if (b.disabled) {
          YL.toast("先通过前一关才能解锁这一关（可在 firebase-config.js 里关掉限制）");
          return;
        }
        go(b.dataset.level);
      });
    });

    bindCommon(el);
  }

  function tabBtn(id, label, cur) {
    return '<button data-tab="' + id + '"' + (cur === id ? ' class="on"' : "") + ">" + esc(label) + "</button>";
  }

  function levelRows(u) {
    const order = ["l1", "l2", "l3", "l4"];
    const target = {
      l1: "#/dictation/" + u.id,
      l2: "#/quiz/" + u.id + "/grammar",
      l3: "#/quiz/" + u.id + "/comprehensive",
      l4: "#/speaking/" + u.id
    };
    const desc = {
      l1: u.words.length + " 个单词 · 听音拼写",
      l2: u.questions.grammar.length + " 题 · " + (u.grammar[0] ? u.grammar[0].title : "语法专项"),
      l3: u.questions.comprehensive.length + " 题 · 单元综合",
      l4: u.speaking.length + " 句 · 点读跟读"
    };
    const icon = { l1: "🎧", l2: "✏️", l3: "📘", l4: "🗣" };

    return order.map((l, i) => {
      const best = YL.progress.best(u.id, l);
      const passed = YL.progress.passed(u.id, l);
      const unlocked = YL.progress.unlocked(u.id, l);
      return '<button class="level' + (passed ? " done" : "") + '" data-level="' + target[l] + '"' +
        (unlocked ? "" : " disabled") + ">" +
        '<span class="n">' + (unlocked ? icon[l] : "🔒") + "</span>" +
        '<span class="t"><b>第 ' + (i + 1) + " 关 · " + YL.levelNames[l] + "</b>" +
          "<small>" + esc(desc[l]) + "</small></span>" +
        '<span class="st">' + (passed ? "✓ " + best + "分" : best ? best + "分" : "未开始") + "</span>" +
      "</button>";
    }).join("");
  }

  function renderWords(body, u, recite) {
    body.innerHTML =
      '<div class="wordlist">' + u.words.map((w, i) => {
        const key = "w:" + w.en;
        const on = recite.indexOf(key) >= 0;
        return '<div class="word">' +
          '<button class="spk" data-say="' + esc(w.en) + '">🔊</button>' +
          '<span class="w-en">' + (i + 1) + ". " + esc(w.en) + "</span>" +
          '<span class="w-cn">' + esc(w.cn) + "</span>" +
          '<button class="mark' + (on ? " on" : "") + '" data-recite="' + esc(key) + '">✓</button>' +
        "</div>";
      }).join("") + "</div>" +
      '<p class="small muted center mt12">点 🔊 听发音，点 ✓ 打背诵卡（会随账号同步）</p>';

    bindRecite(body, u);
  }

  function renderPhrases(body, u, recite) {
    if (!u.phrases.length) { body.innerHTML = '<div class="empty">这个单元还没有短语表。</div>'; return; }
    body.innerHTML =
      '<div class="wordlist">' + u.phrases.map((p, i) => {
        const key = "p:" + p.en;
        const on = recite.indexOf(key) >= 0;
        return '<div class="word phrase">' +
          '<button class="spk" data-say="' + esc(p.en) + '">🔊</button>' +
          '<span class="w-en">' + (i + 1) + ". " + esc(p.en) +
            (p.eg ? '<span class="small muted" style="font-family:var(--zh);display:block">' + esc(p.eg) + "</span>" : "") +
          "</span>" +
          '<span class="w-cn">' + esc(p.cn) + "</span>" +
          '<button class="mark' + (on ? " on" : "") + '" data-recite="' + esc(key) + '">✓</button>' +
        "</div>";
      }).join("") + "</div>";
    bindRecite(body, u);
  }

  function renderGrammar(body, u) {
    if (!u.grammar.length) { body.innerHTML = '<div class="empty">这个单元还没有语法卡。</div>'; return; }
    body.innerHTML = u.grammar.map(g =>
      '<div class="grammar-card">' +
        "<h3>" + esc(g.title) + "</h3>" +
        '<ul>' + (g.points || []).map(p => "<li>" + esc(p) + "</li>").join("") + "</ul>" +
        (g.example ? '<div class="eg">' + esc(g.example) + "</div>" : "") +
        (g.pitfall ? '<div class="pit">易错提醒：' + esc(g.pitfall) + "</div>" : "") +
        '<div class="btn-row mt12">' +
          '<button class="btn ghost sm" data-go="#/quiz/' + u.id + '/grammar">练这个考点</button>' +
        "</div>" +
      "</div>"
    ).join("");
    bindCommon(body);
  }

  function renderRecite(body, u, recite) {
    const total = u.words.length + u.phrases.length;
    const done = recite.length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    body.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>背诵打卡</h2><span class="hint">' + done + " / " + total + "</span></div>" +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<p class="small muted mt12">在「单词 / 短语」页点 ✓ 就算背过一项。全部背完，这个单元的资料就吃透了。</p>' +
        '<div class="btn-row mt12">' +
          '<button class="btn ghost sm" id="rAll">全部标记</button>' +
          '<button class="btn ghost sm" id="rNone">全部取消</button>' +
        "</div>" +
      "</div>";

    $("#rAll").addEventListener("click", () => setRecite(u, allKeys(u)));
    $("#rNone").addEventListener("click", () => setRecite(u, []));
  }

  function allKeys(u) {
    return u.words.map(w => "w:" + w.en).concat(u.phrases.map(p => "p:" + p.en));
  }

  function bindRecite(body, u) {
    YL.$$("[data-say]", body).forEach(b => {
      b.addEventListener("click", () => {
        YL.tts.speak(b.dataset.say, { rate: 0.85 });
        b.style.background = "var(--brand)";
        b.style.color = "#fff";
        setTimeout(() => { b.style.background = ""; b.style.color = ""; }, 600);
      });
    });

    YL.$$("[data-recite]", body).forEach(b => {
      b.addEventListener("click", () => {
        const key = b.dataset.recite;
        const cur = ((YL.state.recite[u.id] || {}).items || []).slice();
        const i = cur.indexOf(key);
        if (i >= 0) cur.splice(i, 1);
        else cur.push(key);
        setRecite(u, cur, b);
      });
    });
  }

  async function setRecite(u, items, btn) {
    YL.state.recite[u.id] = { items, updatedAt: Date.now() };
    try { await YL.db.saveRecite(u.id, items); } catch (e) { console.warn(e); }
    if (btn) btn.classList.toggle("on", items.indexOf(btn.dataset.recite) >= 0);
    // 如果在背诵页，刷新进度条
    const bar = YL.$("#uBody .bar i");
    if (bar) {
      const total = u.words.length + u.phrases.length;
      bar.style.width = Math.round((items.length / Math.max(1, total)) * 100) + "%";
    }
    const hint = YL.$("#uBody .card-h .hint");
    if (hint && hint.textContent.indexOf("/") > 0) hint.textContent = items.length + " / " + (u.words.length + u.phrases.length);
  }

  /* =========================================================
     其它模块路由
     ========================================================= */
  function renderQuiz(el, unitId, mode) {
    setActive("quiz");
    if (!unitId) { go("#/practice"); return; }
    el.innerHTML = '<div class="card"><div class="empty">准备题目…</div></div>';
    YL.quiz.render(el, unitId, mode || "all");
  }

  function renderDictation(el, unitId) {
    setActive("quiz");
    if (!unitId) { go("#/practice"); return; }
    YL.dictation.render(el, unitId);
  }

  function renderSpeaking(el, unitId) {
    setActive("quiz");
    if (!unitId) { go("#/practice"); return; }
    YL.speaking.render(el, unitId);
  }

  function renderClass(el) {
    setActive("class");
    YL.classroom.render(el);
  }

  /* =========================================================
     我的
     ========================================================= */
  function renderMe(el) {
    setActive("me");
    const p = YL.state.profile;
    if (!p) { renderLogin(el); return; }
    const st = p.stats || {};
    const acc = st.total ? Math.round((st.correct / st.total) * 100) : 0;

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>我的账号</h2>' +
          '<span class="chip ' + (YL.state.mode === "cloud" ? "ok" : "amber") + '">' +
            (YL.state.mode === "cloud" ? "云端" : "本机") + "</span></div>" +
        '<div class="row">' +
          '<div class="userchip" style="margin:0"><span class="av" style="width:44px;height:44px;font-size:18px">' +
            esc((p.name || "同").slice(0, 1)) + '</span><span class="nm" style="max-width:140px;font-size:15px">' +
            esc(p.name || "同学") + "</span></div>" +
          '<span class="chip line">' + (p.role === "teacher" ? "教师" : "学生") + "</span>" +
        "</div>" +
        '<dl class="kv mt16">' +
          "<dt>邮箱</dt><dd>" + esc(p.email || "—") + "</dd>" +
          "<dt>班级</dt><dd>" + esc(p.className || "未加入") + "</dd>" +
          "<dt>累计做题</dt><dd>" + (st.total || 0) + " 题</dd>" +
          "<dt>正确率</dt><dd>" + acc + "%</dd>" +
          "<dt>练习时长</dt><dd>" + YL.fmtDur(st.seconds || 0) + "</dd>" +
        "</dl>" +
        '<div class="btn-row mt16">' +
          '<button class="btn ghost" id="mClass">班级</button>' +
          '<button class="btn ghost" id="mPwd">修改密码说明</button>' +
          '<button class="btn warn" id="mOut">退出登录</button>' +
        "</div>" +
      "</div>" +

      '<div class="card mt16">' +
        '<div class="card-h"><h2>同步状态</h2></div>' +
        '<p class="small muted">' + (YL.state.mode === "cloud"
          ? "已连接 Firebase：做题记录、错题、进度、背诵卡会实时同步到云端。"
          : "当前是演示模式：所有数据只在本机浏览器。关闭无痕模式、不要清理网站数据，否则记录会丢。") + "</p>" +
        '<div class="small muted mt8">题库版本：' + esc((window.YL_MANIFEST || {}).version || "—") +
          " · 单元数：" + YL.units.all().length + "</div>" +
      "</div>" +

      '<div class="card mt16"><div class="card-h"><h2>给老师的提示</h2></div>' +
        '<ul class="small muted" style="display:grid;gap:6px">' +
          "<li>教师账号注册后进「班级」创建班级，把 6 位邀请码发给学生。</li>" +
          "<li>学生做题的数据会自动汇总成排行榜、高频错题、薄弱知识点。</li>" +
          "<li>题库在 data/ 目录，按 data/README.md 的格式可以自己加单元、加题。</li>" +
        "</ul></div>";

    $("#mClass").addEventListener("click", () => go("#/class"));
    $("#mOut").addEventListener("click", async () => {
      const ok = await YL.confirm({ title: "退出登录？", body: "数据已经保存在账号里，下次登录还在。", okText: "退出" });
      if (!ok) return;
      await YL.auth.signOut();
      loginTab = "in";
      go("#/login");
    });
    $("#mPwd").addEventListener("click", () => {
      YL.modal({
        title: "修改密码",
        body: "<p class='small muted'>" + (YL.state.mode === "cloud"
          ? "在 Firebase 控制台 → Authentication → 用户，找到你的邮箱，点右侧菜单可以发送重置密码邮件。"
          : "演示模式的账号只存在本机。重新注册一个账号即可（旧数据会保留在本机）。") + "</p>"
      });
    });
  }

  /* =========================================================
     通用绑定（data-go / 年级切换）
     ========================================================= */
  function bindCommon(root) {
    YL.$$("[data-go]", root).forEach(b => {
      if (b.dataset.bound) return;
      b.dataset.bound = "1";
      b.addEventListener("click", () => go(b.dataset.go));
    });

    YL.$$("[data-grade]", root).forEach(b => {
      b.addEventListener("click", () => {
        YL.state.grade = b.dataset.grade;
        YL.store.set("grade", YL.state.grade);
        route();
      });
    });
  }

  /* 启动 */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

})(window.YL);
