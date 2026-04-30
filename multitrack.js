#!/usr/bin/env node
// multitrack.js — 施工图模式
//
// `node cli.js examples/script.md --multitrack`
//
// 不走 Remotion 渲染,而是输出 srt_tracks/ 文件夹:
//   特效字_红.srt     — 核心概念（只标首次出现,不超8个）
//   特效字_绿.srt     — 公式读法/转折词
//   配图轨道.srt       — [IMG: 描述 | 位置 | 动画]
//   施工说明书.md      — 字体/颜色/动画建议
//
// 设计哲学:
//   AI 当策划,人类掌握审美决策权。
//   最终剪辑台上的字体颜色动画,由人类导演决定。
//   AI 的输出是"施工图纸",不是"最终成品"。

const fs = require('fs');
const path = require('path');

// ─── 模板权重 & 知识类别映射 ──────────────────────────────────────

const TEMPLATE_WEIGHT = {
  Title:       0,   // 纯标题,无实质知识内容
  ContentCard: 3,   // 知识点密集
  TwoColumn:   2,   // 对比类知识点
  Triangle:    3,   // 公式 + 几何
  BeforeAfter: 2,   // 数值对比
  Outro:       0,   // 收尾
};

// ─── 核心分析函数 ─────────────────────────────────────────────────

function analyzeScript(parsed) {
  const { meta, scenes } = parsed;
  const fps = meta.fps || 30;

  // 存放结构化轨道数据
  const tracks = {
    red: [],       // { text, startSec, endSec, sceneIndex, template }
    green: [],     // { text, startSec, endSec, sceneIndex, template }
    images: [],    // { description, position, animation, startSec, endSec, sceneIndex, template }
  };

  const seenCoreConcepts = new Set();  // 去重:同概念只标首次

  let cumSec = 0;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const durationSec = scene.durationInFrames / fps;
    const startSec = Math.round(cumSec * 100) / 100;
    const endSec   = Math.round((cumSec + durationSec) * 100) / 100;
    const tmpl = scene.template;
    const props = scene.props || {};
    const weight = TEMPLATE_WEIGHT[tmpl] || 1;

    // ── 红字: 核心概念 ──
    if (weight >= 2) {
      const concepts = extractCoreConcepts(tmpl, props);
      for (const concept of concepts) {
        const key = concept.toLowerCase().trim();
        if (!seenCoreConcepts.has(key) && seenCoreConcepts.size < 8) {
          seenCoreConcepts.add(key);
          tracks.red.push({
            text: concept,
            startSec,
            endSec,
            sceneIndex: i,
            template: tmpl,
          });
        }
      }
    }

    // ── 绿字: 公式/转折/数字关键信息 ──
    if (weight >= 1) {
      const formulas = extractFormulas(tmpl, props);
      for (const f of formulas) {
        tracks.green.push({
          text: f,
          startSec,
          endSec,
          sceneIndex: i,
          template: tmpl,
        });
      }
    }

    // ── 配图建议 ──
    const imgSuggestions = suggestImages(tmpl, props);
    for (const img of imgSuggestions) {
      tracks.images.push({
        ...img,
        startSec,
        endSec,
        sceneIndex: i,
        template: tmpl,
      });
    }

    cumSec += durationSec;
  }

  return tracks;
}

// ─── 概念提取器 ───────────────────────────────────────────────────

function extractCoreConcepts(tmpl, props) {
  const concepts = [];

  switch (tmpl) {
    case 'ContentCard':
      if (props.title) concepts.push(props.title);
      if (props.items && Array.isArray(props.items)) {
        for (const item of props.items) {
          // 去 emoji,取实质性文本
          const clean = item.replace(/^[🎬🔍🎵💡🎙👁📝🔊👀🔧⚙️💬🚀📐📏🧮]+ /, '').trim();
          // 提取冒号前的名词性短语作为概念
          const parts = clean.split(/[：:]/);
          if (parts.length >= 2) {
            concepts.push(parts[0].trim());
          } else if (clean.length > 3) {
            concepts.push(clean);
          }
        }
      }
      break;

    case 'TwoColumn':
      if (props.title) concepts.push(props.title);
      if (props.callout) concepts.push(props.callout);
      if (props.leftLabel) concepts.push(props.leftLabel);
      if (props.rightLabel) concepts.push(props.rightLabel);
      break;

    case 'Triangle':
      if (props.formula) concepts.push(`公式: ${props.formula}`);
      if (props.result) concepts.push(`结果: ${props.result}${props.resultUnit || ''}`);
      break;

    case 'BeforeAfter':
      if (props.title) concepts.push(props.title);
      break;

    case 'DoublePendulum':
    case 'PaperFold':
    case 'AlgorithmBubble':
    case 'CustomFunFact':
      if (props.caption) concepts.push(props.caption);
      if (props.fact) concepts.push(props.fact);
      if (props.title) concepts.push(props.title);
      break;

    default:
      if (props.title) concepts.push(props.title);
      if (props.caption) concepts.push(props.caption);
      if (props.fact) concepts.push(props.fact);
      break;
  }

  return concepts.filter(Boolean).slice(0, 3);
}

// ─── 公式/数字提取器 ──────────────────────────────────────────────

function extractFormulas(tmpl, props) {
  const formulas = [];

  switch (tmpl) {
    case 'Triangle':
      if (props.formula) formulas.push(props.formula);
      if (props.base != null && props.height != null) {
        formulas.push(`${props.base}×${props.height}÷2`);
      }
      if (props.result != null) {
        formulas.push(`${props.result}${props.resultUnit || ''}`);
      }
      break;

    case 'ContentCard':
      if (props.items && Array.isArray(props.items)) {
        for (const item of props.items) {
          // 含数字或公式符号的 item
          if (/[\d÷×=+\-*/%]/.test(item)) {
            formulas.push(item.replace(/^[📐📏🧮🎬🔍🎵💡🎙👁📝🔊]+ /, '').trim());
          }
        }
      }
      break;

    case 'BeforeAfter':
      if (props.before != null && props.after != null) {
        formulas.push(`${props.beforeLabel || '前'}: ${props.before}${props.unit || ''} → ${props.afterLabel || '后'}: ${props.after}${props.unit || ''}`);
      }
      break;

    case 'PaperFold':
      formulas.push('指数增长: 每折一次厚度翻倍 ×42次');
      break;

    case 'DoublePendulum':
      formulas.push('初始角度差 0.001°');
      break;

    case 'AlgorithmBubble':
      formulas.push('5波收敛 → 信息茧房');
      break;

    default:
      if (props.formula) formulas.push(props.formula);
      break;
  }

  return formulas;
}

// ─── 配图建议器 ───────────────────────────────────────────────────

function suggestImages(tmpl, props) {
  const suggestions = [];

  switch (tmpl) {
    case 'Title':
      if (props.title) {
        suggestions.push({
          description: `标题背景: ${props.title}`,
          position: 'fullscreen bg',
          animation: 'slow zoom-in 5%',
        });
      }
      break;

    case 'ContentCard':
      if (props.items && Array.isArray(props.items)) {
        for (const item of props.items) {
          const match = item.match(/^([\p{Emoji}+])\s+(.+)/u);
          if (match) {
            const emoji = match[1];
            const desc = match[2];
            if (shouldHaveImage(emoji, desc)) {
              suggestions.push({
                description: `${emoji} ${desc.split(/[：:]/)[0] || desc}`,
                position: `scene sidecard`,
                animation: 'fade-in from right',
              });
            }
          }
        }
      }
      break;

    case 'TwoColumn':
      if (props.left && Array.isArray(props.left)) {
        suggestions.push({
          description: `左侧: ${props.left.slice(0, 2).join(' · ')}`,
          position: 'left column',
          animation: 'slide-in from left',
        });
      }
      if (props.right && Array.isArray(props.right)) {
        suggestions.push({
          description: `右侧: ${props.right.slice(0, 2).join(' · ')}`,
          position: 'right column',
          animation: 'slide-in from right',
        });
      }
      break;

    case 'Triangle':
      suggestions.push({
        description: `三角形: 底${props.base}${props.unit || ''} × 高${props.height}${props.unit || ''}`,
        position: 'center main',
        animation: 'draw stroke in 1.5s',
      });
      break;

    case 'BeforeAfter':
      if (props.viz === 'bars') {
        suggestions.push({
          description: `波形条对比: ${props.before} → ${props.after}${props.unit || ''}`,
          position: 'center main',
          animation: 'bar grow + color transition',
        });
      } else {
        suggestions.push({
          description: `时间轴削减: ${props.before}${props.unit || ''} → ${props.after}${props.unit || ''}`,
          position: 'center main',
          animation: 'timeline shrink + particles fly off',
        });
      }
      break;

    case 'DoublePendulum':
      suggestions.push({
        description: '双摆混沌轨迹,两条路径初始重合后分叉',
        position: 'center main',
        animation: 'trail drawing over time',
      });
      break;

    case 'PaperFold':
      suggestions.push({
        description: '指数增长柱状图: 从0.1mm到月球距离',
        position: 'center main',
        animation: 'log-scale bars growing sequentially',
      });
      break;

    case 'AlgorithmBubble':
      suggestions.push({
        description: '24格视频卡grid,5波收敛到单一色',
        position: 'center full',
        animation: 'grid collapse + color convergence',
      });
      break;

    case 'Outro':
      if (props.title) {
        suggestions.push({
          description: `收尾大字: ${props.title}`,
          position: 'center hero',
          animation: 'scale-in + glow',
        });
      }
      break;
  }

  return suggestions;
}

function shouldHaveImage(emoji, desc) {
  // 跳过纯文字描述性的 emoji,只对具体物象出配图建议
  const concrete = ['📐', '📏', '🔬', '⚗️', '🌍', '🌙', '🚀', '🦋', '📷', '🎬', '🎵',
                    '🔊', '🎙', '👁', '💻', '📱', '🖥', '🏢', '🌋', '🏔', '🐘', '🦈'];
  return concrete.includes(emoji);
}

// ─── 时间格式化: SSC 或 MM:SS ─────────────────────────────────────

function fmtTime(sec) {
  const totalMs = Math.round(sec * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  // SubRip 格式: hh:mm:ss,mmm
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function fmtLine(index, startSec, endSec, text) {
  return `${index}\n${fmtTime(startSec)} --> ${fmtTime(endSec)}\n${text}\n\n`;
}

// ─── SRT 写文件 ───────────────────────────────────────────────────

function writeSRT(track, label) {
  let srt = '';
  let idx = 1;
  for (const item of track) {
    srt += fmtLine(idx++, item.startSec, item.endSec, item.text);
  }
  return srt;
}

function writeImgSRT(track) {
  let srt = '';
  let idx = 1;
  for (const item of track) {
    const line = `[IMG: ${item.description} | ${item.position} | ${item.animation}]`;
    srt += fmtLine(idx++, item.startSec, item.endSec, line);
  }
  return srt;
}

// ─── 施工说明书生成 ──────────────────────────────────────────────

function writeConstructionDoc(parsed, tracks) {
  const { meta, scenes } = parsed;
  let doc = `# 施工说明书 — ${meta.title || '未命名视频'}\n\n`;
  doc += `> 本文件由 \`--multitrack\` 模式自动生成\n`;
  doc += `> AI 当策划,人类掌握审美决策权。\n`;
  doc += `> 以下所有字体/颜色/动画建议均可由人类导演调整。\n\n`;

  doc += `---\n\n## 1. 基本信息\n\n`;
  doc += `- 总时长: ${scenes.reduce((s, sc) => s + sc.durationInFrames, 0) / meta.fps}s\n`;
  doc += `- 场景数: ${scenes.length}\n`;
  doc += `- 分辨率: ${meta.width}×${meta.height}\n`;
  doc += `- 帧率: ${meta.fps}fps\n\n`;

  doc += `## 2. 场景时间轴\n\n`;
  doc += `| # | 模板 | 时间段 | 内容摘要 |\n`;
  doc += `|---|---|---|---|\n`;

  let cumSec = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const durSec = sc.durationInFrames / meta.fps;
    const start = cumSec.toFixed(1);
    const end = (cumSec + durSec).toFixed(1);
    const summary = summarizeScene(sc);
    doc += `| ${i + 1} | ${sc.template} | ${start}s–${end}s | ${summary} |\n`;
    cumSec += durSec;
  }

  doc += `\n## 3. 字体与配色建议\n\n`;
  doc += `### 主配色方案 (当前 skill 默认)\n\n`;
  doc += `- 背景: #0a0a0f (深黑蓝)\n`;
  doc += `- 主题色: #6c5ce7 (紫罗兰)\n`;
  doc += `- 强调色: #00cec9 (青色)\n`;
  doc += `- 警示色: #fdcb6e (金黄) / #fd79a8 (粉红) / #e17055 (橙红)\n`;
  doc += `- 文字: #ffffff (纯白)\n\n`;
  doc += `### 特效字配色 (参考)\n\n`;
  doc += `- 核心概念 (红字): #ff4757 或 #ff6b81 — 吸引眼球\n`;
  doc += `- 公式/数字 (绿字): #2ed573 或 #7bed9f — 理性感\n`;
  doc += `- 转折词/连接语: #fdcb6e 或 #ffa502 — 提示节奏变化\n\n`;

  doc += `### 推荐字体\n\n`;
  doc += `- 中文标题: 思源黑体 Bold / 阿里巴巴普惠体 Bold (60–80px)\n`;
  doc += `- 中文正文: 思源黑体 Regular (28–40px)\n`;
  doc += `- 数字/公式: JetBrains Mono / Fira Code (等宽,科技感)\n`;
  doc += `- 英文: Inter / SF Pro Display\n\n`;

  doc += `## 4. 动画节奏建议\n\n`;
  doc += `- 标题页: 缓入 0.5s + 缓出 0.3s,全程 4s\n`;
  doc += `- 内容页: 条目依次进场(每 0.3s 一个),务必配入场动画\n`;
  doc += `- 对比页: 左侧先出 0.5s → 箭头动画 0.4s → 右侧出 0.5s\n`;
  doc += `- 公式/几何: 笔画绘制动画时长 = 总时长 × 0.4,留 60% 展示时间\n`;
  doc += `- 收尾: 大字 scale-in 0.6s + 光晕 0.8s\n\n`;

  doc += `## 5. 每个场景的配图要求\n\n`;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const durSec = sc.durationInFrames / meta.fps;
    const sceneImages = tracks.images.filter(img => img.sceneIndex === i);
    doc += `### 场景 ${i + 1}: ${sc.template} (${durSec.toFixed(1)}s)\n\n`;
    if (sceneImages.length > 0) {
      doc += `| 配图说明 | 位置 | 动画 |\n`;
      doc += `|---|---|---|\n`;
      for (const img of sceneImages) {
        doc += `| ${img.description} | ${img.position} | ${img.animation} |\n`;
      }
    } else {
      doc += `(无特定配图要求,保持当前模板默认布局即可)\n`;
    }
    doc += `\n`;
  }

  doc += `## 6. 特效字总表\n\n`;
  doc += `### 红字 (核心概念,不超过 8 个)\n\n`;
  if (tracks.red.length > 0) {
    for (const r of tracks.red) {
      doc += `- "${r.text}"  @ ${r.startSec}s–${r.endSec}s (场景 ${r.sceneIndex + 1}: ${r.template})\n`;
    }
  } else {
    doc += `(无)\n`;
  }

  doc += `\n### 绿字 (公式/数字/转折)\n\n`;
  if (tracks.green.length > 0) {
    for (const g of tracks.green) {
      doc += `- "${g.text}"  @ ${g.startSec}s–${g.endSec}s (场景 ${g.sceneIndex + 1}: ${g.template})\n`;
    }
  } else {
    doc += `(无)\n`;
  }

  doc += `\n## 7. 修改记录\n\n`;
  doc += `| 版本 | 日期 | 修改人 | 修改内容 |\n`;
  doc += `|---|---|---|---|\n`;
  doc += `| v1 | ${new Date().toISOString().split('T')[0]} | AI | 初始施工图 |\n`;

  return doc;
}

// ─── 场景摘要 ─────────────────────────────────────────────────────

function summarizeScene(scene) {
  const props = scene.props || {};
  if (props.title) return props.title;
  if (props.caption) return props.caption;
  if (props.fact) return props.fact;
  if (props.items && Array.isArray(props.items)) {
    return props.items[0] || '(列表)';
  }
  return `(${scene.template})`;
}

// ─── 对外暴露 ─────────────────────────────────────────────────────

function generateMultitrack(scriptPath) {
  const md = fs.readFileSync(scriptPath, 'utf8');
  const { parseScript } = require('./parser');
  const parsed = parseScript(md);

  const tracks = analyzeScript(parsed);

  const mdDir = path.dirname(scriptPath);
  const outDir = path.join(mdDir, 'srt_tracks');
  fs.mkdirSync(outDir, { recursive: true });

  // 写红字 SRT
  fs.writeFileSync(path.join(outDir, '特效字_红.srt'), writeSRT(tracks.red, '核心概念'));
  // 写绿字 SRT
  fs.writeFileSync(path.join(outDir, '特效字_绿.srt'), writeSRT(tracks.green, '公式/转折'));
  // 写配图 SRT
  fs.writeFileSync(path.join(outDir, '配图轨道.srt'), writeImgSRT(tracks.images));
  // 写施工说明书
  const constructionDoc = writeConstructionDoc(parsed, tracks);
  fs.writeFileSync(path.join(outDir, '施工说明书.md'), constructionDoc);

  return { outDir, tracks, meta: parsed.meta, scenes: parsed.scenes };
}

module.exports = { generateMultitrack };

// 命令行独立测试
if (require.main === module) {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error('用法: node multitrack.js <script.md>');
    process.exit(1);
  }
  const result = generateMultitrack(inputPath);
  console.log(`✅ 施工图已生成至: ${result.outDir}`);
  console.log(`   📊 ${result.scenes.length} 个场景`);
  console.log(`   🔴 ${result.tracks.red.length} 个核心概念(红字)`);
  console.log(`   🟢 ${result.tracks.green.length} 个公式/转折(绿字)`);
  console.log(`   🖼 ${result.tracks.images.length} 条配图建议`);
}
