// gomoku3d.js — 游戏主入口：场景搭建、交互、UI 绑定
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GameState, BOARD_SIZE, BLACK, WHITE } from './game.js';
import { GomokuAI } from './ai.js';
import {
  createBoard, createStone, createGhostStone, setGhostColor,
  createHighlightRing, createPlacementImpact, gridToWorld, worldToGrid, HALF,
  createWinLine, clearWinLine,
} from './board.js';
import { AudioEngine } from './audio.js';

// ---------- 基础三件套 ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12141c);

const camera = new THREE.PerspectiveCamera(
  50, window.innerWidth / window.innerHeight, 0.1, 1000
);
camera.position.set(0, 16, 16);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 8;
controls.maxDistance = 40;
controls.maxPolarAngle = Math.PI / 2.05;   // 不允许看到棋盘下方
controls.target.set(0, 0, 0);

// ---------- 灯光 ----------
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
dirLight.position.set(10, 20, 8);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
const d = 14;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
scene.add(dirLight);
const fillLight = new THREE.DirectionalLight(0x88aaff, 0.3);
fillLight.position.set(-8, 10, -6);
scene.add(fillLight);

// ---------- 棋盘 ----------
const boardGroup = createBoard();
scene.add(boardGroup);
const pickPlane = boardGroup.userData.pickPlane;

// 预览棋子 & 高亮环
const ghost = createGhostStone();
scene.add(ghost);
const highlight = createHighlightRing();
scene.add(highlight);

// ---------- 游戏状态 ----------
const game = new GameState();
const stoneMeshes = [];   // 与 game.moves 一一对应的棋子 mesh 栈
const activePlacementEffects = [];
const moveEffectStack = [];
const battleTextTimers = new Set();
let gameTimer = null;
let gameSeconds = 0;
const timerEl = document.createElement('div');
timerEl.id = 'gameTimer';
timerEl.style.cssText = 'font-size: 12px; color: var(--muted); margin-bottom: 10px; font-variant-numeric: tabular-nums;';
timerEl.textContent = '⏱ 对局: 00:00';
function startGameTimer() { stopGameTimer(); gameSeconds = 0; updateTimerDisplay(); gameTimer = setInterval(() => { gameSeconds++; updateTimerDisplay(); }, 1000); }
function stopGameTimer() { if (gameTimer) { clearInterval(gameTimer); gameTimer = null; } }
function updateTimerDisplay() { const m = String(Math.floor(gameSeconds / 60)).padStart(2, '0'); const s = String(gameSeconds % 60).padStart(2, '0'); timerEl.textContent = `⏱ 对局: ${m}:${s}`; }
const battlePhrases = {
  [BLACK]: ['黑棋铁骑突击', '黑棋冲阵', '黑棋踏阵而来'],
  [WHITE]: ['白棋列阵迎锋', '白棋光盾展开', '白棋结界成形'],
};

// ---------- 音效引擎 ----------
const audio = new AudioEngine();
function initAudioOnInteraction() {
  audio.init();
  document.removeEventListener('click', initAudioOnInteraction);
  document.removeEventListener('touchstart', initAudioOnInteraction);
}
document.addEventListener('click', initAudioOnInteraction);
document.addEventListener('touchstart', initAudioOnInteraction);

// ---------- AI 实例 ----------
let ai = null;
let aiThinking = false;   // AI 是否正在思考（防止重复触发）

function initAI() {
  if (game.isAI) {
    ai = new GomokuAI(game.aiColor, game.getHumanColor());
  } else {
    ai = null;
  }
}

// AI 自动落子
function aiMakeMove() {
  console.log('[AI] aiMakeMove called, isAI:', game.isAI, 'over:', game.over, 'aiThinking:', aiThinking, 'isAITurn:', game.isAITurn());
  if (!game.isAI || game.over || aiThinking) return;
  if (!game.isAITurn()) return;

  aiThinking = true;
  showThinkingIndicator();
  ghost.visible = false;

  // 模拟思考延迟（增加真实感）
  const thinkTime = 400 + Math.random() * 400;
  console.log('[AI] AI thinking for', thinkTime, 'ms');
  setTimeout(() => {
    console.log('[AI] setTimeout callback, isAITurn:', game.isAITurn(), 'over:', game.over);
    if (!game.isAITurn() || game.over) {
      hideThinkingIndicator();
      aiThinking = false;
      console.log('[AI] Early return from setTimeout');
      return;
    }

    const move = ai.getBestMove(game.grid);
    console.log('[AI] AI chose move:', move);
    const result = game.place(move.x, move.y);
    if (!result) {
      hideThinkingIndicator();
      aiThinking = false;
      console.log('[AI] place returned null');
      return;
    }

    const stone = createStone(result.color, result.x, result.y);
    scene.add(stone);
    stoneMeshes.push(stone);
    dropAnim(stone);
    triggerMoveEffect(result);

    updateHighlight();
    updateUI();

    if (game.over && game.winner) {
      showWin();
    }

    hideThinkingIndicator();
    aiThinking = false;
    console.log('[AI] AI move complete, next turn:', game.current === BLACK ? 'BLACK (Human)' : 'WHITE (Human)');
  }, thinkTime);
}

// ---------- 射线拾取 ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoverGrid = null;     // 当前悬停的有效交叉点 {gx, gy}

function updatePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

// 计算指针对应的网格交叉点（若有效）
function pickGrid() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(pickPlane);
  if (hits.length === 0) return null;
  const p = hits[0].point;
  const { gx, gy } = worldToGrid(p.x, p.z);
  if (gx < 0 || gx >= BOARD_SIZE || gy < 0 || gy >= BOARD_SIZE) return null;
  return { gx, gy };
}

// ---------- 悬停预览 ----------
function onPointerMove(event) {
  updatePointer(event);
  if (game.over || aiThinking) { ghost.visible = false; return; }
  // AI回合禁用人类预览
  if (game.isAITurn()) { ghost.visible = false; return; }
  const g = pickGrid();
  if (g && game.isEmpty(g.gx, g.gy)) {
    hoverGrid = g;
    const { x, z } = gridToWorld(g.gx, g.gy);
    ghost.position.set(x, 0.22, z);
    setGhostColor(ghost, game.current);
    ghost.visible = true;
  } else {
    hoverGrid = null;
    ghost.visible = false;
  }
}

// ---------- 落子（区分点击与拖拽） ----------
let downPos = null;
function onPointerDown(event) {
  if (event.button !== 0) return;
  // AI回合禁用人类点击
  if (game.isAITurn() || aiThinking) return;
  downPos = { x: event.clientX, y: event.clientY };
}
function onPointerUp(event) {
  if (event.button !== 0 || !downPos) return;
  // AI回合禁用人类点击
  if (game.isAITurn() || aiThinking) return;
  const dx = event.clientX - downPos.x;
  const dy = event.clientY - downPos.y;
  downPos = null;
  if (Math.hypot(dx, dy) > 5) return;   // 拖拽视角，不落子
  if (game.over) return;

  updatePointer(event);
  const g = pickGrid();
  if (!g) return;
  const move = game.place(g.gx, g.gy);
  if (!move) return;

  const stone = createStone(move.color, move.x, move.y);
  scene.add(stone);
  stoneMeshes.push(stone);
  dropAnim(stone);
  triggerMoveEffect(move);

  ghost.visible = false;
  updateHighlight();
  updateUI();
  if (game.over && game.winner) showWin();

  // 人类落子后，检查是否轮到AI
  if (game.isAITurn()) {
    aiMakeMove();
  }
}

// 落子下落动画
function dropAnim(stone) {
  const targetY = stone.position.y;
  stone.position.y = targetY + 3;
  stone.userData.anim = { t: 0, from: targetY + 3, to: targetY };
}

// ---------- 最新落子高亮（基于 lastMove，不遍历棋盘） ----------
function updateHighlight() {
  if (game.lastMove) {
    const { x, z } = gridToWorld(game.lastMove.x, game.lastMove.y);
    highlight.position.set(x, 0.26, z);
    highlight.visible = true;
  } else {
    highlight.visible = false;
  }
}

// ---------- UI ----------
const panel = document.getElementById('panel');
panel.insertBefore(timerEl, panel.querySelector('.turn-row'));
const fxLayer = document.getElementById('fxLayer');
const turnDot = document.getElementById('turnDot');
const turnText = document.getElementById('turnText');
const modeBtn = document.getElementById('modeBtn');
const undoBtn = document.getElementById('undoBtn');
const restartBtn = document.getElementById('restartBtn');
const overlay = document.getElementById('overlay');
const winnerText = document.getElementById('winnerText');
const playAgainBtn = document.getElementById('playAgainBtn');

// 模式切换
function toggleMode() {
  const enableAI = !game.isAI;
  game.setAIMode(enableAI, WHITE);  // AI 默认执白
  modeBtn.textContent = enableAI ? '👥 切换为人人模式' : '🤖 切换为人机模式';
  restart();
}

modeBtn.addEventListener('click', toggleMode);

function pickBattlePhrase(color) {
  const phrases = battlePhrases[color] || ['落子'];
  return phrases[Math.floor(Math.random() * phrases.length)];
}

function clearBattleTextNode(node) {
  if (node && node.parentNode) node.parentNode.removeChild(node);
}

function showBattleText(color) {
  if (!fxLayer) return null;
  const node = document.createElement('div');
  node.className = 'battle-fx ' + (color === BLACK ? 'black' : 'white');
  node.innerHTML = `
    <div class="fx-flash"></div>
    <div class="fx-side">${color === BLACK ? 'BLACK' : 'WHITE'}</div>
    <div class="fx-text">${pickBattlePhrase(color)}</div>
    <div class="fx-line"></div>
  `;
  fxLayer.appendChild(node);

  const timer = window.setTimeout(() => {
    battleTextTimers.delete(timer);
    clearBattleTextNode(node);
  }, 950);
  battleTextTimers.add(timer);
  return { node, timer };
}

function removeBattleText(entry) {
  if (!entry) return;
  if (entry.timer != null) {
    window.clearTimeout(entry.timer);
    battleTextTimers.delete(entry.timer);
  }
  clearBattleTextNode(entry.node);
}

function removePlacementEffect(entry) {
  if (!entry) return;
  if (entry.mesh && entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
  removeBattleText(entry.dom);
}

function triggerMoveEffect(move) {
  audio.playStoneDrop();
  const mesh = createPlacementImpact(move.color, move.x, move.y);
  scene.add(mesh);
  activePlacementEffects.push(mesh);

  const record = {
    moveIndex: game.moves.length - 1,
    mesh,
    dom: showBattleText(move.color),
  };
  moveEffectStack.push(record);
}

function updatePlacementEffects(dt) {
  for (let i = activePlacementEffects.length - 1; i >= 0; i--) {
    const mesh = activePlacementEffects[i];
    const fx = mesh.userData.effect;
    if (!fx) {
      activePlacementEffects.splice(i, 1);
      continue;
    }

    fx.age += dt;
    const t = Math.min(1, fx.age / fx.duration);
    const easeOut = 1 - Math.pow(1 - t, 3);
    const fade = 1 - t;
    const scale = fx.startScale + (fx.endScale - fx.startScale) * easeOut;

    mesh.scale.set(scale, 1, scale);
    mesh.position.y = fx.baseY + fx.lift * easeOut;
    fx.ringMat.opacity = 0.9 * fade;
    fx.innerMat.opacity = 0.22 * Math.pow(fade, 1.2);
    fx.pillarMat.opacity = 0.2 * Math.pow(fade, 1.5);

    if (t >= 1) {
      if (mesh.parent) mesh.parent.remove(mesh);
      activePlacementEffects.splice(i, 1);
    }
  }
}

function clearAllMoveEffects() {
  for (const mesh of activePlacementEffects) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  activePlacementEffects.length = 0;

  for (const record of moveEffectStack) {
    removeBattleText(record.dom);
  }
  moveEffectStack.length = 0;

  for (const timer of battleTextTimers) window.clearTimeout(timer);
  battleTextTimers.clear();
  if (fxLayer) fxLayer.innerHTML = '';
}

function clearLastMoveEffect() {
  const record = moveEffectStack.pop();
  if (!record) return;

  const idx = activePlacementEffects.indexOf(record.mesh);
  if (idx >= 0) activePlacementEffects.splice(idx, 1);
  removePlacementEffect(record);
}

function updateUI() {
  const isBlack = game.current === BLACK;
  turnDot.className = 'turn-dot ' + (isBlack ? 'black' : 'white');
  // AI模式下显示对手信息
  if (game.isAI) {
    const isHumanTurn = game.current === game.getHumanColor();
    turnText.textContent = isHumanTurn ? (isBlack ? '黑棋 (你)' : '白棋 (你)') : (isBlack ? '黑棋 (AI)' : '白棋 (AI)');
  } else {
    turnText.textContent = isBlack ? '黑棋' : '白棋';
  }
  undoBtn.disabled = game.moves.length === 0 || (game.isAI && game.isAITurn());
}

function showWin() {
  audio.playVictory();
  if (game.winLine) {
    const winLineObj = createWinLine(game.winLine);
    if (winLineObj) scene.add(winLineObj);
  }
  winnerText.textContent = game.winner === BLACK ? '黑棋' : '白棋';
  overlay.classList.add('show');
  stopGameTimer();
  spawnConfetti();
}

function restart() {
  game.reset();
  for (const m of stoneMeshes) scene.remove(m);
  stoneMeshes.length = 0;
  clearAllMoveEffects();
  ghost.visible = false;
  highlight.visible = false;
  overlay.classList.remove('show');
  aiThinking = false;
  initAI();
  updateUI();
  startGameTimer();
  audio.stopBGM();
  clearConfetti();
  clearWinLine();

  // 如果AI执黑，AI先手
  if (game.isAI && game.aiColor === BLACK) {
    aiMakeMove();
  }
}

function undo() {
  if (game.over) overlay.classList.remove('show');
  // AI模式下，如果当前是AI回合，不能悔棋
  if (game.isAI && game.isAITurn()) return;
  
  // AI模式下，悔棋需要撤销两步（人类+AI）
  if (game.isAI && game.moves.length >= 2) {
    // 撤销AI的最后一步
    game.undo();
    const aiMesh = stoneMeshes.pop();
    if (aiMesh) scene.remove(aiMesh);
    clearLastMoveEffect();
    
    // 撤销人类的最后一步
    game.undo();
    const humanMesh = stoneMeshes.pop();
    if (humanMesh) scene.remove(humanMesh);
    clearLastMoveEffect();
  } else {
    // 非AI模式或只有一步棋
    const removed = game.undo();
    if (!removed) return;
    const mesh = stoneMeshes.pop();
    if (mesh) scene.remove(mesh);
    clearLastMoveEffect();
  }
  
  updateHighlight();
  updateUI();
}

undoBtn.addEventListener('click', undo);
restartBtn.addEventListener('click', restart);
playAgainBtn.addEventListener('click', restart);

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

renderer.domElement.addEventListener('pointermove', onPointerMove);
renderer.domElement.addEventListener('pointerdown', onPointerDown);
renderer.domElement.addEventListener('pointerup', onPointerUp);

// ---------- 窗口自适应 ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- AI 思考指示器 ----------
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

// ---------- Confetti 纸屑效果 ----------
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

// ---------- 渲染循环 ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  // 棋子下落动画
  for (const m of stoneMeshes) {
    const a = m.userData.anim;
    if (a) {
      a.t = Math.min(1, a.t + dt * 4);
      const ease = 1 - Math.pow(1 - a.t, 3);
      m.position.y = a.from + (a.to - a.from) * ease;
      if (a.t >= 1) delete m.userData.anim;
    }
  }

  updatePlacementEffects(dt);

  // 高亮环呼吸
  if (highlight.visible) {
    const s = 1 + Math.sin(clock.elapsedTime * 3) * 0.08;
    highlight.scale.set(s, s, s);
  }

  controls.update();
  renderer.render(scene, camera);
}

// 启动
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

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
