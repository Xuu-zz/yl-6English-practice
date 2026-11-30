/* =============================================================
   db.js —— 数据层（账号数据 / 云端同步 / 班级）
   -------------------------------------------------------------
   对上层只暴露同一套方法，内部自动选择：
   · cloud：Firestore
   · demo ：localStorage（数据只在本机）

   Firestore 结构（README 第 6 节有字段表）：
     users/{uid}                       个人资料 + 累计统计
     users/{uid}/progress/{unitId}     闯关进度
     users/{uid}/wrong/{qid}           错题本
     users/{uid}/recite/{unitId}       背诵打卡
     users/{uid}/sessions/{autoId}     每次练习记录
     classes/{classId}                 班级（教师创建）
     classes/{classId}/members/{uid}   班级成员 + 排行榜数据
     invites/{code}                    邀请码 → 班级
   ============================================================= */

(function (YL) {
  "use strict";

  const uid = () => YL.state.user && YL.state.user.uid;
  const localKey = (name) => "demo:" + name + ":" + uid();

  /* =========================================================
     本地（演示模式）
     ========================================================= */
  const Local = {
    kind: "local",
    fs: null,

    async init() {
      let profile = YL.store.get(localKey("profile"), null);
      if (!profile) {
        profile = {
          uid: uid(),
          email: YL.state.user ? YL.state.user.email : "",
          name: (YL.state.user && YL.state.user.email || "同学").split("@")[0],
          role: "student",
          classId: "", classCode: "", className: "",
          stats: { correct: 0, total: 0, seconds: 0, sessions: 0 },
          createdAt: Date.now()
        };
        YL.store.set(localKey("profile"), profile);
      }
      YL.state.profile = profile;
      YL.state.progress = YL.store.get(localKey("progress"), {});
      YL.state.wrong = YL.store.get(localKey("wrong"), {});
      YL.state.recite = YL.store.get(localKey("recite"), {});
      return profile;
    },

    async saveProfile(patch) {
      const p = Object.assign({}, YL.state.profile || {}, patch);
      YL.state.profile = p;
      YL.store.set(localKey("profile"), p);
      return p;
    },

    async saveProgress(unitId, data) {
      YL.state.progress = YL.state.progress || {};
      YL.state.progress[unitId] = data;
      YL.store.set(localKey("progress"), YL.state.progress);
    },

    async saveWrong(entry) {
      YL.state.wrong = YL.state.wrong || {};
      YL.state.wrong[entry.qid] = entry;
      YL.store.set(localKey("wrong"), YL.state.wrong);
    },

    async removeWrong(qid) {
      if (YL.state.wrong) delete YL.state.wrong[qid];
      YL.store.set(localKey("wrong"), YL.state.wrong || {});
    },

    async saveRecite(unitId, items) {
      YL.state.recite = YL.state.recite || {};
      YL.state.recite[unitId] = { items, updatedAt: Date.now() };
      YL.store.set(localKey("recite"), YL.state.recite);
    },

    async addSession(rec) {
      const list = YL.store.get(localKey("sessions"), []);
      list.unshift(Object.assign({ at: Date.now() }, rec));
      YL.store.set(localKey("sessions"), list.slice(0, 60));
    },

    async getSessions() {
      return YL.store.get(localKey("sessions"), []);
    },

    /* ---------- 班级（本机模拟） ---------- */
    async createClass(name) {
      const code = makeCode(YL.site.inviteLength);
      const classId = "c-" + YL.uid(6);
      const cls = {
        id: classId, name: name, teacherUid: uid(),
        teacherName: (YL.state.profile || {}).name || "老师",
        inviteCode: code, createdAt: Date.now()
      };
      const classes = YL.store.get("demo:classes", {});
      classes[classId] = cls;
      YL.store.set("demo:classes", classes);

      const invites = YL.store.get("demo:invites", {});
      invites[code] = { classId, className: name, teacherName: cls.teacherName };
      YL.store.set("demo:invites", invites);

      await this.saveProfile({ classId, classCode: code, className: name });
      await this.touchMember(classId);
      return cls;
    },

    async findInvite(code) {
      const invites = YL.store.get("demo:invites", {});
      return invites[String(code || "").trim().toUpperCase()] || null;
    },

    async joinClass(code) {
      const inv = await this.findInvite(code);
      if (!inv) throw new Error("邀请码不对，请向老师确认。");
      await this.saveProfile({ classId: inv.classId, classCode: code.toUpperCase(), className: inv.className });
      await this.touchMember(inv.classId);
      return inv;
    },

    async getClass() {
      const p = YL.state.profile || {};
      if (!p.classId) return null;
      const classes = YL.store.get("demo:classes", {});
      return classes[p.classId] || { id: p.classId, name: p.className || "我的班级", inviteCode: p.classCode, teacherName: "老师" };
    },

    async getMembers(classId) {
      const all = YL.store.get("demo:members", {});
      const map = all[classId] || {};
      // 演示模式下只有自己；把自己最新数据补进去
      if (YL.state.profile && YL.state.profile.classId === classId) {
        map[uid()] = memberFromState();
      }
      return Object.keys(map).map(k => map[k]);
    },

    async touchMember(classId) {
      if (!classId) return;
      const all = YL.store.get("demo:members", {});
      all[classId] = all[classId] || {};
      all[classId][uid()] = memberFromState();
      YL.store.set("demo:members", all);
    },

    watchMembers() { return function () {}; }
  };

  /* =========================================================
     云端（Firestore）
     ========================================================= */
  const Cloud = {
    kind: "cloud",
    fs: null,
    db: null,
    unsubs: [],

    async init() {
      const firebase = window.firebase;
      this.fs = firebase.firestore();
      this.db = this.fs;
      const ref = this.fs.collection("users").doc(uid());

      let snap = await ref.get().catch(e => {
        console.error("[YL.db] 读取资料失败", e);
        throw new Error(e.code === "permission-denied"
          ? "没有读取权限，请检查 Firestore 安全规则是否已发布。"
          : "读取云端数据失败：" + e.message);
      });

      if (!snap.exists) {
        await ref.set({
          uid: uid(),
          email: (YL.state.user || {}).email || "",
          name: ((YL.state.user || {}).email || "同学").split("@")[0],
          role: "student",
          classId: "", classCode: "", className: "",
          stats: { correct: 0, total: 0, seconds: 0, sessions: 0 },
          createdAt: Date.now()
        }, { merge: true });
        snap = await ref.get();
      }

      const profile = snap.data() || {};
      profile.stats = profile.stats || { correct: 0, total: 0, seconds: 0, sessions: 0 };
      YL.state.profile = profile;

      // 一次性拉取三份小集合
      const [prog, wrong, recite] = await Promise.all([
        ref.collection("progress").get(),
        ref.collection("wrong").get(),
        ref.collection("recite").get()
      ]);

      YL.state.progress = {};
      prog.forEach(d => { YL.state.progress[d.id] = d.data(); });
      YL.state.wrong = {};
      wrong.forEach(d => { YL.state.wrong[d.id] = d.data(); });
      YL.state.recite = {};
      recite.forEach(d => { YL.state.recite[d.id] = d.data(); });

      this.listen(ref);
      return profile;
    },

    listen(ref) {
      this.unsubs.forEach(fn => { try { fn(); } catch (e) {} });
      this.unsubs = [];

      // 资料（在多端改了名字 / 班级时会同步过来）
      this.unsubs.push(ref.onSnapshot(d => {
        if (!d.exists) return;
        const p = d.data() || {};
        p.stats = p.stats || { correct: 0, total: 0, seconds: 0, sessions: 0 };
        YL.state.profile = p;
        YL.bus.emit("profile", p);
      }));

      this.unsubs.push(ref.collection("progress").onSnapshot(s => {
        s.forEach(d => { YL.state.progress[d.id] = d.data(); });
        s.docChanges().forEach(c => { if (c.type === "removed") delete YL.state.progress[c.doc.id]; });
        YL.bus.emit("data", "progress");
      }, e => console.warn("[YL.db] progress", e)));

      this.unsubs.push(ref.collection("wrong").onSnapshot(s => {
        s.forEach(d => { YL.state.wrong[d.id] = d.data(); });
        s.docChanges().forEach(c => { if (c.type === "removed") delete YL.state.wrong[c.doc.id]; });
        YL.bus.emit("data", "wrong");
      }, e => console.warn("[YL.db] wrong", e)));

      this.unsubs.push(ref.collection("recite").onSnapshot(s => {
        s.forEach(d => { YL.state.recite[d.id] = d.data(); });
        YL.bus.emit("data", "recite");
      }, e => console.warn("[YL.db] recite", e)));
    },

    async saveProfile(patch) {
      const ref = this.db.collection("users").doc(uid());
      await ref.set(patch, { merge: true });
      YL.state.profile = Object.assign({}, YL.state.profile || {}, patch);
      return YL.state.profile;
    },

    async saveProgress(unitId, data) {
      await this.db.collection("users").doc(uid())
        .collection("progress").doc(unitId).set(data, { merge: true });
    },

    async saveWrong(entry) {
      await this.db.collection("users").doc(uid())
        .collection("wrong").doc(entry.qid).set(entry, { merge: true });
    },

    async removeWrong(qid) {
      await this.db.collection("users").doc(uid())
        .collection("wrong").doc(qid).delete();
    },

    async saveRecite(unitId, items) {
      await this.db.collection("users").doc(uid())
        .collection("recite").doc(unitId).set({ items, updatedAt: Date.now() }, { merge: true });
    },

    async addSession(rec) {
      // 只写一条练习记录；累计统计由 afterSession 统一写进 profile，避免重复累加
      try {
        await this.db.collection("users").doc(uid())
          .collection("sessions").add(Object.assign({ at: Date.now() }, rec));
      } catch (e) {
        console.warn("[YL.db] 保存练习记录失败", e);
      }
    },

    async getSessions() {
      try {
        const s = await this.db.collection("users").doc(uid())
          .collection("sessions").orderBy("at", "desc").limit(30).get();
        const out = [];
        s.forEach(d => out.push(d.data()));
        return out;
      } catch (e) { return []; }
    },

    /* ---------- 班级 ---------- */
    async createClass(name) {
      const code = makeCode(YL.site.inviteLength);
      const clsRef = this.db.collection("classes").doc();
      const cls = {
        name: name,
        teacherUid: uid(),
        teacherName: (YL.state.profile || {}).name || "老师",
        inviteCode: code,
        createdAt: Date.now()
      };
      await clsRef.set(cls);
      // 邀请码单独一张表，学生凭码查班级，不用开放整个 classes 集合
      await this.db.collection("invites").doc(code).set({
        classId: clsRef.id,
        className: name,
        teacherName: cls.teacherName,
        createdAt: Date.now()
      });
      await this.saveProfile({ classId: clsRef.id, classCode: code, className: name });
      await this.touchMember(clsRef.id);
      return Object.assign({ id: clsRef.id }, cls);
    },

    async findInvite(code) {
      const c = String(code || "").trim().toUpperCase();
      if (!c) return null;
      const d = await this.db.collection("invites").doc(c).get();
      return d.exists ? d.data() : null;
    },

    async joinClass(code) {
      const inv = await this.findInvite(code);
      if (!inv) throw new Error("邀请码不对，请向老师确认。");
      await this.saveProfile({
        classId: inv.classId,
        classCode: String(code).trim().toUpperCase(),
        className: inv.className
      });
      await this.touchMember(inv.classId);
      return inv;
    },

    async getClass() {
      const p = YL.state.profile || {};
      if (!p.classId) return null;
      const d = await this.db.collection("classes").doc(p.classId).get();
      if (!d.exists) return { id: p.classId, name: p.className || "我的班级", inviteCode: p.classCode, teacherName: "老师" };
      return Object.assign({ id: d.id }, d.data());
    },

    async getMembers(classId) {
      const snap = await this.db.collection("classes").doc(classId).collection("members").get();
      const out = [];
      snap.forEach(d => out.push(d.data()));
      return out;
    },

    async touchMember(classId) {
      if (!classId) return;
      const m = memberFromState();
      await this.db.collection("classes").doc(classId)
        .collection("members").doc(uid()).set(m, { merge: true });
    },

    watchMembers(classId, cb) {
      const un = this.db.collection("classes").doc(classId)
        .collection("members").onSnapshot(s => {
          const out = [];
          s.forEach(d => out.push(d.data()));
          cb(out);
        }, e => console.warn("[YL.db] members", e));
      return un;
    }
  };

  /* =========================================================
     共用小工具
     ========================================================= */
  function makeCode(len) {
    // 去掉容易看错的 0/O/1/I
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < (len || 6); i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function memberFromState() {
    const p = YL.state.profile || {};
    const st = p.stats || {};
    const total = st.total || 0;
    const acc = total ? Math.round(((st.correct || 0) / total) * 100) : 0;

    let levels = 0;
    Object.keys(YL.state.progress || {}).forEach(k => {
      const lv = (YL.state.progress[k] || {}).levels || {};
      levels += Object.keys(lv).length;
    });

    // 错得最多的 6 个考点，供教师端聚合「高频错题」
    const topWrong = Object.keys(YL.state.wrong || {}).map(id => {
      const w = YL.state.wrong[id];
      return { qid: id, k: w.k || "", unitId: w.unitId || "", count: w.count || 1 };
    }).sort((a, b) => b.count - a.count).slice(0, 6);

    return {
      uid: uid(),
      name: p.name || "同学",
      role: p.role || "student",
      accuracy: acc,
      correct: st.correct || 0,
      total: total,
      seconds: st.seconds || 0,
      sessions: st.sessions || 0,
      levels: levels,
      topWrong: topWrong,
      updatedAt: Date.now()
    };
  }

  /* =========================================================
     对外统一接口
     ========================================================= */
  let B = Local;

  const api = {
    get backend() { return B.kind; },
    get fs() { return B.fs; },

    async init(user) {
      B = (YL.auth.mode === "cloud") ? Cloud : Local;
      YL.state.mode = B.kind;
      try {
        return await B.init(user);
      } catch (e) {
        console.error("[YL.db] init", e);
        YL.toast(e.message || "云端数据加载失败");
        throw e;
      }
    },

    saveProfile: (patch) => B.saveProfile(patch),
    saveProgress: (unitId, data) => B.saveProgress(unitId, data),
    saveWrong: (entry) => B.saveWrong(entry),
    removeWrong: (qid) => B.removeWrong(qid),
    saveRecite: (unitId, items) => B.saveRecite(unitId, items),
    addSession: (rec) => B.addSession(rec),
    getSessions: () => B.getSessions(),
    createClass: (name) => B.createClass(name),
    findInvite: (code) => B.findInvite(code),
    joinClass: (code) => B.joinClass(code),
    getClass: () => B.getClass(),
    getMembers: (classId) => B.getMembers(classId),
    touchMember: (classId) => B.touchMember(classId),
    watchMembers: (classId, cb) => B.watchMembers(classId, cb),

    /**
     * 一次练习结束后调用：累计统计 + 写班级排行榜
     */
    async afterSession(rec) {
      const p = YL.state.profile || {};
      const stats = Object.assign({ correct: 0, total: 0, seconds: 0, sessions: 0 }, p.stats || {});
      stats.correct += rec.correct || 0;
      stats.total += rec.total || 0;
      stats.seconds += rec.seconds || 0;
      stats.sessions += 1;

      await api.saveProfile({ stats });
      await api.addSession(rec);

      if (p.classId) {
        try { await api.touchMember(p.classId); } catch (e) { console.warn(e); }
      }
    }
  };

  YL.db = api;

})(window.YL);
