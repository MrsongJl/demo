// ai.js — 五子棋 AI（基于评分的启发式算法）
import { BOARD_SIZE, EMPTY, BLACK, WHITE } from './game.js';

// 棋型评分表
const SCORES = {
  FIVE: 100000,       // 连五
  LIVE_FOUR: 10000,   // 活四
  RUSH_FOUR: 1000,    // 冲四
  LIVE_THREE: 1000,   // 活三
  SLEEP_THREE: 100,   // 眠三
  LIVE_TWO: 100,      // 活二
  SLEEP_TWO: 10,      // 眠二
  LIVE_ONE: 10,       // 活一
  SLEEP_ONE: 1,       // 眠一
};

export class GomokuAI {
  constructor(aiColor, humanColor, difficulty = 'medium') {
    this.aiColor = aiColor;   // AI 的棋子颜色
    this.humanColor = humanColor; // 人类的棋子颜色
    this.difficulty = difficulty;
    // 根据难度设置搜索深度和范围
    this.maxDepth = difficulty === 'easy' ? 2 : difficulty === 'hard' ? 4 : 3;
    this._range = difficulty === 'easy' ? 1 : difficulty === 'hard' ? 2 : 2;
    this._randomness = difficulty === 'easy' ? 0.3 : difficulty === 'hard' ? 0 : 0.1;
  }

  // 获取 AI 的最佳落子位置
  getBestMove(grid) {
    const candidates = this._getCandidates(grid);
    if (candidates.length === 0) {
      // 棋盘为空时，返回中心点
      return { x: Math.floor(BOARD_SIZE / 2), y: Math.floor(BOARD_SIZE / 2) };
    }

    // 评估所有候选位置
    const scored = candidates.map(({ x, y }) => ({
      x, y,
      score: this._evaluatePosition(grid, x, y)
    }));

    // 按分数排序
    scored.sort((a, b) => b.score - a.score);

    // 根据难度添加随机性：简单难度可能选择次优解
    if (this._randomness > 0 && scored.length > 1) {
      // 取前 N 个候选（N 根据候选数量动态调整）
      const topN = Math.min(Math.ceil(scored.length * this._randomness), Math.max(3, Math.floor(scored.length / 2)));
      const topCandidates = scored.slice(0, topN);
      
      // 从顶级候选中随机选择
      const randomIndex = Math.floor(Math.random() * topCandidates.length);
      return { x: topCandidates[randomIndex].x, y: topCandidates[randomIndex].y };
    }

    // 正常难度：直接选择最佳位置
    return { x: scored[0].x, y: scored[0].y };
  }

  // 获取候选位置（只考虑已有棋子周围的空位）
  _getCandidates(grid) {
    const candidates = [];
    const visited = new Set();
    const range = this._range; // 搜索范围：根据难度动态调整

    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        if (grid[y][x] !== EMPTY) {
          // 搜索周围空位
          for (let dy = -range; dy <= range; dy++) {
            for (let dx = -range; dx <= range; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && grid[ny][nx] === EMPTY) {
                const key = `${nx},${ny}`;
                if (!visited.has(key)) {
                  visited.add(key);
                  candidates.push({ x: nx, y: ny });
                }
              }
            }
          }
        }
      }
    }

    return candidates;
  }

  // 评估某个位置的分数（攻防结合）
  _evaluatePosition(grid, x, y) {
    // AI 在此落子的进攻分数
    const attackScore = this._evaluateForColor(grid, x, y, this.aiColor);
    // 人类在此落子的进攻分数（即 AI 需要防守的分数）
    const defenseScore = this._evaluateForColor(grid, x, y, this.humanColor);

    // 攻防结合，防守稍重要
    return attackScore + defenseScore * 0.9;
  }

  // 评估某颜色棋子在某位置的分数
  _evaluateForColor(grid, x, y, color) {
    let totalScore = 0;
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];

    for (const [dx, dy] of dirs) {
      const { count, openEnds } = this._analyzeLine(grid, x, y, dx, dy, color);
      totalScore += this._scorePattern(count, openEnds);
    }

    return totalScore;
  }

  // 分析某个方向的棋型
  _analyzeLine(grid, x, y, dx, dy, color) {
    let count = 1;
    let openEnds = 0;

    // 正方向
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && grid[ny][nx] === color) {
      count++;
      nx += dx;
      ny += dy;
    }
    // 检查正方向是否被封堵
    if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && grid[ny][nx] === EMPTY) {
      openEnds++;
    }

    // 反方向
    nx = x - dx;
    ny = y - dy;
    while (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && grid[ny][nx] === color) {
      count++;
      nx -= dx;
      ny -= dy;
    }
    // 检查反方向是否被封堵
    if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE && grid[ny][nx] === EMPTY) {
      openEnds++;
    }

    return { count, openEnds };
  }

  // 根据连子数和开放端数评分
  _scorePattern(count, openEnds) {
    if (count >= 5) return SCORES.FIVE;
    if (count === 4) {
      if (openEnds === 2) return SCORES.LIVE_FOUR;
      if (openEnds === 1) return SCORES.RUSH_FOUR;
    }
    if (count === 3) {
      if (openEnds === 2) return SCORES.LIVE_THREE;
      if (openEnds === 1) return SCORES.SLEEP_THREE;
    }
    if (count === 2) {
      if (openEnds === 2) return SCORES.LIVE_TWO;
      if (openEnds === 1) return SCORES.SLEEP_TWO;
    }
    if (count === 1) {
      if (openEnds === 2) return SCORES.LIVE_ONE;
      if (openEnds === 1) return SCORES.SLEEP_ONE;
    }
    return 0;
  }
}
