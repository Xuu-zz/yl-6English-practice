/* =============================================================
   keyboard.js —— 网页内虚拟键盘
   -------------------------------------------------------------
   为什么必须用它：
   手机上的搜狗 / 百度 / 讯飞输入法会在英文输入时弹出联想词，
   学生一不留神就选错词。用 readonly 输入框 + 自制键盘可以彻底
   避免联想，同时适配手机、平板、电脑。
   -------------------------------------------------------------
   用法：
     YL.kbd.open(inputElement, { onEnter: fn, onInput: fn })
     YL.kbd.close()
   ============================================================= */

(function (YL) {
  "use strict";

  const $ = YL.$;
  const $$ = YL.$$;
  let target = null;      // 当前绑定的输入元素
  let opts = {};
  let shift = false;
  let visible = false;

  function build() {
    const vk = $("#vk");
    if (!vk || vk.dataset.built === "1") return;
    vk.dataset.built = "1";

    $$("[data-row]", vk).forEach(row => {
      const letters = (row.dataset.row || "").split("");
      row.innerHTML = letters.map(ch =>
        '<button class="vk-key" data-key="' + ch + '">' + ch + "</button>"
      ).join("");
    });

    vk.addEventListener("pointerdown", e => {
      const key = e.target.closest("[data-key]");
      if (!key) return;
      e.preventDefault();       // 防止输入框失焦
      press(key.dataset.key);
    });
  }

  function render() {
    const vk = $("#vk");
    if (!vk) return;
    $$(".vk-key[data-key]", vk).forEach(k => {
      const kk = k.dataset.key;
      if (kk.length === 1 && /[a-z']/i.test(kk)) {
        k.textContent = shift ? kk.toUpperCase() : kk.toLowerCase();
      }
    });
    const sh = $('[data-key="shift"]', vk);
    if (sh) sh.classList.toggle("on", shift);
  }

  function val() {
    if (!target) return "";
    return target.value || "";
  }

  function setVal(v) {
    if (!target) return;
    target.value = v;
    target.dispatchEvent(new Event("input", { bubbles: true }));
    if (opts.onInput) opts.onInput(v);
  }

  function press(k) {
    if (!target) return;
    if (k === "shift") { shift = !shift; render(); return; }
    if (k === "back") { setVal(val().slice(0, -1)); return; }
    if (k === "enter") {
      if (opts.onEnter) opts.onEnter(val());
      return;
    }
    if (k === " ") {
      // 只在需要空格的题型里允许空格（短语题）
      if (opts.allowSpace === false) return;
      setVal(val() + " ");
      return;
    }
    let ch = k;
    if (shift) { ch = ch.toUpperCase(); shift = false; render(); }
    setVal(val() + ch);
  }

  function open(input, o) {
    build();
    target = input;
    opts = o || {};
    visible = true;
    shift = false;
    render();
    const vk = $("#vk");
    if (vk) {
      vk.classList.add("show");
      vk.setAttribute("aria-hidden", "false");
    }
    // 让「填空框」呈现高亮
    const box = input.closest(".fillbox");
    if (box) box.classList.add("active");
    document.body.classList.add("kb-open");
  }

  function close() {
    visible = false;
    target = null;
    opts = {};
    const vk = $("#vk");
    if (vk) {
      vk.classList.remove("show");
      vk.setAttribute("aria-hidden", "true");
    }
    $$(".fillbox.active").forEach(b => b.classList.remove("active"));
    document.body.classList.remove("kb-open");
  }

  // 点页面空白处收起键盘（但不影响键盘自身与输入框）
  document.addEventListener("pointerdown", e => {
    if (!visible) return;
    if (e.target.closest("#vk")) return;
    if (e.target.closest(".fillbox") || e.target.closest("input")) return;
    close();
  }, true);

  // 物理键盘也支持（电脑端）
  document.addEventListener("keydown", e => {
    if (!visible || !target) return;
    if (e.key === "Enter") { e.preventDefault(); close(); if (opts.onEnter) opts.onEnter(val()); }
    else if (e.key === "Backspace") { e.preventDefault(); setVal(val().slice(0, -1)); }
    else if (e.key === " ") { e.preventDefault(); if (opts.allowSpace !== false) setVal(val() + " "); }
    else if (e.key.length === 1 && /[a-zA-Z'\-]/.test(e.key)) { e.preventDefault(); setVal(val() + e.key); }
  });

  YL.kbd = {
    open,
    close,
    isOpen: () => visible,
    press: k => press(k),
    get target() { return target; }
  };

})(window.YL);
