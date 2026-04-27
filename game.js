// Four in a Row — vanilla JS
// Board is [row][col], row 0 = bottom. Cells: 0 empty, 1 red, 2 yellow.

const ROWS = 6;
const COLS = 7;
const RED = 1;
const YELLOW = 2;

const state = {
  board: createBoard(),
  current: RED,
  mode: "ai", // "ai" | "2p"
  difficulty: "medium", // "easy" | "medium" | "hard"
  human: RED, // which colour the human plays in AI mode
  gameOver: false,
  winner: null, // null | RED | YELLOW | "draw"
  winCells: [],
  thinking: false,
  scores: { red: 0, yellow: 0, draws: 0 },
};

// ---------- Setup / DOM ----------

const boardEl = document.getElementById("board");
const hoverRowEl = document.getElementById("hoverRow");
const turnDot = document.getElementById("turnDot");
const turnText = document.getElementById("turnText");
const resetBtn = document.getElementById("reset");
const aiOptions = document.getElementById("aiOptions");

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function buildBoard() {
  boardEl.innerHTML = "";
  hoverRowEl.innerHTML = "";
  for (let c = 0; c < COLS; c++) {
    const ghost = document.createElement("div");
    ghost.className = "ghost";
    hoverRowEl.appendChild(ghost);
  }
  // Render rows top to bottom for natural DOM order; row index inverted.
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.row = r;
      cell.dataset.col = c;
      cell.setAttribute("role", "gridcell");
      cell.addEventListener("click", () => onColumnClick(c));
      cell.addEventListener("mouseenter", () => onColumnHover(c));
      cell.addEventListener("mouseleave", () => onColumnHover(-1));
      boardEl.appendChild(cell);
    }
  }
}

function getCellEl(r, c) {
  // DOM rows are top-down (row 5 first). Index = (ROWS-1-r)*COLS + c.
  return boardEl.children[(ROWS - 1 - r) * COLS + c];
}

function placeDisc(r, c, player, animate = true) {
  const cell = getCellEl(r, c);
  const disc = document.createElement("div");
  disc.className = "disc " + (player === RED ? "red" : "yellow");
  if (!animate) disc.style.animation = "none";
  cell.appendChild(disc);
}

// ---------- Game logic ----------

function lowestEmptyRow(board, c) {
  for (let r = 0; r < ROWS; r++) if (board[r][c] === 0) return r;
  return -1;
}

function validMoves(board) {
  const moves = [];
  for (let c = 0; c < COLS; c++) if (lowestEmptyRow(board, c) !== -1) moves.push(c);
  return moves;
}

function applyMove(board, c, player) {
  const r = lowestEmptyRow(board, c);
  if (r === -1) return null;
  board[r][c] = player;
  return r;
}

function undoMove(board, r, c) {
  board[r][c] = 0;
}

const DIRS = [
  [0, 1],   // horizontal
  [1, 0],   // vertical
  [1, 1],   // diag /
  [1, -1],  // diag \
];

function findWinCells(board, r, c) {
  const player = board[r][c];
  if (!player) return null;
  for (const [dr, dc] of DIRS) {
    const cells = [[r, c]];
    for (let k = 1; k < 4; k++) {
      const nr = r + dr * k, nc = c + dc * k;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
      if (board[nr][nc] !== player) break;
      cells.push([nr, nc]);
    }
    for (let k = 1; k < 4; k++) {
      const nr = r - dr * k, nc = c - dc * k;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
      if (board[nr][nc] !== player) break;
      cells.push([nr, nc]);
    }
    if (cells.length >= 4) {
      // Trim to a contiguous run of 4 around (r,c).
      cells.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
      // Build line points and find any 4 consecutive containing (r,c).
      return cells.slice(0, Math.min(cells.length, 7));
    }
  }
  return null;
}

function isBoardFull(board) {
  for (let c = 0; c < COLS; c++) if (board[ROWS - 1][c] === 0) return false;
  return true;
}

// ---------- AI ----------

const AI_DEPTH = { easy: 1, medium: 3, hard: 5 };
const CENTER = 3;

function opp(p) { return p === RED ? YELLOW : RED; }

function chooseAIMove() {
  const aiPlayer = opp(state.human);
  const moves = validMoves(state.board);
  if (state.difficulty === "easy") {
    // 70% random, 30% pick a winning move if available.
    const winningMove = findImmediate(state.board, aiPlayer);
    if (winningMove !== -1 && Math.random() < 0.6) return winningMove;
    return moves[Math.floor(Math.random() * moves.length)];
  }
  // Medium / hard: minimax with alpha-beta.
  const depth = AI_DEPTH[state.difficulty];
  const result = minimax(state.board, depth, -Infinity, Infinity, true, aiPlayer);
  return result.col != null ? result.col : moves[Math.floor(Math.random() * moves.length)];
}

function findImmediate(board, player) {
  for (const c of validMoves(board)) {
    const r = applyMove(board, c, player);
    const win = findWinCells(board, r, c);
    undoMove(board, r, c);
    if (win) return c;
  }
  return -1;
}

function minimax(board, depth, alpha, beta, maximizing, aiPlayer) {
  const moves = validMoves(board);
  // Terminal checks: any winning move pre-search?
  // We detect win by checking after each move below.
  if (depth === 0 || moves.length === 0) {
    return { score: evaluateBoard(board, aiPlayer), col: null };
  }
  // Order moves: center first, then outward.
  moves.sort((a, b) => Math.abs(a - CENTER) - Math.abs(b - CENTER));

  let bestCol = moves[0];
  if (maximizing) {
    let best = -Infinity;
    for (const c of moves) {
      const r = applyMove(board, c, aiPlayer);
      const winCells = findWinCells(board, r, c);
      let score;
      if (winCells) score = 1_000_000 + depth;
      else if (isBoardFull(board)) score = 0;
      else score = minimax(board, depth - 1, alpha, beta, false, aiPlayer).score;
      undoMove(board, r, c);
      if (score > best) { best = score; bestCol = c; }
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return { score: best, col: bestCol };
  } else {
    let best = Infinity;
    const human = opp(aiPlayer);
    for (const c of moves) {
      const r = applyMove(board, c, human);
      const winCells = findWinCells(board, r, c);
      let score;
      if (winCells) score = -1_000_000 - depth;
      else if (isBoardFull(board)) score = 0;
      else score = minimax(board, depth - 1, alpha, beta, true, aiPlayer).score;
      undoMove(board, r, c);
      if (score < best) { best = score; bestCol = c; }
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return { score: best, col: bestCol };
  }
}

function evaluateBoard(board, aiPlayer) {
  const human = opp(aiPlayer);
  let score = 0;
  // Center column preference.
  for (let r = 0; r < ROWS; r++) {
    if (board[r][CENTER] === aiPlayer) score += 3;
    else if (board[r][CENTER] === human) score -= 3;
  }
  // Score every length-4 window.
  const windows = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 3; c++) windows.push([[r,c],[r,c+1],[r,c+2],[r,c+3]]);
  for (let r = 0; r < ROWS - 3; r++) for (let c = 0; c < COLS; c++) windows.push([[r,c],[r+1,c],[r+2,c],[r+3,c]]);
  for (let r = 0; r < ROWS - 3; r++) for (let c = 0; c < COLS - 3; c++) windows.push([[r,c],[r+1,c+1],[r+2,c+2],[r+3,c+3]]);
  for (let r = 3; r < ROWS; r++) for (let c = 0; c < COLS - 3; c++) windows.push([[r,c],[r-1,c+1],[r-2,c+2],[r-3,c+3]]);

  for (const w of windows) {
    let ai = 0, hu = 0, empty = 0;
    for (const [r, c] of w) {
      const v = board[r][c];
      if (v === aiPlayer) ai++;
      else if (v === human) hu++;
      else empty++;
    }
    if (ai > 0 && hu > 0) continue; // mixed window has no value
    if (ai === 4) score += 100000;
    else if (ai === 3 && empty === 1) score += 50;
    else if (ai === 2 && empty === 2) score += 5;
    if (hu === 4) score -= 100000;
    else if (hu === 3 && empty === 1) score -= 80; // weight blocking higher
    else if (hu === 2 && empty === 2) score -= 5;
  }
  return score;
}

// ---------- Flow ----------

function isAITurn() {
  return !state.gameOver && state.mode === "ai" && state.current !== state.human;
}

function onColumnHover(c) {
  for (let i = 0; i < COLS; i++) {
    const g = hoverRowEl.children[i];
    g.classList.remove("show", "red", "yellow");
  }
  if (c < 0 || state.gameOver || state.thinking) return;
  if (state.mode === "ai" && state.current !== state.human) return;
  if (lowestEmptyRow(state.board, c) === -1) return;
  const g = hoverRowEl.children[c];
  g.classList.add("show");
  // Use a real disc-style background.
  g.classList.add(state.current === RED ? "red" : "yellow");
  g.style.background = state.current === RED
    ? "radial-gradient(circle at 30% 30%, #ff6b6b, #ef4444 55%, #b91c1c)"
    : "radial-gradient(circle at 30% 30%, #fde68a, #facc15 55%, #ca8a04)";
}

function onColumnClick(c) {
  if (state.gameOver || state.thinking) return;
  if (state.mode === "ai" && state.current !== state.human) return;
  doMove(c, state.current);
}

function doMove(c, player) {
  const r = lowestEmptyRow(state.board, c);
  if (r === -1) return false;
  state.board[r][c] = player;
  // Render only the new disc with animation.
  placeDisc(r, c, player, true);
  // Check win.
  const winCells = findWinCells(state.board, r, c);
  if (winCells) {
    state.gameOver = true;
    state.winner = player;
    state.winCells = winCells;
    if (player === RED) state.scores.red++; else state.scores.yellow++;
    setTimeout(() => {
      for (const [wr, wc] of winCells) {
        const cell = getCellEl(wr, wc);
        const disc = cell.querySelector(".disc");
        if (disc) disc.classList.add("win");
      }
    }, 380);
    afterMoveUI();
    return true;
  }
  if (isBoardFull(state.board)) {
    state.gameOver = true;
    state.winner = "draw";
    state.scores.draws++;
    afterMoveUI();
    return true;
  }
  state.current = opp(state.current);
  afterMoveUI();
  if (isAITurn()) scheduleAIMove();
  return true;
}

function afterMoveUI() {
  onColumnHover(-1);
  // Update text/turn dot without redrawing discs.
  if (state.gameOver) {
    if (state.winner === "draw") {
      turnText.textContent = "Draw";
      turnDot.className = "dot";
    } else {
      turnText.textContent = (state.winner === RED ? "Red" : "Yellow") + " wins";
      turnDot.className = "dot " + (state.winner === RED ? "red" : "yellow");
    }
    for (const cell of boardEl.children) cell.classList.add("disabled");
  } else {
    turnText.textContent = (state.current === RED ? "Red" : "Yellow") + " to move" + (isAITurn() ? " (AI thinking...)" : "");
    turnDot.className = "dot " + (state.current === RED ? "red" : "yellow");
  }
  document.getElementById("scoreRed").textContent = state.scores.red;
  document.getElementById("scoreYellow").textContent = state.scores.yellow;
  document.getElementById("scoreDraws").textContent = state.scores.draws;
}

function scheduleAIMove() {
  state.thinking = true;
  // Tiny delay so the human's disc renders first; allows minimax to run after.
  setTimeout(() => {
    const c = chooseAIMove();
    state.thinking = false;
    if (c == null || c < 0) return;
    doMove(c, opp(state.human));
  }, 320);
}

function newGame() {
  state.board = createBoard();
  state.current = RED;
  state.gameOver = false;
  state.winner = null;
  state.winCells = [];
  state.thinking = false;
  buildBoard();
  afterMoveUI();
  if (isAITurn()) scheduleAIMove();
}

// ---------- Setup UI ----------

function bindSetup() {
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-mode]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.mode = b.dataset.mode;
      aiOptions.style.display = state.mode === "ai" ? "" : "none";
      newGame();
    });
  });
  document.querySelectorAll("[data-diff]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-diff]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.difficulty = b.dataset.diff;
      newGame();
    });
  });
  document.querySelectorAll("[data-you]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-you]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.human = b.dataset.you === "red" ? RED : YELLOW;
      newGame();
    });
  });
  resetBtn.addEventListener("click", newGame);
}

bindSetup();
newGame();
