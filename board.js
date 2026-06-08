// board.js — 棋盘与棋子的 3D 渲染（构建几何体、坐标转换、棋子工厂）
import * as THREE from 'three';
import { BOARD_SIZE, BLACK, WHITE } from './game.js';

export const CELL = 1;                          // 格子间距
export const HALF = (BOARD_SIZE - 1) * CELL / 2; // 棋盘半宽，用于居中
const BOARD_MARGIN = 1.2;                       // 棋盘边缘留白
const BOARD_W = (BOARD_SIZE - 1) * CELL + BOARD_MARGIN * 2;

// 网格坐标 (gx, gy) -> 世界坐标 (x, z)，棋盘位于 XZ 平面，y 为高度
export function gridToWorld(gx, gy) {
  return {
    x: gx * CELL - HALF,
    z: gy * CELL - HALF,
  };
}

// 世界坐标 -> 最近的网格坐标
export function worldToGrid(x, z) {
  const gx = Math.round((x + HALF) / CELL);
  const gy = Math.round((z + HALF) / CELL);
  return { gx, gy };
}

// 程序生成木纹纹理（canvas），避免外部图片资源
function makeWoodTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  // 底色渐变
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#d8a866');
  grad.addColorStop(0.5, '#cb9850');
  grad.addColorStop(1, '#c08e46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 木纹条带
  ctx.strokeStyle = 'rgba(120, 78, 30, 0.18)';
  for (let i = 0; i < 40; i++) {
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    const y = Math.random() * size;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.3, y + (Math.random() - 0.5) * 40,
      size * 0.7, y + (Math.random() - 0.5) * 40,
      size, y + (Math.random() - 0.5) * 20
    );
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 构建棋盘（底板 + 网格线 + 星位），返回包含拾取平面的 group
export function createBoard() {
  const group = new THREE.Group();

  // 底板（带木纹）
  const boardGeo = new THREE.BoxGeometry(BOARD_W, 0.4, BOARD_W);
  const woodMat = new THREE.MeshStandardMaterial({
    map: makeWoodTexture(),
    roughness: 0.75,
    metalness: 0.05,
  });
  const board = new THREE.Mesh(boardGeo, woodMat);
  board.position.y = -0.2;
  board.receiveShadow = true;
  group.add(board);

  // 网格线
  const lineMat = new THREE.LineBasicMaterial({ color: 0x4a3318, transparent: true, opacity: 0.85 });
  const pts = [];
  for (let i = 0; i < BOARD_SIZE; i++) {
    const p = i * CELL - HALF;
    // 平行 X 的线
    pts.push(new THREE.Vector3(-HALF, 0.01, p), new THREE.Vector3(HALF, 0.01, p));
    // 平行 Z 的线
    pts.push(new THREE.Vector3(p, 0.01, -HALF), new THREE.Vector3(p, 0.01, HALF));
  }
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(lines);

  // 星位（天元 + 4 个角星）
  const starCoords = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];
  const starMat = new THREE.MeshStandardMaterial({ color: 0x2a1c0a });
  for (const [gx, gy] of starCoords) {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), starMat);
    dot.rotation.x = -Math.PI / 2;
    const { x, z } = gridToWorld(gx, gy);
    dot.position.set(x, 0.02, z);
    group.add(dot);
  }

  // 透明拾取平面（用于 raycaster）
  const pickGeo = new THREE.PlaneGeometry(BOARD_W, BOARD_W);
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  const pickPlane = new THREE.Mesh(pickGeo, pickMat);
  pickPlane.rotation.x = -Math.PI / 2;
  pickPlane.position.y = 0.02;
  pickPlane.name = 'pickPlane';
  group.add(pickPlane);

  group.userData.pickPlane = pickPlane;
  return group;
}

// 棋子材质缓存
const stoneMats = {
  [BLACK]: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.35, metalness: 0.1 }),
  [WHITE]: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3, metalness: 0.05 }),
};

// 扁球体几何（压扁的球）——共享几何
const stoneGeo = new THREE.SphereGeometry(0.42, 32, 24);

// 创建一枚棋子 mesh
export function createStone(color, gx, gy) {
  const mesh = new THREE.Mesh(stoneGeo, stoneMats[color]);
  mesh.scale.y = 0.5;             // 压扁成扁球
  const { x, z } = gridToWorld(gx, gy);
  mesh.position.set(x, 0.22, z);
  mesh.castShadow = true;
  mesh.userData.grid = { gx, gy };
  return mesh;
}

// 半透明预览棋子
export function createGhostStone() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x888888, transparent: true, opacity: 0.45, roughness: 0.4,
  });
  const mesh = new THREE.Mesh(stoneGeo, mat);
  mesh.scale.y = 0.5;
  mesh.visible = false;
  mesh.userData.mat = mat;
  return mesh;
}

export function setGhostColor(ghost, color) {
  ghost.userData.mat.color.setHex(color === BLACK ? 0x222222 : 0xeeeeee);
}

export function createPlacementImpact(color, gx, gy) {
  const mainColor = color === BLACK ? 0xf0b35b : 0xdce8ff;
  const glowColor = color === BLACK ? 0xffd38a : 0x9cc4ff;
  const { x, z } = gridToWorld(gx, gy);

  const group = new THREE.Group();
  group.position.set(x, 0.24, z);

  const ringMat = new THREE.MeshBasicMaterial({
    color: mainColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.22,
  });
  const pillarMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.2,
  });

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = -0.005;
  group.add(inner);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.9, 24, 1, true), pillarMat);
  pillar.position.y = 0.42;
  group.add(pillar);

  group.userData.effect = {
    age: 0,
    duration: 0.5,
    lift: 0.32,
    startScale: 0.45,
    endScale: 2.4,
    ringMat,
    innerMat,
    pillarMat,
    baseY: group.position.y,
  };
  group.userData.grid = { gx, gy };
  return group;
}

// 最新落子高亮环
export function createHighlightRing() {
  const geo = new THREE.RingGeometry(0.46, 0.58, 32);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf0b35b, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  return ring;
}

// 胜利连线高亮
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
