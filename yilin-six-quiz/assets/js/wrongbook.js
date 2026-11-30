/* =============================================================
   wrongbook.js —— 错题本
   -------------------------------------------------------------
   · 自动收集所有做错 / 听写错的题
   · 可按「单元 / 题型 / 知识点」筛选
   · 一键排版打印，浏览器里选「另存为 PDF」就是可打印的错题讲义
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const esc = YL.esc;

  const filter = { unit: "all", type: "all", k: "all", sort: "recent" };

  function list() {
    return Object.keys(YL.state.wrong || {}).map(id => YL.state.wrong[id]);
  }

  function unitTitle(unitId) {
    const u = YL.units.get(unitId);
    return u ? (u.grade === "6a" ? "六上 " : "六下 ") + "U" + u.no + " " + u.title : unitId;
  }

  function kTitle(w) {
    const u = YL.units.get(w.unitId);
    if (!u) return w.k || "";
    return YL.units.knowledge(u, w.k).title;
  }

  function filtered() {
    let arr = list().filter(w => {
      if (filter.unit !== "all" && w.unitId !== filter.unit) return false;
      if (filter.type !== "all" && w.type !== filter.type) return false;
      if (filter.k !== "all" && (w.k || "w") !== filter.k) return false;
      return true;
    });
    arr.sort((a, b) => filter.sort === "count"
      ? (b.count || 0) - (a.count || 0)
      : (b.lastAt || 0) - (a.lastAt || 0));
    return arr;
  }

  function optionList(values, cur, allLabel) {
    return '<option value="all">' + allLabel + "</option>" +
      values.map(v => '<option value="' + esc(v.value) + '"' +
        (v.value === cur ? " selected" : "") + ">" + esc(v.label) + "</option>").join("");
  }

  function render(el) {
    const all = list();
    const units = YL.units.all().filter(u => all.some(w => w.unitId === u.id));
    const types = [];
    const ks = [];

    all.forEach(w => {
      if (w.type && types.indexOf(w.type) < 0) types.push(w.type);
      const key = w.k || "w";
      if (ks.indexOf(key) < 0) ks.push(key);
    });

    const rows = filtered();

    el.innerHTML =
      '<div class="card">' +
        '<div class="card-h"><h2>错题本</h2>' +
          '<span class="hint">共 ' + all.length + " 道</span></div>" +
        '<p class="muted small">做错自动收进来；同一道题连对 2 次会自动移出。筛好后可以一键导出 PDF 打印。</p>' +

        '<div class="filters mt12">' +
          '<select class="input" id="fUnit">' +
            optionList(units.map(u => ({
              value: u.id,
              label: (u.grade === "6a" ? "六上 " : "六下 ") + "U" + u.no + " " + u.title
            })), filter.unit, "全部单元") +
          "</select>" +

          '<select class="input" id="fType">' +
            optionList(types.map(t => ({ value: t, label: t })), filter.type, "全部题型") +
          "</select>" +

          '<select class="input" id="fK">' +
            optionList(ks.map(k => {
              const u = all.find(w => (w.k || "w") === k);
              return { value: k, label: u ? kTitle(u) : k };
            }), filter.k, "全部知识点") +
          "</select>" +

          '<select class="input" id="fSort">' +
            '<option value="recent"' + (filter.sort === "recent" ? " selected" : "") + ">最近做错</option>" +
            '<option value="count"' + (filter.sort === "count" ? " selected" : "") + ">错误次数</option>" +
          "</select>" +
        "</div>" +

        '<div class="btn-row mt12">' +
          '<button class="btn soft" id="wPrint">🖨 导出 PDF / 打印（' + rows.length + " 题）</button>" +
          (all.length ? '<button class="btn ghost" id="wClear">清空错题本</button>' : "") +
        "</div>" +
      "</div>" +

      '<div class="mt16">' +
        (rows.length ? rows.map(itemHtml).join("")
          : '<div class="card"><div class="empty"><span class="big">🌤</span>' +
            (all.length ? "这个筛选条件下没有错题，换个条件看看。" : "还没有错题。去做几道题，错的会自动收进来。") +
            "</div></div>") +
      "</div>";

    bind(el, rows);
  }

  function itemHtml(w) {
    return '<div class="wrong-item">' +
      '<div class="qmeta">' +
        '<span class="chip line">' + esc(unitTitle(w.unitId)) + "</span>" +
        '<span class="chip bad">' + esc(w.type || "练习") + "</span>" +
        '<span class="chip line">' + esc(kTitle(w)) + "</span>" +
        '<span class="chip amber">错 ' + (w.count || 1) + " 次</span>" +
      "</div>" +
      '<div class="stem">' + esc(w.stem || "").replace(/_{2,}/g, "______") + "</div>" +
      '<div class="ans">正确答案：<b class="en">' + esc(w.answer) + "</b></div>" +
      '<details><summary>看解析与知识点</summary>' +
        (w.explain ? "<p>" + esc(w.explain) + "</p>" : "") +
        (w.point ? '<p class="muted">核心知识点：' + esc(w.point) + "</p>" : "") +
      "</details>" +
      '<div class="btn-row mt8">' +
        '<button class="btn ghost sm" data-go="' + esc(w.unitId) + '">去这个单元</button>' +
        '<button class="btn ghost sm" data-drop="' + esc(w.qid) + '">已掌握，移出</button>' +
      "</div>" +
    "</div>";
  }

  function bind(el, rows) {
    ["fUnit", "fType", "fK", "fSort"].forEach(id => {
      const s = $("#" + id, el);
      if (!s) return;
      s.addEventListener("change", () => {
        const key = { fUnit: "unit", fType: "type", fK: "k", fSort: "sort" }[id];
        filter[key] = s.value;
        render(el);
      });
    });

    YL.$$("[data-go]", el).forEach(b => {
      b.addEventListener("click", () => YL.go("#/unit/" + b.dataset.go));
    });

    YL.$$("[data-drop]", el).forEach(b => {
      b.addEventListener("click", async () => {
        const qid = b.dataset.drop;
        delete YL.state.wrong[qid];
        try { await YL.db.removeWrong(qid); } catch (e) { console.warn(e); }
        YL.toast("已移出错题本");
        render(el);
      });
    });

    const printBtn = $("#wPrint", el);
    if (printBtn) printBtn.addEventListener("click", () => exportPdf(rows));

    const clearBtn = $("#wClear", el);
    if (clearBtn) clearBtn.addEventListener("click", async () => {
      const ok = await YL.confirm({
        title: "清空错题本？",
        body: "会把所有错题记录删掉，不能恢复。建议先导出 PDF 备份。",
        okText: "确认清空",
        danger: true
      });
      if (!ok) return;
      const ids = Object.keys(YL.state.wrong);
      for (const id of ids) {
        delete YL.state.wrong[id];
        try { await YL.db.removeWrong(id); } catch (e) {}
      }
      YL.toast("错题本已清空");
      render(el);
    });
  }

  /* ---------------- 打印 / 导出 PDF ---------------- */
  function exportPdf(rows) {
    if (!rows.length) { YL.toast("没有可导出的错题"); return; }

    const p = YL.state.profile || {};
    const area = $("#printArea");
    const now = new Date();

    area.innerHTML =
      "<h1>错题本 · " + esc(p.name || "同学") + "</h1>" +
      '<div class="meta">译林版六年级英语 ｜ 共 ' + rows.length + " 题 ｜ 导出时间 " +
        now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate() + " ｜ 姓名：__________</div>" +
      rows.map((w, i) =>
        '<div class="p-item">' +
          '<div class="p-stem">' + (i + 1) + ". " + esc((w.stem || "").replace(/_{2,}/g, "______")) + "</div>" +
          (w.options && w.options.length
            ? '<div class="p-line">' + w.options.map((o, j) =>
                String.fromCharCode(65 + j) + ". " + esc(o)).join("　") + "</div>"
            : "") +
          '<div class="p-line"><b>答案：</b>' + esc(w.answer) + "　<b>考点：</b>" + esc(kTitle(w)) +
            "　<b>错因：</b>已错 " + (w.count || 1) + " 次</div>" +
          (w.explain ? '<div class="p-line">解析：' + esc(w.explain) + "</div>" : "") +
          '<div class="p-fix">订正：</div>' +
        "</div>"
      ).join("") +
      '<div class="meta" style="margin-top:10px">—— 用法：先遮住答案，在「订正」处重做一遍，再对照解析。错两次以上的题建议当面讲。</div>';

    // 等一帧让样式生效，再调起打印（手机上选「存储为 PDF」）
    setTimeout(() => {
      window.print();
    }, 120);
  }

  YL.wrongbook = { render };

})(window.YL);
