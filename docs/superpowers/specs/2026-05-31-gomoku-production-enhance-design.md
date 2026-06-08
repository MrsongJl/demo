# 3D 五子棋生产级增强设计文档

> **日期**: 2026-05-31  
> **项目**: Gomoku 3D  
> **目标**: 将现有游戏优化为可发布到静态网站托管平台的生产级游戏

---

## 1. 项目概述

### 当前状态
- 纯前端 Three.js 3D 五子棋游戏
- 文件结构：`gomoku3d.html`（主入口）、`gomoku3d.js`（场景/交互）、`game.js`（游戏逻辑）、`ai.js`（AI）、`board.js`（3D 渲染）
- 功能：人机/人人模式、悔棋、重新开始、基础胜利动画
- 部署：无，纯本地运行

### 目标
1. 添加音效系统（落子音效、胜利音效、背景音乐）
2. UI/UX 视觉提升（启动画面、交互反馈、胜利动画升级）
3. 静态网站托管发布准备（meta 标签、favicon、PWA 基础、错误处理）

---

## 2. 音效系统设计

### 2.1 架构

创建独立模块 `audio.js`，使用 **Web Audio API** 合成音效，避免外部音频文件依赖。

```
audio.js
├── AudioEngine 类
│   ├── init()           - 初始化 AudioContext（用户交互后激活）
│   ├── playStoneDrop()  - 落子音效
│   ├── playVictory()    - 胜利音效
│   ├── playBGM()        - 背景音乐循环
│   ├── stopBGM()        - 停止背景音乐
│   ├── setSFXVolume(v)  - 音效音量
│   ├── setBGMVolume(v)  - 背景音乐音量
│   ├── toggleSFX(on)    - 音效开关
│   └── toggleBGM(on)    - 背景音乐开关
```

### 2.2 音效合成方案

| 音效类型 | 合成方式 | 参数 |
|---------|---------|------|
| 落子音效 | 短促正弦波 + 快速衰减 | 800Hz → 200Hz, 0.08s, 指数衰减 |
| 胜利音效 | 三音和弦 progression | C-E-G, 0.15s 间隔, 0.6s 总时长 |
| 背景音乐 | 双振荡器柔和循环 | 220Hz + 330Hz, 正弦波, 低音量, 4s 循环 |

### 2.3 UI 控制

在左侧控制面板添加音效控制区域：
- 🔊 音效开关（checkbox）
- 🎵 背景音乐开关（checkbox）
- 音量滑块（0-100%，全局音量）

### 2.4 集成点

在 `gomoku3d.js` 中：
- `triggerMoveEffect()` 调用 `audioEngine.playStoneDrop()`
- `showWin()` 调用 `audioEngine.playVictory()`
- `restart()` 调用 `audioEngine.stopBGM()`

---

## 3. UI/UX 视觉提升设计

### 3.1 启动画面

- 替换现有简单 loading 为动画启动画面
- 内容：Logo（"3D 五子棋"）淡入 + 副标题动画 + 进度条
- 时长：2-3 秒，Three.js 资源加载完成后平滑过渡
- 过渡效果：启动画面向上滑出 + 淡出

### 3.2 控制面板增强

**现有布局保持不变，新增内容**：

```
┌─────────────────────┐
│ ⏱ 对局: 00:00       │  ← 新增计时器
├─────────────────────┤
│ 当前回合: [●] 黑棋  │
├─────────────────────┤
│ 🤖 切换为人人模式    │
│ ↩ 悔棋              │
│ ⟳ 重新开始          │
├─────────────────────┤
│ 🔊 音效   [✓]       │  ← 新增
│ 🎵 背景音乐 [✓]      │
│ 音量     [━━━━━━]   │
├─────────────────────┤
│ • 点击交叉点落子     │
│ • 拖拽旋转，滚轮缩放  │
│ • 黑先白后交替       │
└─────────────────────┘
```

**按钮交互增强**：
- 悬停：光晕效果（box-shadow 脉冲）
- 点击：缩放 + 颜色变化
- 禁用：透明度降低 + 禁用光标

### 3.3 胜利动画升级

**保留现有**：
- `battle-fx` 文字特效（CSS 动画）

**新增**：
1. **3D 胜利连线高亮**：沿 `game.winLine` 的 5 个坐标，在 Three.js 场景中绘制发光线条（使用 `LineBasicMaterial` + 透明度动画）
2. **粒子效果**：胜利时在棋盘上方生成彩色粒子（使用 Three.js `Points` + 自定义 shader），持续 2 秒
3. **CSS 纸屑效果**：在 `#fxLayer` 上添加 confetti 动画（彩色小方块从顶部飘落）

### 3.4 交互反馈增强

| 事件 | 效果 |
|------|------|
| 落子 | 冲击波特效（现有 `createPlacementImpact` 增强）+ 音效 |
| 悬停交叉点 | 脉冲高亮（现有 `highlight` 环增强） |
| AI 思考 | 在 turnText 旁显示 "🤔 思考中..." 动画指示器 |
| 胜利 | 胜利连线 + 粒子 + 纸屑 + 音效 |

### 3.5 对局计时器

- 位置：控制面板顶部
- 格式：`MM:SS`
- 逻辑：第一手棋开始计时，胜利/重新开始/悔棋时重置
- 显示：`⏱ 对局: 02:35`

---

## 4. 发布准备设计

### 4.1 Meta 标签增强

在 `<head>` 中添加：

```html
<!-- SEO -->
<meta name="description" content="3D 五子棋 - 支持人机对战和人人对战的在线五子棋游戏">
<meta name="keywords" content="五子棋, Gomoku, 3D游戏, 在线游戏, AI对战">

<!-- Open Graph -->
<meta property="og:title" content="3D 五子棋 · Gomoku 3D">
<meta property="og:description" content="支持人机对战和人人对战的 3D 五子棋游戏">
<meta property="og:type" content="website">
<meta property="og:image" content="./og-image.png">

<!-- Twitter Card -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="3D 五子棋 · Gomoku 3D">
<meta name="twitter:description" content="支持人机对战和人人对战的 3D 五子棋游戏">

<!-- Theme -->
<meta name="theme-color" content="#12141c">
```

### 4.2 图标与品牌

| 文件 | 尺寸 | 用途 |
|------|------|------|
| `favicon.ico` | 16x16, 32x32, 48x48 | 浏览器标签页图标 |
| `favicon-16x16.png` | 16x16 | 标准 favicon |
| `favicon-32x32.png` | 32x32 | 标准 favicon |
| `apple-touch-icon.png` | 180x180 | iOS 主屏幕图标 |
| `og-image.png` | 1200x630 | 社交分享预览图 |

**设计方案**：使用 SVG 生成简约棋子图标（黑白两色棋子 + 棋盘网格），通过工具转换为各尺寸 PNG。

### 4.3 PWA 基础支持

**`manifest.json`**：
```json
{
  "name": "3D 五子棋 · Gomoku 3D",
  "short_name": "五子棋",
  "description": "支持人机对战和人人对战的 3D 五子棋游戏",
  "start_url": "./",
  "display": "standalone",
  "background_color": "#12141c",
  "theme_color": "#12141c",
  "icons": [
    { "src": "./favicon-192x192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "./favicon-512x512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

**Service Worker**（基础缓存）：
- 缓存核心资源：HTML、CSS、JS、音频
- 离线时显示缓存页面
- 不缓存 Three.js CDN 资源（体积过大，按需加载）

### 4.4 性能优化

1. **Three.js CDN 加载优化**：
   - 添加 `<link rel="preload">` 预加载 three.module.js
   - loading 界面显示加载进度

2. **资源加载策略**：
   - 音频在用户首次交互后初始化（避免浏览器自动播放策略限制）
   - 音效按需合成，不预加载

3. **渲染优化**：
   - 保持现有 `devicePixelRatio` 限制（max 2）
   - 粒子效果在低端设备自动降级

### 4.5 错误处理

1. **404 页面**：创建 `404.html`，重定向到首页
2. **WebGL 不支持**：在 `<noscript>` 和 JS 检测中显示降级提示
3. **网络错误**：Three.js 加载失败时显示重试按钮
4. **音频初始化失败**：静默降级，不影响游戏核心功能

---

## 5. 文件变更清单

### 新增文件
| 文件 | 说明 |
|------|------|
| `audio.js` | 音效引擎模块 |
| `manifest.json` | PWA 清单 |
| `sw.js` | Service Worker |
| `404.html` | 404 错误页面 |
| `favicon.ico` | 浏览器图标 |
| `favicon-16x16.png` | 16px 图标 |
| `favicon-32x32.png` | 32px 图标 |
| `apple-touch-icon.png` | iOS 图标 |
| `og-image.png` | 社交分享图 |

### 修改文件
| 文件 | 变更内容 |
|------|---------|
| `gomoku3d.html` | 添加 meta 标签、manifest 链接、音效控制 UI、启动画面 |
| `gomoku3d.js` | 集成 audio.js、添加计时器、增强胜利动画、AI 思考指示器 |
| `game.js` | 无变更（纯逻辑模块，无需改动） |
| `board.js` | 添加胜利连线高亮函数、增强粒子效果 |
| `ai.js` | 添加难度级别参数（影响搜索深度） |

---

## 6. 数据流

```
用户交互 → gomoku3d.js → audio.js (音效)
                ↓
           game.js (游戏逻辑)
                ↓
           board.js (3D 渲染)
                ↓
        UI 更新 (面板/计时器/胜利)
```

---

## 7. 风险与缓解

| 风险 | 缓解措施 |
|------|---------|
| Web Audio API 浏览器兼容性 | 主流浏览器均支持，iOS Safari 需用户交互后激活 |
| 音效合成性能 | 使用简单振荡器，计算量极低 |
| PWA Service Worker 缓存冲突 | 使用缓存优先策略，版本号管理 |
| 动画过多导致卡顿 | 粒子效果设置上限，低端设备降级 |
| CDN 资源加载失败 | 添加重试机制和错误提示 |

---

## 8. 成功标准

- [ ] 游戏可在 GitHub Pages / Vercel / Netlify 正常访问
- [ ] 落子、胜利音效正常播放
- [ ] 背景音乐可开关
- [ ] 启动画面平滑过渡
- [ ] 胜利动画包含连线高亮 + 粒子效果
- [ ] 对局计时器正常工作
- [ ] 社交分享显示正确的 OG 信息
- [ ] 无 WebGL 的设备显示友好提示
