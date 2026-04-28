---
name: knowledge-explainer-skill
version: 0.1.0
type: video-generation
---

# knowledge-explainer-skill

> Skill 元信息文件 — 给 AI agent 读取使用

## 触发场景

当用户:
- 想把一份文档变成视频
- 提到"讲解动画"、"知识科普视频"、"科普讲解"
- 给你一份 markdown / Word / 笔记类内容,问能不能做成视频
- 提到"用 Remotion 做视频"

## 工作流程

1. **读取用户文档**
   - 路径通常在 `~/Downloads/`,文件可能是 `.md` / `.txt` / 复制黏贴的内容
   - 如果不是 markdown,先转换成 markdown

2. **生成 script.md**
   - 参考 [examples/script.md](examples/script.md) 的格式
   - 每个章节 `## 模板名`,选择合适的内置模板
   - 每页给一个 `duration`(秒)
   - 复杂可视化(几何图、电路图等)用 `## CustomXxx` 段名

3. **检查模板**
   - 内置: Title / ContentCard / TwoColumn / Triangle / Outro
   - 如果用户内容需要的版式不在内置里,**主动在 custom/ 创建 jsx 文件**
     - 文件名 = script.md 里的段名(`## CustomFunFact` → `custom/CustomFunFact.jsx`)
     - 参考 [custom/_TEMPLATE.jsx.example](custom/_TEMPLATE.jsx.example)
     - 用 Remotion API: useCurrentFrame / useVideoConfig / interpolate / spring

4. **跑渲染**
   ```
   node cli.js script.md out/video.mp4
   ```

5. **检查输出**
   - 看时长是否符合预期
   - 看渲染日志有无错误
   - 用 `open out/video.mp4` 让用户自己看

## 内置模板速查

| 模板 | 关键参数 | 适用场景 |
|---|---|---|
| `Title` | `title, subtitle` | 章节开头 |
| `ContentCard` | `title, items[], color` | 知识点列表 / 步骤拆解 |
| `TwoColumn` | `title, left[], right[], callout` | 输入→输出对比 |
| `Triangle` | `base, height, formula, result` | 三角形几何题 |
| `BeforeAfter` | `title, before, after, unit, viz` | **数值/时长前后对比**(波形条 / 时间轴削减,动画) |
| `Outro` | `title, cta` | 收尾 / CTA |

`BeforeAfter` 的 `viz`:
- `bars` — 两组波形条柱对比(适合数值类:音量、得分、占比)
- `duration` — 横条对比 + 削掉的碎片飞出(适合时长类:剪辑前后、加载耗时)

## Custom 模板生成原则

- 每个 custom 文件 export 一个跟文件同名的 React component
- 用 Remotion API 写动画(不要用 setTimeout / setInterval)
- 字号:标签 14, 正文 22, 标题 28-44, 大字 60+
- 颜色:bg #0a0a0f, 主色 #6c5ce7 / #00cec9, 文字 #fff
- 出现节奏:先静(0-22f)再入场,避免一次全出

## 推荐用户动作

```bash
# 1. 装 skill
git clone https://github.com/znyupup/knowledge-explainer-skill
cd knowledge-explainer-skill
npm install

# 2. 写文稿(或让 agent 写)
vim examples/my_topic.md

# 3. 跑 skill
node cli.js examples/my_topic.md out/my_topic.mp4

# 4. 看
open out/my_topic.mp4
```
