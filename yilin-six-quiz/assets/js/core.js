/* =============================================================
   core.js —— 全局工具、状态、提示条、弹窗
   -------------------------------------------------------------
   约定：
   · 全站所有模块都挂在 window.YL 下，不污染全局变量。
   · 禁止使用 alert / confirm / prompt（手机微信内置浏览器会拦截），
     统一用 YL.toast / YL.modal / YL.confirm。
   ============================================================= */

window.YL = window.YL || {};

(function (YL) {
  "use strict";

  const CONFIG = window.YL_CONFIG || {};
  YL.config = Object.assign({
    firebase: {},
    site: {}
  }, CONFIG);
  YL.site = Object.assign({
    title: "译林英语闯关台",
    passRate: 0.8,
    allowSkipLock: true,
    teacherEmails: [],
    inviteLength: 6,
    dictationInterval: 5
  }, CONFIG.site || {});

  /* ---------------- 选择器 / 转义 ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  YL.$ = $;
  YL.$$ = $$;
  YL.esc = esc;

  /* ---------------- 小工具 ---------------- */
  function uid(n) {
    const s = Math.random().toString(36).slice(2, 2 + (n || 8));
    return Date.now().toString(36) + s;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // 秒 → "3分20秒" / "45秒"
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (sec < 60) return sec + "秒";
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + "分" + (s ? s + "秒" : "");
  }

  // 秒 → "03:20"（计时器用）
  function clock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function fmtDate(ts) {
    if (!ts) return "—";
    const d = new Date(ts);
    const p = n => (n < 10 ? "0" : "") + n;
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  // 去掉首尾空格、合并空格、转小写（判分用）
  function norm(s) {
    return String(s == null ? "" : s).trim().replace(/\s+/g, " ").toLowerCase();
  }

  YL.uid = uid;
  YL.shuffle = shuffle;
  YL.pick = pick;
  YL.fmtDur = fmtDur;
  YL.clock = clock;
  YL.fmtDate = fmtDate;
  YL.norm = norm;

  /* ---------------- 本地存储 ---------------- */
  const PREFIX = "yl6:";
  YL.store = {
    get(key, dft) {
      try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw == null ? dft : JSON.parse(raw);
      } catch (e) { return dft; }
    },
    set(key, val) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); return true; }
      catch (e) { return false; }
    },
    del(key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) {}
    }
  };

  /* ---------------- 全局状态 ---------------- */
  // 所有页面都从这里读数据；同步层（db.js）负责把云端数据灌进来
  YL.state = {
    ready: false,
    mode: "demo",          // demo | cloud
    user: null,            // { uid, email }
    profile: null,         // { name, role, classId, classCode, ... }
    units: [],
    progress: {},          // { "6a-u1": { levels: {l1:{best,at},...}, seconds } }
    wrong: {},             // { qid: {...} }
    recite: {},            // { "6a-u1": { items: ["word:xxx", ...] } }
    grade: "6a",           // 当前板块
    online: true
  };

  /* ---------------- 极简事件总线 ---------------- */
  const listeners = {};
  YL.bus = {
    on(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
      return () => {
        listeners[evt] = (listeners[evt] || []).filter(f => f !== fn);
      };
    },
    emit(evt, data) {
      (listeners[evt] || []).forEach(fn => {
        try { fn(data); } catch (e) { console.error("[YL.bus]", evt, e); }
      });
    }
  };

  /* ---------------- Toast ---------------- */
  let toastTimer = null;
  function toast(msg, ms) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms || 2000);
  }
  YL.toast = toast;

  /* ---------------- 弹窗 ---------------- */
  function closeModal() {
    const mask = $("#modalMask");
    if (mask) mask.classList.remove("show");
    document.body.style.overflow = "";
  }

  /**
   * YL.modal({ title, body, actions:[{label, kind, onClick}], width })
   * body 传 HTML 字符串。onClick 返回 false 时不自动关闭。
   */
  function modal(opt) {
    const mask = $("#modalMask");
    const box = $("#modalBox");
    if (!mask || !box) return;

    const acts = (opt.actions || [{ label: "知道了" }]).map((a, i) =>
      '<button class="btn ' + (a.kind || "ghost") + '" data-act="' + i + '">' + esc(a.label) + "</button>"
    ).join("");

    box.innerHTML =
      (opt.title ? "<h3>" + esc(opt.title) + "</h3>" : "") +
      '<div class="modal-body">' + (opt.body || "") + "</div>" +
      '<div class="acts">' + acts + "</div>";

    mask.classList.add("show");
    document.body.style.overflow = "hidden";

    $$("[data-act]", box).forEach(btn => {
      btn.addEventListener("click", async () => {
        const a = (opt.actions || [{}])[Number(btn.dataset.act)] || {};
        let keep = false;
        if (a.onClick) keep = (await a.onClick(box)) === false;
        if (!keep) closeModal();
      });
    });

    return closeModal;
  }

  // 确认框（Promise<boolean>）
  function confirm(opt) {
    return new Promise(resolve => {
      let done = false;
      modal({
        title: opt.title || "确定吗？",
        body: '<p class="muted small">' + esc(opt.body || "") + "</p>",
        actions: [
          { label: opt.cancelText || "取消", kind: "ghost", onClick: () => { done = true; resolve(false); } },
          { label: opt.okText || "确定", kind: opt.danger ? "warn" : "primary", onClick: () => { done = true; resolve(true); } }
        ]
      });
      // 点遮罩关闭时按取消处理
      const mask = $("#modalMask");
      const onMask = e => {
        if (e.target === mask && !done) { done = true; resolve(false); mask.removeEventListener("click", onMask); }
      };
      mask.addEventListener("click", onMask);
    });
  }

  YL.modal = modal;
  YL.closeModal = closeModal;
  YL.confirm = confirm;

  /* ---------------- 输入框（通用小工具） ---------------- */
  // 把只读输入框包成网页内输入（手机不弹系统联想键盘）
  YL.attachVirtualInput = function (inputEl, opts) {
    if (!inputEl || !window.YL.kbd) return;
    inputEl.setAttribute("readonly", "readonly");
    inputEl.setAttribute("inputmode", "none");
    inputEl.addEventListener("focus", () => {
      window.YL.kbd.open(inputEl, opts || {});
    });
    inputEl.addEventListener("click", () => {
      window.YL.kbd.open(inputEl, opts || {});
    });
  };

  /* ---------------- 数组小统计 ---------------- */
  YL.rate = function (correct, total) {
    if (!total) return 0;
    return Math.round((correct / total) * 100);
  };

  YL.levelNames = {
    l1: "单词听写",
    l2: "语法专项",
    l3: "单元综合",
    l4: "口语朗读"
  };

})(window.YL);
