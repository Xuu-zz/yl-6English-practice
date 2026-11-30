# 译林版六年级英语 · 闯关练习台

面向**江苏译林版小学六年级**（6A 六上 / 6B 六下）的刷题与错题网站。
学生端：账号登录、单词听写、语法专项、单元综合、口语朗读、错题本、闯关解锁、班级排行榜。
教师端：创建班级、生成邀请码、查看全班进度 / 高频错题 / 薄弱知识点。

纯前端（HTML + CSS + JavaScript），数据用 **Firebase Auth + Firestore**，部署到 **Vercel**（或 GitHub Pages）。
不需要服务器、不需要数据库运维，一个仓库就能跑。

---

## 1. 功能一览

| 模块 | 能做什么 | 在哪里 |
|---|---|---|
| 账号 | 邮箱 + 密码注册 / 登录；学生、教师两种身份 | `#/login` |
| 多端同步 | 做题记录、错题、闯关进度、背诵打卡跟着账号走 | 自动 |
| 单元资料包 | 每个单元：单词表（点读 + 背诵打勾）、短语汇总、核心语法卡 | `#/book` |
| 单词听写 | 浏览器自动发音，间隔 3/5/8 秒可调、可循环、可看中文提示；网页键盘拼写 | 单元 → 第 1 关 |
| 语法专项 | 按单元考点出题，每题独立计时 | 单元 → 第 2 关 |
| 单元综合 | 词汇 + 语法混合，乱序出题 | 单元 → 第 3 关 |
| 口语练习 | 教材核心句逐句点读、连读、调速、隐藏中文 | 单元 → 第 4 关 |
| 题目交互 | 答案 / 解析 / 核心知识点；一键生成**同考点变式题** | 做题页 |
| 错题本 | 自动收集，按单元 / 题型 / 知识点筛选，一键导出 PDF 打印 | `#/wrong` |
| 激励 | 四关顺序解锁（可在配置里关掉）、正确率与通关数 | 单元页 |
| 班级 | 教师建班 → 6 位邀请码 → 学生加入 → 排行榜 / 教师后台 | `#/class` |
| 素材扩展 | 题库是独立 JSON 文件，按单元加文件即可 | `data/` |

题库现状：**16 个单元**（6A 8 个 + 6B 8 个），共 **160 道**精编题，每道题都带解析、知识点和变式类型；
另有单词 200+、短语 140+、口语句 80 句。6A 按 **2026 秋新版教材**（Unit 1 Try your best … Unit 8 Then and now）编排，
单词表取自教材 Word lists。

### 界面预览

| 首页（电脑） | 单元页（电脑） |
|---|---|
| ![首页](docs/screenshots/home-desktop.png) | ![单元页](docs/screenshots/unit-desktop.png) |

| 做题反馈：答案 / 解析 / 知识点 / 变式 | 教师后台：进度 · 薄弱点 · 高频错题 |
|---|---|
| ![做题](docs/screenshots/quiz-feedback.png) | ![教师后台](docs/screenshots/teacher-dashboard.png) |

| 手机：首页 | 手机：虚拟键盘听写 |
|---|---|
| ![手机首页](docs/screenshots/mobile-home.png) | ![手机键盘](docs/screenshots/mobile-keyboard.png) |

---

## 2. 目录结构

```
yilin-six-quiz/
├── index.html                 # 唯一页面（单页应用外壳）
├── assets/
│   ├── css/style.css          # 全部样式（配色变量在文件顶部）
│   └── js/
│       ├── firebase-config.js # ★ 你唯一需要改的文件（填 Firebase 密钥）
│       ├── core.js            # 工具、提示条、弹窗、全局状态
│       ├── tts.js             # 语音朗读（Web Speech API）
│       ├── keyboard.js        # 网页虚拟键盘（防手机输入法联想）
│       ├── variant.js         # 同考点变式题引擎
│       ├── auth.js            # 注册 / 登录 / 演示模式
│       ├── db.js              # Firestore 读写 / 本地存储 / 班级
│       ├── units.js           # 题库加载
│       ├── quiz.js            # 刷题引擎 + 结果页 + 闯关进度
│       ├── dictation.js       # 单词听写
│       ├── speaking.js        # 口语练习
│       ├── wrongbook.js       # 错题本 + 打印导出
│       ├── classroom.js       # 班级 / 排行榜 / 教师后台
│       └── app.js             # 路由 + 首页 / 单元页 / 我的
├── data/
│   ├── manifest.js            # 题库清单（新增单元在这里加一行）
│   ├── 6a/u1.js … u8.js       # 六上八个单元
│   └── 6b/u1.js … u8.js       # 六下八个单元
├── docs/screenshots/          # 界面截图
├── scripts/
│   └── validate.js            # 题库自检（node scripts/validate.js）
├── firestore.rules            # Firestore 安全规则（必须发布）
├── firestore.indexes.json     # 索引配置（本项目不需要复合索引）
├── vercel.json                # Vercel 静态部署配置
├── .nojekyll                  # GitHub Pages 用，防止下划线目录被忽略
├── .gitignore
├── LICENSE
└── README.md
```

---

## 3. 先在电脑上试一下（不用任何账号）

1. 解压后**双击 `index.html`**。
2. 点右上角「登录」→「注册新账号」，随便填一个邮箱和 6 位密码。
3. 这时是**演示模式**：数据只存在这台电脑的浏览器里，刷新不会丢，换设备不会同步。

> 语音朗读需要浏览器支持 Web Speech API。推荐 **Edge / Chrome**（Windows 自带 Edge 就行）。
> 如果没声音：检查系统音量、浏览器是否静音；Edge 第一次发音可能要等 1 秒加载语音包。

想用本地服务器预览（更接近线上环境）：

```bash
# 在项目根目录执行（需要 Python）
python -m http.server 8080
# 浏览器打开 http://localhost:8080
```

---

## 4. 正式上线：Firebase + GitHub + Vercel

整体顺序：**先建 Firebase 项目 → 把密钥填进配置 → 上传 GitHub → Vercel 导入仓库**。
全程不需要写代码，按下面点就行。

### 4.1 建 Firebase 项目（约 5 分钟）

1. 打开 <https://console.firebase.google.com/>，用 Google 账号登录。
2. 点「添加项目」→ 项目名称随便填（如 `yl6-quiz`）→ 继续 → 关闭 Google Analytics（不需要）→ 创建。
3. 左侧 **Build → Authentication** → 「开始使用」→ **Sign-in method** → 选「电子邮件/密码」→ 启用 → 保存。
4. 左侧 **Build → Firestore Database** → 「创建数据库」→ 选**生产模式** → 位置选 `asia-east1`（台湾）→ 创建。
5. 左上齿轮 **项目设置** → 页面下方「你的应用」→ 点 **`</>`**（Web）→ 应用昵称随便填 → 注册应用。
6. 复制弹出的 `firebaseConfig`，只需要这 6 个值：

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "yl6-quiz.firebaseapp.com",
  projectId: "yl6-quiz",
  storageBucket: "yl6-quiz.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
```

### 4.2 把密钥填进项目

打开 `assets/js/firebase-config.js`，把这 6 个值粘进去：

```js
window.YL_CONFIG = {
  firebase: {
    apiKey: "AIza...",
    authDomain: "yl6-quiz.firebaseapp.com",
    projectId: "yl6-quiz",
    storageBucket: "yl6-quiz.appspot.com",
    messagingSenderId: "1234567890",
    appId: "1:1234567890:web:abcdef"
  },
  site: {
    title: "译林英语闯关台",
    passRate: 0.8,          // 每关通过线 80%
    allowSkipLock: true,    // true = 不锁关卡，学生可自由练习
    teacherEmails: [],      // 留空 = 注册时自己选身份；填了名单 = 只有名单邮箱是教师
    inviteLength: 6,
    dictationInterval: 5
  }
};
```

保存后刷新页面：右上角登录页会从「演示模式」变成「云端同步」。

> ⚠️ 这些 key 本来就是要放在前端代码里的（Firebase Web 配置不是密码），
> 真正保护数据的是下一步的**安全规则**。

### 4.3 发布 Firestore 安全规则（必做）

1. Firebase 控制台 → **Firestore Database → 规则**。
2. 把项目根目录 `firestore.rules` 的全部内容粘进去，覆盖原来的。
3. 点「发布」。

规则的效果：

- 每个学生只能读写**自己**的 `users/{uid}` 及其下面的进度、错题、背诵、练习记录；
- 班级信息登录后可读；只有创建者（教师）能改；
- 班级成员表：学生只能写自己那一行，教师能读本班全部；
- 邀请码表：登录后可查（用于加入班级），不能乱改。

### 4.4 授权域名（否则登录会报错）

Firebase 控制台 → **Authentication → Settings → Authorized domains**：

- `localhost` 默认已在列表里（本地调试用）；
- 部署到 Vercel 后，把 Vercel 给你的域名（如 `yl6-quiz.vercel.app`）添加进去；
- 用自己的域名也要加进去。

没加会提示「当前网址没有加入 Firebase 授权域名」。

### 4.5 上传到 GitHub

**方法 A：网页上传（不会命令行就用这个）**

1. 登录 <https://github.com> → 右上角 `+` → New repository。
2. 名称填 `yilin-six-quiz`，选 **Public**（Vercel 免费版需要）→ Create。
3. 进入仓库 → 「uploading an existing file」→ 把**解压后的所有文件和文件夹**拖进去
   （注意：`index.html` 必须在仓库根目录，不要多套一层文件夹）→ Commit。

**方法 B：命令行**

```bash
cd yilin-six-quiz
git init
git add .
git commit -m "init: 译林六年级英语闯关台"
git branch -M main
git remote add origin https://github.com/你的用户名/yilin-six-quiz.git
git push -u origin main
```

### 4.6 Vercel 导入并自动部署

1. 打开 <https://vercel.com>，用 GitHub 账号登录。
2. **Add New → Project → Import Git Repository**，选刚才的仓库。
3. 配置保持默认即可（Framework Preset 选 **Other**，Build Command 留空，Output Directory 留空或 `.`）。
4. 点 **Deploy**，约 30 秒完成，得到一个 `https://xxx.vercel.app` 网址。
5. **别忘了**回到 4.4，把这个域名加进 Firebase 授权域名。

之后：**每次在 GitHub 上改文件（网页编辑或 push），Vercel 都会自动重新构建**，一两分钟后线上就是新版。
不需要手动点部署。

> 也可以用 GitHub Pages：仓库 Settings → Pages → Source 选 `main` / `root` → Save。
> 网址是 `https://用户名.github.io/yilin-six-quiz/`，同样要把它加进 Firebase 授权域名。

### 4.7 上线后 3 分钟自检

- [ ] 打开网址 → 注册一个学生账号 → 刷新后仍是登录状态
- [ ] 做 3 道题 → 错题本里出现错题
- [ ] 手机浏览器登录同一账号 → 进度和错题都在（多端同步成功）
- [ ] 注册教师账号 → 班级 → 创建班级 → 拿到 6 位邀请码
- [ ] 用学生账号输入邀请码 → 教师端排行榜出现该学生

---

## 5. 教师 / 学生怎么用

### 教师

1. 注册时身份选「**我是教师**」（如果配置了 `teacherEmails`，只有名单内邮箱能成为教师）。
2. 「班级」→ 填班级名称 → 创建 → 得到 6 位邀请码（可一键复制）。
3. 把邀请码发到班级群；学生加入后，你的后台会出现：
   - **学生进度**：每人正确率、通过关卡数、练习时长；
   - **薄弱知识点**：按错题量排序，直接决定下节课讲什么；
   - **高频错题**：题干 + 正确答案，可投屏讲评。
4. 电脑投屏、平板巡视都可以；页面按平板优先设计。

### 学生

1. 注册（可填老师给的邀请码，也可以之后在「班级」里加）。
2. 首页选六上 / 六下 → 选单元 → 从第 1 关开始。
3. 每道题提交后立刻看到答案、解析和核心知识点；点「同考点变式」再练一道同类型题。
4. 做错自动进错题本；同一道题连对 2 次会自动移出。
5. 错题本 → 「导出 PDF / 打印」→ 手机选「存储为 PDF」，电脑选「另存为 PDF」。

---

## 6. Firestore 数据结构

```
users/{uid}
  name, email, role("student"|"teacher"), classId, classCode, className,
  stats: { correct, total, seconds, sessions }, createdAt
users/{uid}/progress/{unitId}
  levels: { l1:{best,correct,total,at}, l2:{…}, l3:{…}, l4:{…} }, seconds, updatedAt
users/{uid}/wrong/{qid}
  unitId, grade, type, k, stem, options, answer, explain, point, count, streak, lastAt
users/{uid}/recite/{unitId}
  items: ["w:honesty", "p:tell a lie", …], updatedAt
users/{uid}/sessions/{autoId}
  unitId, mode, correct, total, seconds, at
classes/{classId}
  name, teacherUid, teacherName, inviteCode, createdAt
classes/{classId}/members/{uid}
  name, role, accuracy, correct, total, seconds, sessions, levels, topWrong[], updatedAt
invites/{code}
  classId, className, teacherName, createdAt
```

- 排行榜按 `accuracy` → `levels` 排序，时长只展示不参与排名。
- 教师端「高频错题 / 薄弱知识点」来自每个成员 `topWrong` 的聚合，不需要读取学生私有数据。
- 所有集合都按 `classId` 隔离，跨班看不到。

---

## 7. 题库：修改与新增单元

题库完全独立于程序，**加单元不用改 JS 逻辑**。

### 7.1 单元文件长什么样

`data/6a/u1.js`：

```js
YL.registerUnit({
  id: "6a-u1",          // 唯一 id，6a = 六上，6b = 六下
  grade: "6a",
  no: 1,                 // 单元号，用于排序
  title: "Try your best",
  titleCn: "尽你最大的努力",
  bigQuestion: "How should you face new difficulties?",

  words: [ { en: "poster", cn: "海报，招贴画" }, … ],
  phrases: [ { en: "take part in", cn: "参加" }, … ],

  grammar: [{
    id: "g1",
    title: "一般过去时（一）：was / were",
    points: ["…", "…"],          // 讲解要点，逐条显示
    example: "It was great!",
    pitfall: "看到 yesterday 别再用 is / are。"
  }],

  speaking: [ { en: "It was great!", cn: "太棒了！" }, … ],

  questions: {
    grammar: [ … 语法专项题 … ],
    comprehensive: [ … 综合题 … ]
  }
});
```

### 7.2 一道题怎么写

```js
{
  id: "6a-u1-g1",                 // 全站唯一
  type: "单项选择",                // 或 "词形变化" / "句型转换" / "短语填空"
  k: "g1",                        // 关联 grammar 的 id；词汇题写 "w"
  stem: "It ____ great last Sunday.",
  options: ["was", "were", "is", "are"],   // 填空题为 null
  answer: "was",                  // 必须和 options 里的一项完全一致
  explain: "last Sunday 是过去时间，主语 it 是单数，用 was。",
  point: "一般过去时 · was / were 的选择",
  v: { kind: "be-choice" }        // 变式类型，见下表
}
```

### 7.3 变式类型（`v.kind`）

| kind | 生成什么 | 适用题型 |
|---|---|---|
| `vocab-choice` | 从本单元词表另取一个词，做英译中 / 中译英选择 | 词汇选择题（中译英需加 `v.dir:"cn2en"`） |
| `vocab-spell` | 看另一个中文写单词 | 单词拼写 |
| `phrase-choice` | 从本单元短语表另取一条 | 短语中译英 |
| `verb-form` | 换一个动词，考过去式 / 词形 | 词形变化 |
| `be-choice` | 换主语 / 时间，考 was / were | 单项选择 |
| `did-choice` | 换句子，考 didn't / Did | 单项选择 |
| `wh-choice` | 换答句，考疑问词 | 单项选择 |
| `will-choice` / `will-question` | 换场景，考 will 陈述 / 疑问 | 单项选择、填空 |
| `ordinal` | 换月份 / 日期，考序数词 | 单项选择 |
| `exclam` | 换形容词 / 名词，考 What / How | 单项选择 |
| `sva-choice` | 换主语，考三单 | 单项选择、词形 |
| `modal-choice` | 换句子，考 must / mustn't | 单项选择 |
| `quantity` | 换名词，考 a few / a little | 单项选择 |
| `future` | 换主语，考 be going to | 单项选择 |

> 写错或留空也不会崩：引擎会退回到「同单元、同知识点、同题型」的其它题目当变式。

### 7.4 新增一个单元（三步）

1. 复制 `data/6a/u1.js` → 改名 `data/6a/u9.js`，改 `id`、`no`、`title`、单词、题目。
2. 打开 `data/manifest.js`，在数组里加一行：

```js
{ id: "6a-u9", file: "data/6a/u9.js" }
```

3. 刷新页面。首页和资料包会自动出现 U9。

### 7.5 改完自检（强烈建议）

```bash
node scripts/validate.js
```

会检查：id 是否重复、答案是否在选项里、解析 / 知识点是否为空、每道题能否生成变式、单词是否重复等。
看到 `✅ 题库结构与变式引擎全部通过` 再上传。

---

## 8. 常见问题

**Q：手机上听写没有声音？**
先确认手机没静音、媒体音量打开；iOS 需要先点一下页面（浏览器限制），再点「再听一次」。
微信内置浏览器对语音支持不稳定，建议用系统浏览器（Safari / Chrome / Edge）打开。

**Q：为什么输入时弹出的是网页键盘？**
故意的。手机第三方输入法的英文联想会让学生选错词，所以英文作答一律用网页键盘。
电脑上直接用物理键盘也能输入，按 Enter 提交。

**Q：点「导出 PDF」没反应？**
会调起浏览器打印窗口。手机上选「存储为 PDF」/「打印」，电脑上打印机选「另存为 PDF」。
如果被拦截，检查浏览器是否禁用了弹窗/打印。

**Q：学生说看不到班级排行榜？**
先确认学生已输入邀请码加入班级；再确认教师端「学生进度」里有人。
云端模式下，学生要完成一次练习（或重新进入班级页）才会写排行榜数据。

**Q：邀请码无效？**
邀请码区分大小写但输入时会自动转大写；确认没有把 `0/O`、`1/I` 看错（生成时已避开这些字符）。

**Q：换了设备，数据没了？**
演示模式（没填 Firebase）只存本机。填好配置并登录同一邮箱后才会多端同步。
无痕模式、清理浏览器数据也会丢本地记录。

**Q：想让学生必须按顺序通关？**
把 `firebase-config.js` 里的 `allowSkipLock` 改成 `false`。
规则：第 1 关通过（≥80%）才解锁第 2 关，以此类推。

**Q：想限制只有某几个邮箱能当老师？**
把 `teacherEmails` 填成邮箱数组，例如 `["teacher@xx.com"]`，注册时非名单邮箱自动成为学生。

**Q：登录时提示「Firebase 连接失败，已进入本机演示模式」？**
说明浏览器没连上 Firebase（`gstatic.com`）。常见原因：校园网/公司网限制、代理不稳定。换手机热点或换个网络重试；
在连上之前，演示模式仍然可以正常练习，只是数据不跨设备。

**Q：直接双击 index.html 能登录 Firebase 账号吗？**
不能。Firebase 登录要求 `http://` 或 `https://` 页面，`file://` 只能进演示模式。
本地调试请用 `python -m http.server 8080`，线上用 Vercel / GitHub Pages 的网址。

**Q：题库版权？**
教材单词表、句型来自译林版教材，仅用于课堂教学；题目解析为本项目编写。请勿公开售卖。

---

## 9. 已知限制

- 语音朗读依赖浏览器自带语音包，不同设备音色不同；**不能**录音评分（没有接入测评 API）。
- 「导出 PDF」走浏览器打印，排版以 A4 为目标，各浏览器分页可能略有差异。
- 排行榜按正确率排名，做题量很小的学生可能排得靠前；教师端同时显示了练习次数与时长，可自行判断。
- 每个账号对应一个班级；带多个班建议用不同教师账号。
- 6B 题库按用户提供的**旧版六下教材**（Unit 1 The lion and the mouse … Unit 8 Our dreams）编排；
  若学校已换新版六下，按第 7 节替换 `data/6b/` 即可，程序不用改。

---

## 10. 开发与验证

```bash
node scripts/validate.js     # 题库 + 变式引擎自检（160 题全过）
```

项目没有构建步骤，改完文件刷新即可；Vercel 上 push 后自动重建。

## License

MIT，见 `LICENSE`。教材相关文字版权归原出版社，本项目仅用于教学。
