# knowledge-explainer-skill

把一份 **markdown 文稿**,自动生成**讲解动画视频** — Remotion + AI Agent 驱动。

```bash
node cli.js examples/script.md out/example.mp4
```

→ 一份文稿 → 一行命令 → 出 mp4。

## 它能做什么

| 输入 | 输出 |
|---|---|
| 一份分页 markdown(类似 PPT 大纲) | 1280×720 mp4,带动画、过渡、配色 |

每页文稿对应一个**版式**(template),内置 6 种常用版式:

| 版式 | 用途 |
|---|---|
| `Title` | 章节开场标题页 |
| `ContentCard` | 标题 + 列表(知识点 / 步骤 / 要点) |
| `TwoColumn` | 输入 → 箭头 → 输出对比 |
| `Triangle` | 几何题专用(动画绘制 + 公式 + 答案) |
| `BeforeAfter` | **数值/时长前后对比**(波形条 / 时间轴削减,动画化) |
| `Outro` | 收尾大字 + CTA |

不够用?**让你的 AI agent(Claude Code / Cursor / Hermes)** 在 `custom/` 目录创建自定义版式,文件名跟 script.md 里的段名一致即可。

## 安装

```bash
git clone https://github.com/znyupup/knowledge-explainer-skill
cd knowledge-explainer-skill
npm install
```

依赖只有 Remotion(自动装好)。需要系统级 `ffmpeg`(`brew install ffmpeg`)。

## 用法

### 1. 写一份 script.md

参考 [`examples/script.md`](examples/script.md):

````markdown
---
title: 三角形面积怎么算
fps: 30
width: 1280
height: 720
---

## Title
title: 三角形面积怎么算?
subtitle: 5 分钟讲明白
duration: 4

## ContentCard
title: 已知什么
color: "#6c5ce7"
items:
  - 📐 底边 = 10cm
  - 📏 高 = 6cm
  - 🧮 面积 = 底×高÷2
duration: 5

## Triangle
title: 套公式算一下
base: 10
height: 6
unit: cm
formula: 底 × 高 ÷ 2
result: 30
resultUnit: cm²
duration: 9

## Outro
title: 一份文稿,出片
cta: 安装 skill 试试
duration: 4
````

每段 `## 模板名` 后面跟该模板的入参(YAML 风格)。`duration` 单位是秒。

### 2. 跑命令

```bash
node cli.js examples/script.md out/my_video.mp4
```

输出:

```
🔍 解析文稿...
   📄 标题: 三角形面积怎么算
   🎬 5 个场景, 共 26s
🤖 生成 React 代码...
🎬 调用 Remotion 渲染...
✅ 成片输出: out/my_video.mp4 (1.7 MB, 13.9s 渲染)
```

### 3. 看成片

```bash
open out/my_video.mp4
```

## 给 Agent 用(自定义版式)

如果你需要的版式不在内置 5 个里,**让你的 AI agent 自动生成**。

### 例:你想加一个"⏱ 倒计时" 版式

在 `script.md` 里写:
```markdown
## CountdownTimer
seconds: 5
message: 即将进入下一页
duration: 6
```

跑 cli 时会报错:`找不到模板 CountdownTimer`。
告诉你的 agent:
> "在 custom/CountdownTimer.jsx 里实现这个 Remotion 组件,参考 custom/_TEMPLATE.jsx.example"

agent 写完后再跑一次 cli,就能渲染了。

**对 agent 友好**:`custom/_TEMPLATE.jsx.example` 已经写好了模板示例 + Remotion 常用 API 速查。

## 推荐 Agent

| Agent | 命令 |
|---|---|
| **Claude Code**(推荐) | `claude code` 然后 "帮我用这份文稿做视频" |
| Cursor | 把 cli 调用做成 task |
| Hermes | `hermes skills add` |

## 工作原理

```
script.md
   ↓ parser.js 解析
[scene 列表]
   ↓ generator.js 生成
src/_generated.jsx + src/_generated_index.jsx
   ↓ npx remotion render
out/video.mp4
```

每个 scene 是 `{template, props, durationInFrames}` 三元组。Generator 把它们组合成一个 Remotion `<Composition>`,用 `<Sequence>` 串联,然后调 Remotion CLI 渲染。

## License

MIT — 你可以自由修改、商用、二次封装。

## 反馈

发 issue 到 [GitHub](https://github.com/znyupup/knowledge-explainer-skill/issues)。
