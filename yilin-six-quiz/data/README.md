# 题库格式说明

每个单元一个 `.js` 文件，调用 `YL.registerUnit({...})` 注册。文件名随意，但要在
`data/manifest.js` 的清单里登记。

## 一、单元对象

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | ✅ | 全站唯一，格式 `6a-u1` / `6b-u3` |
| `grade` | `"6a"` / `"6b"` | ✅ | 决定归到六上还是六下 |
| `no` | number | ✅ | 单元号，用于排序 |
| `title` | string | ✅ | 教材单元名，如 `Honesty` |
| `titleCn` | string | ✅ | 中文名，如 `诚实` |
| `bigQuestion` | string |  | 教材 Big question，显示在单元页 |
| `words` | array | ✅ | `{ en, cn }`，听写与词汇题都从这里取 |
| `phrases` | array | ✅ | `{ en, cn }`，短语题从这里取 |
| `grammar` | array | ✅ | 语法卡，见下 |
| `speaking` | array | ✅ | `{ en, cn }`，口语练习句子 |
| `questions` | object | ✅ | `{ grammar: [...], comprehensive: [...] }` |

### grammar 语法卡

```js
{
  id: "g1",                       // 题目用 k:"g1" 引用
  title: "一般过去时：was / were",
  points: ["…", "…"],             // 讲解要点，一条一行
  example: "It was great!",       // 例句（英文）
  pitfall: "看到 yesterday 别再用 is / are。"   // 易错提醒
}
```

建议每个单元 2 张卡：一张讲本单元核心语法，一张讲搭配 / 易错点。

## 二、题目对象

```js
{
  id: "6a-u2-g1",
  type: "词形变化",              // 单项选择 / 词形变化 / 句型转换 / 短语填空
  k: "g2",                      // 关联 grammar.id；词汇题写 "w"
  stem: "Sam ____ (break) the storybook yesterday.",
  options: ["was", "were", "is", "are"],   // 填空题为 null
  answer: "broke",
  explain: "yesterday 是过去时间，break 的过去式是 broke。",
  point: "一般过去时 · 不规则动词 break-broke",
  v: { kind: "verb-form" }
}
```

规则：

1. `options` 有值时，`answer` 必须和选项中**某一项完全一致**（区分大小写）；
2. 填空题 `options: null`，可另加 `accept: ["broke"]` 接受多种写法（可选）；
3. `stem` 里的空格统一写 4 个下划线 `____`，页面会渲染成填空线；
4. `explain` 写「为什么」，`point` 写「考的是什么」，两句都不要省——学生看的就是这两行；
5. `v.kind` 决定变式题怎么生成，见 README 第 7.3 节。

## 三、新增单元

1. 复制 `6a/u1.js` → `6a/u9.js`（或 `6b/u9.js`）；
2. 改 `id`、`no`、`title`、`titleCn`、全部内容；
3. 在 `manifest.js` 加一行 `{ id: "6a-u9", file: "data/6a/u9.js" }`；
4. 运行 `node scripts/validate.js` 自检；
5. 刷新页面。

## 四、常见错误

| 现象 | 原因 |
|---|---|
| 单元不出现 | `manifest.js` 没登记，或 `id` 重复（控制台有警告） |
| 选项点了没反应 / 判分总错 | `answer` 末尾多了空格，或和选项大小写不一致 |
| 听写没有这个词 | 词写在了 `phrases` 里；听写只取 `words` |
| 变式题总是同一道 | `v.kind` 写错（可用值见 README 表），引擎退回同知识点题目了 |
| 知识点显示空白 | 题目的 `k` 指向了不存在的 `grammar.id` |

## 五、6B 说明

`data/6b/` 目前按旧版六下教材（Unit 1 The lion and the mouse … Unit 8 Our dreams）编排。
如果学校使用新版教材，替换 `data/6b/u1.js … u8.js` 的内容即可，程序和格式都不用改。
