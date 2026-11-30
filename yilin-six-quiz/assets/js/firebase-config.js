/* =============================================================
   译林六年级英语闯关台 · 配置文件
   -------------------------------------------------------------
   ★ 你只需要改这一个文件就能把网站连到自己的 Firebase 项目 ★

   两种运行模式：
   1) firebase 配置留空  → 自动进入「演示模式」：数据只存在本机浏览器，
      可以直接双击 index.html 预览全部功能（不能多端同步）。
   2) 填入 firebase 配置 → 启用真正的账号登录 + 多端同步 + 班级功能。

   配置从哪里拿：Firebase 控制台 → 项目设置 → 你的应用 → SDK 设置和配置
   → 选「配置」，把 firebaseConfig 里的 6 个值填到下面。
   详细图文步骤见 README.md 第 3 节。
   ============================================================= */

window.YL_CONFIG = {

  /* ------- ① Firebase 配置（留空即演示模式） ------- */
  firebase: {
    apiKey: "",              // 例："AIzaSy..."
    authDomain: "",          // 例："yl6-quiz.firebaseapp.com"
    projectId: "",           // 例："yl6-quiz"
    storageBucket: "",       // 例："yl6-quiz.appspot.com"
    messagingSenderId: "",   // 例："1234567890"
    appId: ""                // 例："1:1234567890:web:abcdef"
  },

  /* ------- ② 网站设置 ------- */
  site: {
    title: "译林英语闯关台",

    // 每个关卡算「通过」的正确率（0.8 = 80%）
    passRate: 0.8,

    // 是否允许学生自己点开关卡（true = 不锁，方便自由练习）
    allowSkipLock: true,

    // 只有这些邮箱注册后才是「教师」；留空数组 = 注册时自己选身份
    // 例：["teacher@school.com"]
    teacherEmails: [],

    // 班级邀请码长度
    inviteLength: 6,

    // 听写默认播放间隔（秒）
    dictationInterval: 5
  }
};
