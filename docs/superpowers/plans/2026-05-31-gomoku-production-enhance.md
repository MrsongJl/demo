# 3D 五子棋生产级增强实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 将现有 3D 五子棋游戏优化为可发布到静态网站托管平台的生产级游戏，添加音效系统、UI/UX 视觉提升和发布准备。

**架构：** 在现有代码基础上渐进式增强，新增 audio.js 音效模块，增强 gomoku3d.html 的 UI 和 meta 标签，在 gomoku3d.js 中集成音效、计时器和胜利动画，添加 PWA 基础支持和错误处理。

**技术栈：** Three.js 0.160.0, Web Audio API, 原生 JavaScript ES Modules, CSS3 动画

---

## 文件结构

| 文件 | 职责 | 变更类型 |
|------|------|---------|
| `audio.js` | 音效引擎模块，使用 Web Audio API 合成音效 | 新增 |
| `gomoku3d.html` | 主入口，添加 meta 标签、音效控制 UI、启动画面 | 修改 |
| `gomoku3d.js` | 场景/交互主逻辑，集成音效、计时器、增强动画 | 修改 |
| `board.js` | 3D 渲染模块，添加胜利连线高亮函数 | 修改 |
| `ai.js` | AI 决策模块，添加难度级别参数 | 修改 |
| `manifest.json` | PWA 应用清单 | 新增 |
| `sw.js` | Service Worker 基础缓存 | 新增 |
| `404.html` | 404 错误页面 | 新增 |
| `favicon.svg` | SVG 格式图标 | 新增 |

---

### 任务 1：创建音效引擎模块 audio.js

**文件：**
- 创建：`audio.js`

- [ ] **步骤 1：编写 audio.js 音效引擎**

```javascript
// audio.js — 音效引擎：使用 Web Audio API 合成音效，无需外部音频文件

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.bgmEnabled = true;
    this.sfxVolume = 0.5;
    this.bgmVolume = 0.3;
    this.bgmOscillators = [];
    this.bgmInterval = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.initialized = true;
      if (this.bgmEnabled) this.playBGM();
    } catch (e) {
      console.warn('[Audio] Web Audio API 初始化失败:', e);
    }
  }

  _ensureContext() {
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx.state === 'running';
  }

  playStoneDrop() {
    if (!this.sfxEnabled || !this._ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);
    gain.gain.setValueAtTime(this.sfxVolume * 0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playVictory() {
    if (!this.sfxEnabled || !this._ensureContext()) return;
    const notes = [523.25, 659.25, 783.99];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startTime = now + i * 0.15;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(this.sfxVolume * 0.4, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.4);
    });
  }

  playBGM() {
    if (!this.bgmEnabled || !this._ensureContext()) return;
    this.stopBGM();
    const now = this.ctx.currentTime;
    const freqs = [220, 330];
    freqs.forEach(freq => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, now + 0.5);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      this.bgmOscillators.push({ osc, gain });
    });
    this.bgmInterval = setInterval(() => {
      if (!this.bgmEnabled || !this._ensureContext()) return;
      const t = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.05, t + 1.5);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, t + 3.5);
      });
    }, 4000);
  }

  stopBGM() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.5);
      });
      setTimeout(() => {
        this.bgmOscillators.forEach(({ osc }) => { try { osc.stop(); } catch (e) {} });
        this.bgmOscillators = [];
      }, 600);
    }
  }

  setSFXVolume(v) { this.sfxVolume = Math.max(0, Math.min(1, v)); }
  setBGMVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    if (this.bgmEnabled && this.bgmOscillators.length > 0 && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmOscillators.forEach(({ gain }) => {
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(this.bgmVolume * 0.15, now + 0.1);
      });
    }
  }
  toggleSFX(on) { this.sfxEnabled = on; }
  toggleBGM(on) { on ? this.playBGM() : this.stopBGM(); }
}
```

- [ ] **步骤 2：验证 audio.js 语法**

在浏览器控制台中运行 `import { AudioEngine } from './audio.js'` 确认无语法错误。

---

### 任务 2：增强 gomoku3d.html 添加 meta 标签、音效控制 UI 和启动画面

**文件：**
- 修改：`gomoku3d.html`

- [ ] **步骤 1：更新 <head> 部分**

在 `<title>` 之后添加以下 meta 标签：

```html
  <meta name="description" content="3D 五子棋 - 支持人机对战和人人对战的在线五子棋游戏">
  <meta name="keywords" content="五子棋, Gomoku, 3D游戏, 在线游戏, AI对战">
  <meta name="theme-color" content="#12141c">
  <meta property="og:title" content="3D 五子棋 · Gomoku 3D">
  <meta property="og:description" content="支持人机对战和人人对战的 3D 五子棋游戏">
  <meta property="og:type" content="website">
  <meta property="og:image" content="./og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="3D 五子棋 · Gomoku 3D">
  <meta name="twitter:description" content="支持人机对战和人人对战的 3D 五子棋游戏">
  <link rel="manifest" href="./manifest.json">
  <link rel="icon" type="image/svg+xml" href="./favicon.svg">
  <link rel="icon" type="image/png" sizes="16x16" href="./favicon-16x16.png">
  <link rel="icon" type="image/png" sizes="32x32" href="./favicon-32x32.png">
  <link rel="apple-touch-icon" href="./apple-touch-icon.png">
  <link rel="modulepreload" href="https://unpkg.com/three@0.160.0/build/three.module.js">
```

- [ ] **步骤 2：替换 loading 为启动画面**

将 `<div id="loading">正在加载 3D 资源…</div>` 替换为：

```html
  <div id="splash">
    <div id="splashContent">
      <div id="splashLogo">3D 五子棋</div>
      <div id="splashSub">Gomoku 3D</div>
      <div id="splashProgress"><div id="splashBar"></div></div>
      <div id="splashHint">点击任意处开始</div>
    </div>
  </div>
```

- [ ] **步骤 3：添加启动画面 CSS**

删除 `#loading` 相关 CSS，在 `<style>` 末尾添加：

```css
    #splash {
      position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
      background: radial-gradient(circle at 50% 30%, #2a3040 0%, #12141c 70%, #0a0b10 100%);
      z-index: 100; transition: opacity 0.6s ease, transform 0.6s ease;
    }
    #splash.hide { opacity: 0; transform: translateY(-40px); pointer-events: none; }
    #splashContent { text-align: center; animation: splashFadeIn 1s ease forwards; }
    @keyframes splashFadeIn { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); } }
    #splashLogo {
      font-size: 42px; font-weight: 800; letter-spacing: 6px; color: var(--accent);
      text-shadow: 0 0 30px rgba(240,179,91,0.4); animation: splashGlow 2s ease-in-out infinite alternate;
    }
    @keyframes splashGlow { from { text-shadow: 0 0 20px rgba(240,179,91,0.3); } to { text-shadow: 0 0 40px rgba(240,179,91,0.6); } }
    #splashSub { font-size: 16px; color: var(--muted); letter-spacing: 8px; margin-top: 8px; margin-bottom: 32px; }
    #splashProgress { width: 200px; height: 4px; background: rgba(255,255,255,0.1); border-radius: 2px; margin: 0 auto; overflow: hidden; }
    #splashBar { width: 0%; height: 100%; background: var(--accent); border-radius: 2px; transition: width 0.3s ease; }
    #splashHint { margin-top: 24px; font-size: 12px; color: var(--muted); opacity: 0; animation: splashHintShow 0.5s ease 1.5s forwards; }
    @keyframes splashHintShow { to { opacity: 1; } }
    button:hover { background: rgba(240,179,91,0.18); border-color: var(--accent); box-shadow: 0 0 12px rgba(240,179,91,0.25); }
    .thinking-indicator { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); animation: thinkingPulse 1.2s ease-in-out infinite; }
    @keyframes thinkingPulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }
    .confetti { position: absolute; width: 8px; height: 8px; opacity: 0; animation: confettiFall 2.5s ease-out forwards; }
    @keyframes confettiFall { 0% { transform: translateY(-20px) rotate(0deg); opacity: 1; } 100% { transform: translateY(100vh) rotate(720deg); opacity: 0; } }
```

- [ ] **步骤 4：添加音效控制 UI 到面板**

在 `<div id="hint">` 之前添加：

```html
    <div id="audioControls" style="margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--panel-border);">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <label style="font-size: 12px; color: var(--muted); cursor: pointer;">
          <input type="checkbox" id="sfxToggle" checked style="margin-right: 6px;"> 🔊 音效
        </label>
        <label style="font-size: 12px; color: var(--muted); cursor: pointer;">
          <input type="checkbox" id="bgmToggle" checked style="margin-right: 6px;"> 🎵 背景音乐
        </label>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 11px; color: var(--muted);">音量</span>
        <input type="range" id="volumeSlider" min="0" max="100" value="50" style="flex: 1; height: 4px; accent-color: var(--accent);">
        <span id="volumeValue" style="font-size: 11px; color: var(--muted); width: 30px;">50%</span>
      </div>
    </div>
```

---

### 任务 3：在 gomoku3d.js 中集成音效、计时器和增强动画

**文件：**
- 修改：`gomoku3d.js`

- [ ] **步骤 1：导入 audio.js**

在文件顶部 import 语句后添加：

```javascript
import { AudioEngine } from './audio.js';
```

- [ ] **步骤 2：初始化音效引擎**

在 `initAI()` 之前添加：

```javascript
const audio = new AudioEngine();
function initAudioOnInteraction() {
  audio.init();
  document.removeEventListener('click', initAudioOnInteraction);
  document.removeEventListener('touchstart', initAudioOnInteraction);
}
document.addEventListener('click', initAudioOnInteraction);
document.addEventListener('touchstart', initAudioOnInteraction);
```

- [ ] **步骤 3：添加对局计时器**

在 `const battleTextTimers = new Set();` 之后添加：

```javascript
let gameTimer = null;
let gameSeconds = 0;
const timerEl = document.createElement('div');
timerEl.id = 'gameTimer';
timerEl.style.cssText = 'font-size: 12px; color: var(--muted); margin-bottom: 10px; font-variant-numeric: tabular-nums;';
timerEl.textContent = '⏱ 对局: 00:00';
function startGameTimer() { stopGameTimer(); gameSeconds = 0; updateTimerDisplay(); gameTimer = setInterval(() => { gameSeconds++; updateTimerDisplay(); }, 1000); }
function stopGameTimer() { if (gameTimer) { clearInterval(gameTimer); gameTimer = null; } }
function updateTimerDisplay() { const m = String(Math.floor(gameSeconds / 60)).padStart(2, '0'); const s = String(gameSeconds % 60).padStart(2, '0'); timerEl.textContent = `⏱ 对局: ${m}:${s}`; }
```

- [ ] **步骤 4：将计时器添加到面板**

在 `const fxLayer = document.getElementById('fxLayer');` 之前添加：

```javascript
const panel = document.getElementById('panel');
panel.insertBefore(timerEl, panel.querySelector('.turn-row'));
```

- [ ] **步骤 5：集成音效到落子和胜利事件**

修改 `triggerMoveEffect` 函数，第一行添加：

```javascript
  audio.playStoneDrop();
```

修改 `showWin` 函数为：

```javascript
function showWin() {
  audio.playVictory();
  winnerText.textContent = game.winner === BLACK ? '黑棋' : '白棋';
  overlay.classList.add('show');
  stopGameTimer();
  spawnConfetti();
}
```

- [ ] **步骤 6：修改 restart 函数**

在 `updateUI();` 之后、`if (game.isAI` 之前添加：

```javascript
  startGameTimer();
  audio.stopBGM();
  clearConfetti();
  clearWinLine();
```

- [ ] **步骤 7：添加音效控制事件监听**

在 `playAgainBtn.addEventListener('click', restart);` 之后添加：

```javascript
const sfxToggle = document.getElementById('sfxToggle');
const bgmToggle = document.getElementById('bgmToggle');
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
sfxToggle?.addEventListener('change', (e) => audio.toggleSFX(e.target.checked));
bgmToggle?.addEventListener('change', (e) => audio.toggleBGM(e.target.checked));
volumeSlider?.addEventListener('input', (e) => {
  const v = e.target.value / 100;
  audio.setSFXVolume(v); audio.setBGMVolume(v);
  volumeValue.textContent = e.target.value + '%';
});
```

- [ ] **步骤 8：添加 AI 思考指示器**

在 `aiMakeMove` 函数中，`aiThinking = true;` 之后添加 `showThinkingIndicator();`
在 `aiThinking = false;` 之前添加 `hideThinkingIndicator();`

在文件末尾添加函数：

```javascript
function showThinkingIndicator() {
  const turnText = document.getElementById('turnText');
  if (turnText && !document.querySelector('.thinking-indicator')) {
    const span = document.createElement('span');
    span.className = 'thinking-indicator';
    span.textContent = '思考中';
    turnText.parentNode.insertBefore(span, turnText.nextSibling);
  }
}
function hideThinkingIndicator() {
  const indicator = document.querySelector('.thinking-indicator');
  if (indicator) indicator.remove();
}
```

- [ ] **步骤 9：添加 confetti 纸屑效果**

在文件末尾添加：

```javascript
let confettiElements = [];
function spawnConfetti() {
  clearConfetti();
  const colors = ['#f0b35b', '#dce8ff', '#ff6b6b', '#4ecdc4', '#a8e6cf', '#ffd93d'];
  for (let i = 0; i < 40; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = Math.random() * 100 + '%';
    el.style.top = '-10px';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.animationDelay = Math.random() * 0.8 + 's';
    el.style.animationDuration = (2 + Math.random() * 1.5) + 's';
    el.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    fxLayer.appendChild(el);
    confettiElements.push(el);
  }
}
function clearConfetti() {
  confettiElements.forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
  confettiElements = [];
}
```

- [ ] **步骤 10：添加启动画面控制逻辑**

修改文件末尾启动代码，替换为：

```javascript
initAI();
updateUI();
animate();

const splash = document.getElementById('splash');
const splashBar = document.getElementById('splashBar');
let loadProgress = 0;
const loadInterval = setInterval(() => {
  loadProgress += Math.random() * 15 + 5;
  if (loadProgress >= 100) {
    loadProgress = 100;
    clearInterval(loadInterval);
    splashBar.style.width = '100%';
    splash.addEventListener('click', () => {
      splash.classList.add('hide');
      setTimeout(() => { splash.style.display = 'none'; }, 600);
      if (game.isAI && game.aiColor === BLACK) aiMakeMove();
    }, { once: true });
  } else {
    splashBar.style.width = loadProgress + '%';
  }
}, 200);

const oldLoading = document.getElementById('loading');
if (oldLoading) oldLoading.style.display = 'none';
```

---

### 任务 4：增强 board.js 添加胜利连线高亮

**文件：**
- 修改：`board.js`

- [ ] **步骤 1：在 board.js 末尾添加胜利连线函数**

```javascript
let winLineGroup = null;

export function createWinLine(winLineCells) {
  clearWinLine();
  if (!winLineCells || winLineCells.length < 5) return;
  winLineGroup = new THREE.Group();
  const points = winLineCells.map(cell => {
    const { x, z } = gridToWorld(cell.x, cell.y);
    return new THREE.Vector3(x, 0.3, z);
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color: 0xf0b35b, linewidth: 3, transparent: true, opacity: 0 });
  const line = new THREE.Line(geometry, material);
  winLineGroup.add(line);
  const glowMaterial = new THREE.LineBasicMaterial({ color: 0xf0b35b, linewidth: 6, transparent: true, opacity: 0 });
  const glowLine = new THREE.Line(geometry.clone(), glowMaterial);
  glowLine.position.y = -0.01;
  winLineGroup.add(glowLine);
  let t = 0;
  const fadeIn = () => {
    t = Math.min(1, t + 0.05);
    material.opacity = t * 0.9;
    glowMaterial.opacity = t * 0.3;
    if (t < 1) requestAnimationFrame(fadeIn);
  };
  fadeIn();
  return winLineGroup;
}

export function clearWinLine() {
  if (winLineGroup && winLineGroup.parent) winLineGroup.parent.remove(winLineGroup);
  winLineGroup = null;
}
```

- [ ] **步骤 2：导出 clearWinLine**

确保 `clearWinLine` 在模块导出中。

---

### 任务 5：修改 ai.js 添加难度级别

**文件：**
- 修改：`ai.js`

- [ ] **步骤 1：读取 ai.js 当前内容**

使用 Read 工具读取 `ai.js`。

- [ ] **步骤 2：添加难度参数**

在 `GomokuAI` 构造函数中添加 `difficulty` 参数：

```javascript
constructor(aiColor, humanColor, difficulty = 'medium') {
  // 原有代码...
  this.difficulty = difficulty;
  this.maxDepth = difficulty === 'easy' ? 2 : difficulty === 'hard' ? 4 : 3;
}
```

修改搜索相关方法，将硬编码的深度替换为 `this.maxDepth`。

---

### 任务 6：创建 PWA 和发布文件

**文件：**
- 创建：`manifest.json`
- 创建：`sw.js`
- 创建：`404.html`
- 创建：`favicon.svg`

- [ ] **步骤 1：创建 manifest.json**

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

- [ ] **步骤 2：创建 sw.js**

```javascript
const CACHE_NAME = 'gomoku3d-v1';
const ASSETS = ['./', './gomoku3d.html', './gomoku3d.js', './game.js', './ai.js', './board.js', './audio.js', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((r) => r || fetch(e.request).catch(() => caches.match('./')))
  );
});
```

- [ ] **步骤 3：创建 404.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 - 页面未找到</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #12141c; color: #eef1f6; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
    h1 { font-size: 72px; color: #f0b35b; margin: 0; }
    p { color: #9aa3b2; margin: 16px 0; }
    a { color: #f0b35b; text-decoration: none; font-weight: 600; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div>
    <h1>404</h1>
    <p>页面未找到</p>
    <a href="/">返回游戏首页</a>
  </div>
</body>
</html>
```

- [ ] **步骤 4：创建 favicon.svg**

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="12" fill="#12141c"/>
  <circle cx="24" cy="32" r="10" fill="#333"/>
  <circle cx="24" cy="32" r="8" fill="url(#g1)"/>
  <circle cx="40" cy="32" r="10" fill="#eee"/>
  <circle cx="40" cy="32" r="8" fill="url(#g2)"/>
  <defs>
    <radialGradient id="g1" cx="35%" cy="30%"><stop offset="0%" stop-color="#555"/><stop offset="100%" stop-color="#000"/></radialGradient>
    <radialGradient id="g2" cx="35%" cy="30%"><stop offset="0%" stop-color="#fff"/><stop offset="100%" stop-color="#b8b8b8"/></radialGradient>
  </defs>
</svg>
```

---

### 任务 7：在 gomoku3d.js 中集成胜利连线和 Service Worker

**文件：**
- 修改：`gomoku3d.js`

- [ ] **步骤 1：导入胜利连线函数**

在 import 语句中添加：

```javascript
import { createWinLine, clearWinLine } from './board.js';
```

- [ ] **步骤 2：在 showWin 中绘制胜利连线**

修改 `showWin` 函数，在 `audio.playVictory();` 之后添加：

```javascript
  if (game.winLine) {
    const winLineObj = createWinLine(game.winLine);
    if (winLineObj) scene.add(winLineObj);
  }
```

- [ ] **步骤 3：注册 Service Worker**

在文件末尾添加：

```javascript
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
```

---

### 任务 8：最终验证和测试

- [ ] **步骤 1：在浏览器中完整测试**

打开 `gomoku3d.html`，验证：
- [ ] 启动画面正常显示，进度条动画，点击后进入游戏
- [ ] 落子时播放音效
- [ ] 胜利时播放音效 + 纸屑效果 + 胜利连线高亮
- [ ] 计时器从 00:00 开始计时
- [ ] AI 思考时显示"思考中"指示器
- [ ] 音效开关、背景音乐开关、音量滑块正常工作
- [ ] 重新开始后计时器重置、纸屑清除、连线清除
- [ ] 悔棋功能正常

- [ ] **步骤 2：检查控制台无报错**

打开浏览器 DevTools Console，确认无红色报错。

- [ ] **步骤 3：Commit 所有变更**

```bash
git add -A
git commit -m "feat: 生产级增强 - 音效系统、UI/UX 提升、PWA 支持、发布准备"
```

---

## 自检

**规格覆盖度检查：**
- [x] 音效系统 → 任务 1、3
- [x] UI/UX 视觉提升 → 任务 2、3、4
- [x] 启动画面 → 任务 2、3
- [x] 对局计时器 → 任务 3
- [x] 胜利动画升级 → 任务 3、4
- [x] AI 思考指示器 → 任务 3
- [x] Meta 标签 → 任务 2
- [x] PWA 基础 → 任务 6、7
- [x] 404 页面 → 任务 6
- [x] favicon → 任务 6
- [x] 难度选择 → 任务 5

**占位符扫描：** 无 "TODO"、"待定"、"后续实现" 等占位符。

**类型一致性：** 所有函数名、变量名在各任务中保持一致。