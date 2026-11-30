/* =============================================================
   auth.js —— 账号系统
   -------------------------------------------------------------
   两种模式：
   · cloud：配置了 Firebase → 邮箱 + 密码登录，数据同步到云端
   · demo ：没配置 Firebase → 本机演示账号（数据只存浏览器）

   学生 / 教师身份：
   · 注册时选择身份（配置里填了 teacherEmails 时，只有名单内邮箱能当教师）
   · 教师可以创建班级、生成邀请码；学生用邀请码加入班级
   ============================================================= */

(function (YL) {
  "use strict";

  const CFG = YL.config.firebase || {};
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const listeners = [];
  let auth = null;
  let mode = "demo";
  let current = null;

  function hasFirebaseConfig() {
    return !!(CFG.apiKey && CFG.projectId && CFG.appId);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = resolve;
      s.onerror = () => reject(new Error("无法加载 " + src));
      document.head.appendChild(s);
    });
  }

  async function loadFirebase() {
    if (window.firebase && window.firebase.auth) return;
    await loadScript(SDK + "firebase-app-compat.js");
    await loadScript(SDK + "firebase-auth-compat.js");
    await loadScript(SDK + "firebase-firestore-compat.js");
  }

  async function init() {
    mode = "demo";
    current = null;

    if (hasFirebaseConfig()) {
      try {
        await loadFirebase();
        if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
        auth = window.firebase.auth();
        mode = "cloud";
        YL.state.mode = "cloud";

        auth.onAuthStateChanged(async user => {
          current = user ? { uid: user.uid, email: user.email } : null;
          YL.state.user = current;
          if (current) {
            try {
              await YL.db.init(current);
            } catch (e) {
              console.error("[YL.auth] 云端数据初始化失败", e);
              YL.toast(e.message || "云端数据读取失败，请检查 Firestore 规则");
            }
          } else {
            YL.state.profile = null;
            YL.state.progress = {};
            YL.state.wrong = {};
            YL.state.recite = {};
          }
          emit();
        });
        return;
      } catch (e) {
        console.warn("[YL.auth] Firebase 初始化失败，退回演示模式：", e);
        YL.toast("Firebase 连接失败，已进入本机演示模式");
        mode = "demo";
      }
    }

    // ---------- 演示模式 ----------
    YL.state.mode = "demo";
    const demo = YL.store.get("demo:current", null);
    if (demo) {
      current = { uid: demo.uid, email: demo.email };
      YL.state.user = current;
      await YL.db.init(current);
    }
    emit();
  }

  function emit() {
    listeners.forEach(fn => {
      try { fn(current); } catch (e) { console.error(e); }
    });
  }

  function onChange(fn) {
    listeners.push(fn);
    if (YL.state.ready) fn(current);
  }

  function errMsg(e) {
    const code = (e && e.code) || "";
    const map = {
      "auth/email-already-in-use": "这个邮箱已经注册过了，直接登录吧。",
      "auth/invalid-email": "邮箱格式不对，请检查一下。",
      "auth/weak-password": "密码太简单了，至少 6 位。",
      "auth/user-not-found": "没有找到这个账号，是不是还没注册？",
      "auth/wrong-password": "密码不对，再试一次。",
      "auth/invalid-credential": "邮箱或密码不对，再试一次。",
      "auth/invalid-login-credentials": "邮箱或密码不对，再试一次。",
      "auth/network-request-failed": "网络连不上，请检查网络后重试。",
      "auth/too-many-requests": "尝试次数太多，请过几分钟再试。",
      "auth/operation-not-allowed": "Firebase 里还没开启「邮箱/密码」登录方式。",
      "auth/unauthorized-domain": "当前网址没有加入 Firebase 授权域名（见 README 第 3 节）。"
    };
    return map[code] || (e && e.message) || "操作失败，请稍后再试。";
  }

  /* ---------------- 注册 ---------------- */
  async function signUp(opt) {
    const email = (opt.email || "").trim();
    const pwd = opt.password || "";
    const name = (opt.name || "").trim();
    let role = opt.role === "teacher" ? "teacher" : "student";

    if (!email || !pwd || !name) throw new Error("请把姓名、邮箱、密码都填好。");
    if (pwd.length < 6) throw new Error("密码至少 6 位。");

    const allow = YL.site.teacherEmails || [];
    if (allow.length) {
      role = allow.map(s => s.toLowerCase()).indexOf(email.toLowerCase()) >= 0 ? "teacher" : "student";
    }

    if (mode === "cloud") {
      const cred = await auth.createUserWithEmailAndPassword(email, pwd).catch(e => { throw new Error(errMsg(e)); });
      const user = cred.user;
      if (user && user.updateProfile) {
        try { await user.updateProfile({ displayName: name }); } catch (e) {}
      }
      current = { uid: user.uid, email: email };
      YL.state.user = current;          // db 层靠它取 uid，必须先赋值
      await YL.db.init(current);
      await YL.db.saveProfile({ name, email, role, createdAt: Date.now() });

      // 注册时填了班级邀请码 → 直接加入
      if (role === "student" && opt.inviteCode) {
        try { await YL.db.joinClass(opt.inviteCode); } catch (e) { console.warn(e); }
      }
      current = { uid: user.uid, email };
      YL.state.user = current;
      emit();
      return current;
    }

    // 演示模式
    const users = YL.store.get("demo:users", {});
    if (users[email.toLowerCase()]) throw new Error("这个邮箱已经注册过了，直接登录吧。");

    const uid = "demo-" + YL.uid(6);
    users[email.toLowerCase()] = {
      uid, email, name, role,
      pwd: hash(pwd),
      createdAt: Date.now()
    };
    YL.store.set("demo:users", users);
    YL.store.set("demo:current", { uid, email });
    YL.store.set("demo:profile:" + uid, {
      name, email, role, createdAt: Date.now(),
      classId: "", classCode: "", className: ""
    });

    current = { uid, email };
    YL.state.user = current;
    await YL.db.init(current);
    await YL.db.saveProfile({ name, email, role });
    if (role === "student" && opt.inviteCode) {
      try { await YL.db.joinClass(opt.inviteCode); } catch (e) { console.warn(e); }
    }
    emit();
    return current;
  }

  /* ---------------- 登录 ---------------- */
  async function signIn(email, password) {
    email = (email || "").trim();
    if (!email || !password) throw new Error("请填写邮箱和密码。");

    if (mode === "cloud") {
      const cred = await auth.signInWithEmailAndPassword(email, password).catch(e => { throw new Error(errMsg(e)); });
      current = { uid: cred.user.uid, email: cred.user.email };
      YL.state.user = current;
      await YL.db.init(current);
      emit();
      return current;
    }

    const users = YL.store.get("demo:users", {});
    const u = users[email.toLowerCase()];
    if (!u) throw new Error("没有找到这个账号，先用「注册」建一个吧。");
    if (u.pwd !== hash(password)) throw new Error("密码不对，再试一次。");

    current = { uid: u.uid, email: u.email };
    YL.store.set("demo:current", { uid: u.uid, email: u.email });
    YL.state.user = current;
    await YL.db.init(current);
    emit();
    return current;
  }

  /* ---------------- 退出 ---------------- */
  async function signOut() {
    if (mode === "cloud" && auth) {
      await auth.signOut();
      return;
    }
    YL.store.del("demo:current");
    current = null;
    YL.state.user = null;
    YL.state.profile = null;
    YL.state.progress = {};
    YL.state.wrong = {};
    YL.state.recite = {};
    emit();
  }

  /* ---------------- 演示模式下的密码散列（仅避免明文，非安全用途） ---------------- */
  function hash(str) {
    // 简单的 djb2，只用于本机演示账号，别把它当加密
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(36);
  }

  YL.auth = {
    init,
    onChange,
    signUp,
    signIn,
    signOut,
    errMsg,
    get mode() { return mode; },
    get current() { return current; },
    hasFirebaseConfig
  };

})(window.YL);
