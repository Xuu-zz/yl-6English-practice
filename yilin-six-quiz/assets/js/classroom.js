/* =============================================================
   classroom.js —— 班级：邀请码 / 排行榜 / 教师后台
   -------------------------------------------------------------
   学生：输入邀请码加入 → 看班级排行榜（正确率 / 关卡 / 时长）
   教师：创建班级 → 拿邀请码 → 看本班学生进度、高频错题、薄弱点
   数据只在本班内可见（Firestore 规则里按 classId 隔离）
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;

  let rootEl = null;
  let members = [];
  let unsub = null;
  let loading = false;

  function stopWatch() {
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
  }

  function destroy() {
    stopWatch();
    members = [];
    rootEl = null;
  }

  /* ---------------- 入口 ---------------- */
  async function render(el) {
    rootEl = el;
    stopWatch();

    const p = YL.state.profile;
    if (!p) { renderNeedLogin(el); return; }

    if (p.role === "teacher") return renderTeacher(el);
    return renderStudent(el);
  }

  function renderNeedLogin(el) {
    el.innerHTML =
      '<div class="card center">' +
        '<div class="empty"><span class="big">👥</span>登录后可以加入班级、看排行榜。</div>' +
        '<button class="btn" data-go="#/login">去登录 / 注册</button>' +
      "</div>";
    YL.$$("[data-go]", el).forEach(b => b.addEventListener("click", () => YL.go(b.dataset.go)));
  }

  /* =========================================================
     学生端
     ========================================================= */
  async function renderStudent(el) {
    const p = YL.state.profile;

    if (!p.classId) {
      el.innerHTML =
        '<div class="card">' +
          '<div class="card-h"><h2>加入班级</h2><span class="hint">学生</span></div>' +
          '<p class="muted small">让英语老师在她的后台上生成一个 6 位邀请码，填在下面就能进班。加入后，你的闯关进度会出现在班级排行榜里。</p>' +
          '<label class="field mt12"><span>班级邀请码</span>' +
            '<input class="input" id="inviteInput" maxlength="8" placeholder="例如 A7K2M9" style="text-transform:uppercase;letter-spacing:4px;font-family:var(--en)">' +
          "</label>" +
          '<button class="btn block" id="joinBtn">加入班级</button>' +
        "</div>" +
        '<div class="card mt16"><div class="card-h"><h2>还没有班级？</h2></div>' +
          '<p class="small muted">如果老师还没建班，可以先把四个关卡自己刷起来。错题、进度、背诵记录都会存在你的账号里，换设备登录也在。</p>' +
          '<div class="btn-row mt12"><button class="btn ghost" data-go="#/book">先去刷题</button></div>' +
        "</div>";

      YL.$$("[data-go]", el).forEach(b => b.addEventListener("click", () => YL.go(b.dataset.go)));
      const input = $("#inviteInput", el);
      input.addEventListener("input", () => { input.value = input.value.toUpperCase().replace(/\s/g, ""); });
      $("#joinBtn", el).addEventListener("click", () => doJoin(input.value, el));
      return;
    }

    el.innerHTML = '<div class="card"><div class="empty">正在读取班级数据…</div></div>';

    let cls = null;
    try {
      cls = await YL.db.getClass();
      members = await YL.db.getMembers(p.classId);
    } catch (e) {
      el.innerHTML = errorCard(e);
      return;
    }

    if (!rootEl) return;
    paintStudent(el, cls, members);

    // 实时更新（老师/同学在别的设备上做题时，排行榜自动刷新）
    if (YL.db.backend === "cloud" && p.classId) {
      unsub = YL.db.watchMembers(p.classId, list => {
        members = list;
        if (rootEl && location.hash.indexOf("#/class") === 0) paintStudent(el, cls, list);
      });
    }
  }

  function paintStudent(el, cls, list) {
    const p = YL.state.profile;
    // 排行榜只排学生；教师自己不参与
    const sorted = sortMembers(list).filter(m => m.role !== "teacher");
    const myIdx = sorted.findIndex(m => m.uid === p.uid);
    const me = myIdx >= 0 ? sorted[myIdx] : null;

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>' + esc(cls ? cls.name : p.className || "我的班级") + "</h2>" +
          '<span class="chip brand">学生</span></div>' +
        '<div class="row wrap small muted">' +
          "<span>老师：" + esc((cls && cls.teacherName) || "—") + "</span>" +
          '<span class="spacer"></span>' +
          "<span>邀请码：" + esc((cls && cls.inviteCode) || p.classCode || "—") + "</span>" +
        "</div>" +
        (me ? '<div class="stat-grid">' +
          '<div class="stat"><b>' + (myIdx + 1) + "</b><span>我的排名</span></div>" +
          '<div class="stat"><b>' + (me.accuracy || 0) + "%</b><span>正确率</span></div>" +
          '<div class="stat"><b>' + (me.levels || 0) + "</b><span>已过关卡</span></div>" +
        "</div>" : "") +
        '<div class="btn-row mt12">' +
          '<button class="btn ghost sm" id="cRefresh">刷新</button>' +
          '<button class="btn ghost sm" id="cLeave">退出班级</button>' +
        "</div>" +
      "</div>" +

      '<div class="card mt16">' +
        '<div class="card-h"><h2>班级排行榜</h2><span class="hint">' + sorted.length + " 人</span></div>" +
        (sorted.length ? '<div class="rank">' + sorted.map((m, i) => rankRow(m, i, p.uid)).join("") + "</div>"
          : '<div class="empty">班级里还没有人，等同学加入吧。</div>') +
        '<p class="small muted mt12">排名先看正确率，再看通过关卡数。时长只作参考，不参与排名。</p>' +
      "</div>" +

      '<div class="card mt16"><div class="card-h"><h2>怎么更快上榜？</h2></div>' +
        '<ul class="small muted" style="display:grid;gap:6px">' +
          "<li>每天 10 分钟听写，把 l1 刷到 90 分以上。</li>" +
          "<li>语法错题在错题本里连对 2 次，会自动移出。</li>" +
          "<li>综合题做完先看解析，再做一次变式题。</li>" +
        "</ul></div>";

    $("#cRefresh", el).addEventListener("click", () => render(el));
    $("#cLeave", el).addEventListener("click", async () => {
      const ok = await YL.confirm({
        title: "退出班级？",
        body: "退出后排行榜里不再显示你，进度和错题仍然保留。",
        okText: "退出班级",
        danger: true
      });
      if (!ok) return;
      const oldClassId = YL.state.profile.classId;
      try {
        if (YL.db.backend === "cloud" && oldClassId) {
          const fs = YL.db.fs;
          const myUid = YL.state.profile.uid;
          if (myUid) {
            await fs.collection("classes").doc(oldClassId)
              .collection("members").doc(myUid).delete().catch(() => {});
          }
        }
        await YL.db.saveProfile({ classId: "", classCode: "", className: "" });
      } catch (e) { /* 忽略 */ }
      YL.toast("已退出班级");
      render(el);
    });
  }

  function rankRow(m, i, myUid) {
    const pos = i + 1;
    const cls = pos === 1 ? "g1" : pos === 2 ? "g2" : pos === 3 ? "g3" : "";
    return '<div class="rank-row' + (m.uid === myUid ? " me" : "") + '">' +
      '<span class="pos ' + cls + '">' + pos + "</span>" +
      '<span class="nm">' + esc(m.name || "同学") + (m.uid === myUid ? "（我）" : "") + "</span>" +
      '<span class="v"><b>' + (m.accuracy || 0) + "%</b>正确率</span>" +
      '<span class="v"><b>' + (m.levels || 0) + "</b>关</span>" +
      '<span class="v"><b>' + YL.fmtDur(m.seconds || 0) + "</b>时长</span>" +
    "</div>";
  }

  async function doJoin(code, el) {
    code = (code || "").trim().toUpperCase();
    if (code.length < 4) { YL.toast("请填完整的邀请码"); return; }
    try {
      const inv = await YL.db.joinClass(code);
      YL.toast("已加入 " + (inv.className || "班级"));
      render(el);
    } catch (e) {
      YL.toast(e.message || "加入失败");
    }
  }

  /* =========================================================
     教师端
     ========================================================= */
  async function renderTeacher(el) {
    const p = YL.state.profile;

    if (!p.classId) {
      el.innerHTML =
        '<div class="card">' +
          '<div class="card-h"><h2>创建班级</h2><span class="chip brand">教师</span></div>' +
          '<p class="muted small">建班后会生成一个 6 位邀请码，发给学生，他们输入后就能进班。你可以看到本班每个人的闯关进度、高频错题和薄弱知识点。</p>' +
          '<label class="field mt12"><span>班级名称</span>' +
            '<input class="input" id="className" placeholder="例如 六（3）班" maxlength="20">' +
          "</label>" +
          '<button class="btn block" id="createBtn">创建班级并生成邀请码</button>' +
        "</div>" +
        '<div class="card mt16"><div class="card-h"><h2>教师账号说明</h2></div>' +
          '<ul class="small muted" style="display:grid;gap:6px">' +
            "<li>教师账号在注册时选择「教师」身份。</li>" +
            "<li>如果配置了 teacherEmails 白名单，只有名单里的邮箱才是教师。</li>" +
            "<li>一个账号只对应一个班级；要带多个班，可以另建账号。</li>" +
          "</ul></div>";

      $("#createBtn", el).addEventListener("click", async () => {
        const name = ($("#className", el).value || "").trim();
        if (!name) { YL.toast("先填班级名称"); return; }
        const btn = $("#createBtn", el);
        btn.disabled = true;
        btn.textContent = "创建中…";
        try {
          const cls = await YL.db.createClass(name);
          YL.modal({
            title: "班级已创建",
            body: '<p class="small">把邀请码发给学生：</p>' +
              '<div class="code-box"><span class="code">' + esc(cls.inviteCode) + "</span></div>" +
              '<p class="small muted">学生在「班级 → 加入班级」里输入即可。也可以直接写在黑板或班级群里。</p>',
            actions: [{ label: "开始查看班级", kind: "primary" }]
          });
          render(el);
        } catch (e) {
          YL.toast(e.message || "创建失败");
          btn.disabled = false;
          btn.textContent = "创建班级并生成邀请码";
        }
      });
      return;
    }

    el.innerHTML = '<div class="card"><div class="empty">正在读取班级数据…</div></div>';

    let cls = null;
    try {
      cls = await YL.db.getClass();
      members = await YL.db.getMembers(p.classId);
    } catch (e) {
      el.innerHTML = errorCard(e);
      return;
    }
    if (!rootEl) return;
    paintTeacher(el, cls, members);

    if (YL.db.backend === "cloud") {
      unsub = YL.db.watchMembers(p.classId, list => {
        members = list;
        if (rootEl && location.hash.indexOf("#/class") === 0) paintTeacher(el, cls, list);
      });
    }
  }

  function paintTeacher(el, cls, list) {
    const sorted = sortMembers(list).filter(m => m.role !== "teacher");
    const n = sorted.length;
    const avgAcc = n ? Math.round(sorted.reduce((s, m) => s + (m.accuracy || 0), 0) / n) : 0;
    const avgLv = n ? (sorted.reduce((s, m) => s + (m.levels || 0), 0) / n).toFixed(1) : "0";
    const totalSec = sorted.reduce((s, m) => s + (m.seconds || 0), 0);

    // 高频错题：把每个学生 topWrong 汇总
    const agg = {};
    sorted.forEach(m => (m.topWrong || []).forEach(w => {
      if (!agg[w.qid]) agg[w.qid] = { qid: w.qid, k: w.k, unitId: w.unitId, count: 0, students: 0 };
      agg[w.qid].count += w.count || 1;
      agg[w.qid].students += 1;
    }));
    const hot = Object.keys(agg).map(k => agg[k]).sort((a, b) => b.count - a.count).slice(0, 8);

    // 薄弱知识点
    const weak = {};
    Object.keys(agg).forEach(id => {
      const w = agg[id];
      const key = (w.unitId || "") + "|" + (w.k || "w");
      if (!weak[key]) weak[key] = { unitId: w.unitId, k: w.k, count: 0 };
      weak[key].count += w.count;
    });
    const weakList = Object.keys(weak).map(k => weak[k]).sort((a, b) => b.count - a.count).slice(0, 6);
    const maxWeak = Math.max.apply(null, [1].concat(weakList.map(w => w.count)));

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>' + esc(cls ? cls.name : (YL.state.profile.className || "我的班级")) + "</h2>" +
          '<span class="chip brand">教师</span></div>' +
        '<div class="code-box">' +
          '<div><div class="small muted">班级邀请码</div>' +
            '<span class="code" id="codeText">' + esc((cls && cls.inviteCode) || YL.state.profile.classCode || "—") + "</span></div>" +
          '<button class="btn soft sm" id="copyCode">复制</button>' +
        "</div>" +
        '<div class="stat-grid">' +
          '<div class="stat"><b>' + n + "</b><span>学生人数</span></div>" +
          '<div class="stat"><b>' + avgAcc + "%</b><span>平均正确率</span></div>" +
          '<div class="stat"><b>' + avgLv + "</b><span>人均关卡</span></div>" +
        "</div>" +
        '<div class="row wrap mt12 small muted"><span>全班累计练习 ' + YL.fmtDur(totalSec) + "</span>" +
          '<span class="spacer"></span><button class="btn ghost sm" id="refresh">刷新</button></div>' +
      "</div>" +

      '<div class="card mt16">' +
        '<div class="card-h"><h2>学生进度</h2><span class="hint">按正确率排序</span></div>' +
        (n ? sorted.map((m, i) =>
          '<div class="wrong-item" style="margin-top:10px">' +
            '<div class="row">' +
              '<span class="pos" style="width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--bg-2);font-size:12px;font-weight:800">' + (i + 1) + "</span>" +
              '<b style="flex:1">' + esc(m.name || "同学") + "</b>" +
              '<span class="small muted">' + (m.accuracy || 0) + "% · " + (m.levels || 0) + " 关 · " + YL.fmtDur(m.seconds || 0) + "</span>" +
            "</div>" +
            '<div class="bar mt8"><i style="width:' + (m.accuracy || 0) + '%"></i></div>' +
            '<div class="small muted mt8">' + (m.sessions || 0) + " 次练习" +
              (m.topWrong && m.topWrong.length ? " · 主要错在 " + esc(knowledgeName(m.topWrong[0])) : "") +
            "</div>" +
          "</div>"
        ).join("") : '<div class="empty">还没有学生加入。把邀请码发到班级群里吧。</div>') +
      "</div>" +

      (weakList.length ?
        '<div class="card mt16"><div class="card-h"><h2>薄弱知识点</h2><span class="hint">按错题量排</span></div>' +
          weakList.map(w =>
            '<div class="bar-row mt8">' +
              '<span class="lbl" title="' + esc(knowledgeName(w)) + '">' + esc(shortName(knowledgeName(w))) + "</span>" +
              '<span class="bar"><i style="width:' + Math.round((w.count / maxWeak) * 100) + '%"></i></span>' +
              '<span class="num">' + w.count + "</span>" +
            "</div>"
          ).join("") +
          '<p class="small muted mt12">建议把排在前两位的知识点做成 10 分钟小专题，配 3 道同类变式当堂练。</p>' +
        "</div>" : "") +

      (hot.length ?
        '<div class="card mt16"><div class="card-h"><h2>高频错题</h2><span class="hint">可直接投屏讲评</span></div>' +
          hot.map((w, i) =>
            '<div class="wrong-item" style="margin-top:10px">' +
              '<div class="qmeta"><span class="chip bad">' + (i + 1) + "</span>" +
                '<span class="chip line">' + esc(knowledgeName(w)) + "</span>" +
                '<span class="chip amber">' + w.count + " 人次 · " + w.students + " 人</span></div>" +
              '<div class="stem">' + esc(stemOf(w.qid) || "（题目原文见学生错题本：" + w.qid + "）") + "</div>" +
              '<div class="ans">正确答案：<b class="en">' + esc(answerOf(w.qid) || "—") + "</b></div>" +
            "</div>"
          ).join("") +
        "</div>" : "") +

      '<div class="card mt16"><div class="card-h"><h2>怎么用这些数据</h2></div>' +
        '<ul class="small muted" style="display:grid;gap:6px">' +
          "<li>「薄弱知识点」看班级整体，决定下一节课讲什么。</li>" +
          "<li>「高频错题」直接投屏，让学生说思路，再出变式题。</li>" +
          "<li>正确率低于 60% 的学生，单独提醒先做单词听写。</li>" +
        "</ul></div>";

    $("#refresh", el).addEventListener("click", () => render(el));
    $("#copyCode", el).addEventListener("click", () => copy($("#codeText", el).textContent));
  }

  /* ---------------- 题目索引（教师端显示题干用） ---------------- */
  function stemOf(qid) {
    const hit = findQuestion(qid);
    return hit ? hit.stem : "";
  }
  function answerOf(qid) {
    const hit = findQuestion(qid);
    return hit ? hit.answer : "";
  }

  let qIndex = null;
  function buildIndex() {
    if (qIndex) return qIndex;
    qIndex = {};
    YL.units.all().forEach(u => {
      (u.questions.grammar || []).forEach(q => { qIndex[q.id] = { q, u }; });
      (u.questions.comprehensive || []).forEach(q => { qIndex[q.id] = { q, u }; });
      (u.words || []).forEach(w => {
        const id = u.id + "-w-" + w.en.replace(/\s+/g, "_");
        qIndex[id] = { q: { stem: "听写：" + w.cn, answer: w.en, k: "w" }, u };
      });
    });
    return qIndex;
  }

  function findQuestion(qid) {
    const idx = buildIndex();
    return idx[qid] ? idx[qid].q : null;
  }

  function unitOf(qid) {
    const idx = buildIndex();
    return idx[qid] ? idx[qid].u : null;
  }

  function knowledgeName(w) {
    const u = unitOf(w.qid) || YL.units.get(w.unitId);
    if (!u) return "知识点";
    return YL.units.knowledge(u, w.k).title;
  }

  function shortName(s) {
    return s.length > 12 ? s.slice(0, 12) + "…" : s;
  }

  function sortMembers(list) {
    return (list || []).slice().sort((a, b) => {
      if ((b.accuracy || 0) !== (a.accuracy || 0)) return (b.accuracy || 0) - (a.accuracy || 0);
      if ((b.levels || 0) !== (a.levels || 0)) return (b.levels || 0) - (a.levels || 0);
      return (a.name || "").localeCompare(b.name || "", "zh");
    });
  }

  function errorCard(e) {
    return '<div class="card"><div class="empty"><span class="big">⚠️</span>' +
      esc((e && e.message) || "读取班级失败") +
      '<div class="mt12"><button class="btn ghost sm" onclick="location.reload()">重新加载</button></div></div></div>';
  }

  function copy(text) {
    text = (text || "").trim();
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => YL.toast("邀请码已复制：" + text),
        () => fallbackCopy(text)
      );
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); YL.toast("邀请码已复制：" + text); }
    catch (e) { YL.toast("复制失败，请手动记下：" + text); }
    document.body.removeChild(ta);
  }

  YL.classroom = { render, destroy };

})(window.YL);
