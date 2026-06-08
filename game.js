// game.js — 五子棋规则逻辑（与渲染无关的纯状态机）
// 使用 ES module 导出 GameState 类。

export const BOARD_SIZE = 15;      // 15x15
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export class GameState {
  constructor() {
    this.isAI = false;         // 是否开启 AI 模式
    this.aiColor = WHITE;      // AI 执棋颜色（默认白棋）
    this.reset();
  }

  reset() {
    // 二维棋盘，0 空 / 1 黑 / 2 白
    this.grid = Array.from({ length: BOARD_SIZE }, () =>
      new Array(BOARD_SIZE).fill(EMPTY)
    );
    this.current = BLACK;       // 当前回合，黑先
    this.moves = [];            // 落子历史 [{x, y, color}]
    this.lastMove = null;       // 显式维护的最新落子 {x, y, color}
    this.winner = null;         // null / BLACK / WHITE
    this.winLine = null;        // 胜利连珠的五个坐标 [{x,y}...]
    this.over = false;
    // 保留 isAI 和 aiColor 设置，不清零
  }

  // 设置 AI 模式
  setAIMode(enabled, aiColor = WHITE) {
    this.isAI = enabled;
    this.aiColor = aiColor;
  }

  // 判断当前是否轮到 AI 落子
  isAITurn() {
    return this.isAI && !this.over && this.current === this.aiColor;
  }

  // 获取人类玩家的颜色
  getHumanColor() {
    return this.aiColor === BLACK ? WHITE : BLACK;
  }

  inBounds(x, y) {
    return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
  }

  isEmpty(x, y) {
    return this.inBounds(x, y) && this.grid[y][x] === EMPTY;
  }

  // 尝试在 (x, y) 落子。成功返回 move 对象，失败返回 null。
  place(x, y) {
    if (this.over) return null;
    if (!this.isEmpty(x, y)) return null;

    const color = this.current;
    this.grid[y][x] = color;
    const move = { x, y, color };
    this.moves.push(move);
    this.lastMove = move;       // 显式更新最新落子

    const line = this._checkWin(x, y, color);
    if (line) {
      this.winner = color;
      this.winLine = line;
      this.over = true;
    } else if (this.moves.length === BOARD_SIZE * BOARD_SIZE) {
      // 平局（棋盘满）
      this.over = true;
    } else {
      this.current = color === BLACK ? WHITE : BLACK;
    }
    return move;
  }

  // 悔棋：撤销上一步，恢复 lastMove 与回合状态
  undo() {
    if (this.moves.length === 0) return null;
    const last = this.moves.pop();
    this.grid[last.y][last.x] = EMPTY;

    // 恢复状态
    this.over = false;
    this.winner = null;
    this.winLine = null;
    this.current = last.color;  // 轮到刚被撤销那方重新落子
    this.lastMove = this.moves.length > 0
      ? this.moves[this.moves.length - 1]
      : null;
    return last;
  }

  // 以 (x, y) 为中心，检测四个方向是否五连。返回连珠坐标数组或 null。
  _checkWin(x, y, color) {
    const dirs = [
      [1, 0],   // 横
      [0, 1],   // 竖
      [1, 1],   // 主对角线 ↘
      [1, -1],  // 副对角线 ↗
    ];
    for (const [dx, dy] of dirs) {
      const cells = [{ x, y }];
      // 正方向
      let nx = x + dx, ny = y + dy;
      while (this.inBounds(nx, ny) && this.grid[ny][nx] === color) {
        cells.push({ x: nx, y: ny });
        nx += dx; ny += dy;
      }
      // 反方向
      nx = x - dx; ny = y - dy;
      while (this.inBounds(nx, ny) && this.grid[ny][nx] === color) {
        cells.unshift({ x: nx, y: ny });
        nx -= dx; ny -= dy;
      }
      if (cells.length >= 5) {
        return cells.slice(0, 5);
      }
    }
    return null;
  }
}
