/* 题库与变式引擎自检（Node 运行：node scripts/validate.js）
   检查：结构完整、答案在选项内、变式题可生成、重复 id、点数统计。 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const ctx = { console, Math, Date, JSON, setTimeout, clearTimeout, window: {} };
ctx.window.window = ctx.window;
vm.createContext(ctx);

function run(file) {
  const code = fs.readFileSync(path.join(root, file), "utf8");
  vm.runInContext(code, ctx, { filename: file });
}

run("assets/js/core.js");
ctx.YL = ctx.window.YL;
run("assets/js/variant.js");
run("assets/js/quiz.js");

const units = [];
ctx.YL.registerUnit = (u) => units.push(u);

for (const g of ["6a", "6b"]) {
  for (let i = 1; i <= 8; i++) run(`data/${g}/u${i}.js`);
}

let errors = [];
let warns = [];
const ids = new Set();
let qTotal = 0, variantOK = 0, variantFail = [];

function fail(msg) { errors.push(msg); }

units.forEach(u => {
  if (ids.has(u.id)) fail(`单元 id 重复：${u.id}`);
  ids.add(u.id);
  if (!u.title || !u.titleCn) fail(`${u.id} 缺标题`);
  if ((u.words || []).length < 10) fail(`${u.id} 单词太少`);
  if ((u.phrases || []).length < 5) fail(`${u.id} 短语太少`);
  if ((u.grammar || []).length < 1) fail(`${u.id} 缺语法卡`);
  if ((u.speaking || []).length < 3) fail(`${u.id} 口语句子太少`);
  if ((u.questions.grammar || []).length < 5) fail(`${u.id} 语法题少于 5`);
  if ((u.questions.comprehensive || []).length < 3) fail(`${u.id} 综合题少于 3`);

  // 单词重复
  const wordSet = new Set();
  (u.words || []).forEach(w => {
    if (!w.en || !w.cn) fail(`${u.id} 单词缺字段 ${JSON.stringify(w)}`);
    const k = w.en.toLowerCase();
    if (wordSet.has(k)) fail(`${u.id} 单词重复：${w.en}`);
    wordSet.add(k);
  });

  // 语法 id 引用
  const gids = new Set((u.grammar || []).map(g => g.id));

  ["grammar", "comprehensive"].forEach(sec => {
    (u.questions[sec] || []).forEach(q => {
      qTotal++;
      if (!q.id) fail(`${u.id}/${sec} 有题目缺 id`);
      if (!q.stem) fail(`${q.id} 缺题干`);
      if (!q.answer) fail(`${q.id} 缺答案`);
      if (!q.explain || !q.point) fail(`${q.id} 缺解析或知识点`);
      if (q.k && q.k !== "w" && !gids.has(q.k)) fail(`${q.id} 知识点 ${q.k} 不存在`);
      if (q.options) {
        if (q.options.length < 3) fail(`${q.id} 选项太少`);
        if (q.options.indexOf(q.answer) < 0) fail(`${q.id} 答案不在选项里：${q.answer}`);
        if (new Set(q.options).size !== q.options.length) fail(`${q.id} 选项重复`);
      }
      if (!q.v || !q.v.kind) warns.push(`${q.id} 没有变式类型`);

      const v = ctx.YL.variant.make(q, u);
      if (!v) {
        variantFail.push(q.id);
      } else {
        variantOK++;
        if (v.answer == null || v.answer === "") fail(`${q.id} 变式题没有答案`);
        if (v.options && v.options.indexOf(v.answer) < 0) fail(`${q.id} 变式题答案不在选项：${v.answer}`);
        if (v.stem === q.stem && v.answer === q.answer) fail(`${q.id} 变式题与原题完全相同`);

        // 连点两次变式，题干不应重复
        const v2 = ctx.YL.variant.make(q, u);
        if (v2 && v2.stem === v.stem) fail(`${q.id} 连续两次变式题干重复`);
      }
    });
  });
});

// ---------------- 输出 ----------------
console.log("单元数：", units.length);
console.log("题目数：", qTotal);
console.log("变式生成成功：", variantOK, "失败：", variantFail.length);
if (variantFail.length) console.log("  失败题目：", variantFail.slice(0, 20).join(", "));
console.log("警告：", warns.length);
if (warns.length) console.log("  " + warns.slice(0, 10).join("\n  "));

const byGrade = units.reduce((m, u) => { m[u.grade] = (m[u.grade] || 0) + 1; return m; }, {});
console.log("分册：", byGrade);

if (errors.length) {
  console.error("\n❌ 发现 " + errors.length + " 个问题：");
  errors.slice(0, 40).forEach(e => console.error(" - " + e));
  process.exit(1);
} else {
  console.log("\n✅ 题库结构与变式引擎全部通过");
}
