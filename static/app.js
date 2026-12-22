/*
 * Mini Sokoban Solver (Project P49) — Frontend Controller
 * Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
 * Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
 * Description: Connects the browser UI to the Flask/Python AI search backend
 *              (/api/levels, /api/solve, /api/compare), parses/validates XSB
 *              boards locally, powers step-by-step replay & algorithm comparison,
 *              and supports offline-ready Human vs. AI manual play with live
 *              static corner deadlock detection.
 */

(() => {
  "use strict";

  const SAMPLE_XSB = [
    "######",
    "#    #",
    "# $@.#",
    "#  $.#",
    "#    #",
    "######",
  ].join("\n");

  const ALGO_ORDER = ["bfs", "ids", "gbfs", "astar"];

  const ALGO_LABELS = {
    bfs: "BFS",
    ids: "IDS",
    gbfs: "GBFS",
    astar: "A*",
  };

  const ALGO_FULL_NAMES = {
    bfs: "BFS — Breadth-First Search",
    ids: "IDS — Iterative Deepening Search",
    gbfs: "GBFS — Greedy Best-First Search",
    astar: "A* — A-Star Search",
  };

  const DIRS = {
    u: { dr: -1, dc: 0, label: "Up" },
    d: { dr: 1, dc: 0, label: "Down" },
    l: { dr: 0, dc: -1, label: "Left" },
    r: { dr: 0, dc: 1, label: "Right" },
  };

  const ALLOWED_XSB_CHARS = new Set(["#", " ", ".", "@", "+", "$", "*"]);

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  const el = {
    serverStatus: $("server-status"),
    serverStatusText: $("server-status-text"),
    connectionBanner: $("connection-banner"),

    tabPreset: $("tab-preset"),
    tabCustom: $("tab-custom"),
    presetPanel: $("preset-panel"),
    customPanel: $("custom-panel"),
    levelSelect: $("level-select"),
    levelMeta: $("level-meta"),
    customXsb: $("custom-xsb"),
    btnLoadSample: $("btn-load-sample"),
    btnPreviewCustom: $("btn-preview-custom"),

    algorithmSelect: $("algorithm-select"),
    deadlockToggle: $("deadlock-toggle"),
    deadlockLabel: $("deadlock-label"),
    btnSolve: $("btn-solve"),
    btnCompare: $("btn-compare"),

    alertBox: $("alert-box"),

    boardLevelTitle: $("board-level-title"),
    boardCaption: $("board-caption"),
    statStep: $("stat-step"),
    statMoves: $("stat-moves"),
    statPushes: $("stat-pushes"),
    statStatus: $("stat-status"),

    btnModeSolver: $("btn-mode-solver"),
    btnModePlay: $("btn-mode-play"),
    boardEmpty: $("board-empty"),
    boardGrid: $("board-grid"),

    playPanel: $("play-panel"),
    btnPlayUndo: $("btn-play-undo"),
    btnPlayReset: $("btn-play-reset"),
    btnPlayCompare: $("btn-play-compare"),
    btnPlaySolveHere: $("btn-play-solve-here"),
    playFeedback: $("play-feedback"),
    playHumanScore: $("play-human-score"),
    playAiScore: $("play-ai-score"),
    playScoreVerdict: $("play-score-verdict"),
    playMoveCount: $("play-move-count"),
    playRibbon: $("play-ribbon"),

    replayPanel: $("replay-panel"),
    btnReset: $("btn-reset"),
    btnPrev: $("btn-prev"),
    btnPlay: $("btn-play"),
    playIcon: $("play-icon"),
    pauseIcon: $("pause-icon"),
    playText: $("play-text"),
    btnNext: $("btn-next"),
    btnEnd: $("btn-end"),
    speedSlider: $("speed-slider"),
    speedValue: $("speed-value"),
    replayScrubber: $("replay-scrubber"),
    actionLegendCount: $("action-legend-count"),
    actionRibbon: $("action-ribbon"),

    resultSummary: $("result-summary"),
    resAlgo: $("res-algo"),
    resStatus: $("res-status"),
    resPruning: $("res-pruning"),
    resMoves: $("res-moves"),
    resPushes: $("res-pushes"),
    resNodes: $("res-nodes"),
    resTime: $("res-time"),
    resOptimal: $("res-optimal"),

    comparisonNote: $("comparison-note"),
    comparisonTbody: $("comparison-tbody"),
  };

  // ---------------------------------------------------------------------------
  // Application State
  // ---------------------------------------------------------------------------
  const state = {
    backendOnline: false,
    isBusy: false,
    levels: [],
    inputTab: "preset", // "preset" | "custom"
    boardMode: "solver", // "solver" | "play"

    baseBoard: null,
    baseXsb: "",
    levelInfo: null, // { id, name, sourceType, description }
    deadlockCells: new Set(),

    // Replay state (Solver + Replay mode)
    replayFrames: [],
    replayActions: "",
    replayIndex: 0,
    replayTimer: null,
    activeReplayResult: null,
    replayBaseIsSubState: false,

    // Comparison table state
    comparisonResults: [],

    // Manual Play state (Human vs. AI mode)
    playBoard: null,
    playHistory: [],
    playActions: [],
    playLastDir: "d",
    playPushedPos: null,
    playMoves: 0,
    playPushes: 0,
    aiBaseline: null,
  };

  // ---------------------------------------------------------------------------
  // Utility Helpers
  // ---------------------------------------------------------------------------
  function posKey(r, c) {
    return `${r},${c}`;
  }

  function showAlert(message, type = "info") {
    if (!message) {
      el.alertBox.hidden = true;
      el.alertBox.textContent = "";
      el.alertBox.className = "alert-box";
      return;
    }
    el.alertBox.textContent = message;
    el.alertBox.className = `alert-box ${type}`;
    el.alertBox.hidden = false;
  }

  function clearAlert() {
    showAlert("");
  }

  function setBackendStatus(online, text) {
    state.backendOnline = online;
    el.serverStatus.classList.remove("status-checking", "status-online", "status-offline");
    el.serverStatus.classList.add(online ? "status-online" : "status-offline");
    el.serverStatusText.textContent = text;
    el.connectionBanner.hidden = online;
  }

  function setBusy(busy, label = "") {
    state.isBusy = busy;
    el.btnSolve.disabled = busy;
    el.btnCompare.disabled = busy;
    el.btnPlayCompare.disabled = busy;
    el.btnPlaySolveHere.disabled = busy;
    el.levelSelect.disabled = busy;
    el.algorithmSelect.disabled = busy;
    el.deadlockToggle.disabled = busy;
    el.btnPreviewCustom.disabled = busy;
    if (busy && label) {
      showAlert(label, "info");
    }
  }

  function formatNumber(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return "—";
    }
    return Number(value).toLocaleString();
  }

  function formatMs(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return "—";
    }
    const num = Number(value);
    if (num >= 100) return num.toFixed(1);
    if (num >= 1) return num.toFixed(2);
    return num.toFixed(3);
  }

  function countPushes(actions) {
    let total = 0;
    for (const ch of actions) {
      if (ch === "U" || ch === "D" || ch === "L" || ch === "R") total += 1;
    }
    return total;
  }

  function filterActions(raw) {
    if (typeof raw !== "string") return "";
    return raw.replace(/[^udlrUDLR]/g, "");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function fetchJson(url, options = {}, timeoutMs = 60000) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
        },
      });

      let data = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = text ? { message: text } : null;
      }

      if (!response.ok) {
        const detail = (data && (data.error || data.message)) || `HTTP ${response.status}`;
        const err = new Error(detail);
        err.status = response.status;
        err.data = data;
        throw err;
      }
      return data;
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("Request timed out while waiting for the Python backend.");
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  // ---------------------------------------------------------------------------
  // XSB Parsing, Serialization & Deadlock Analysis
  // ---------------------------------------------------------------------------
  function normalizeXsb(raw) {
    if (typeof raw !== "string") return "";
    const lines = raw.replace(/\r\n?/g, "\n").split("\n");
    while (lines.length && lines[0].trim() === "") lines.shift();
    while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    return lines.join("\n");
  }

  function parseXsb(rawText) {
    const normalized = normalizeXsb(rawText);
    if (!normalized) {
      throw new Error("XSB grid is empty. Enter a Sokoban map using #, space, @, +, $, ., and *.");
    }

    const lines = normalized.split("\n");
    const rows = lines.length;
    const cols = lines.reduce((max, line) => Math.max(max, line.length), 0);

    if (cols === 0) {
      throw new Error("XSB grid has no columns.");
    }

    const walls = Array.from({ length: rows }, () => Array(cols).fill(false));
    const goals = new Set();
    const boxes = new Set();
    let player = null;

    for (let r = 0; r < rows; r += 1) {
      const line = lines[r];
      for (let c = 0; c < cols; c += 1) {
        const ch = c < line.length ? line[c] : " ";
        if (!ALLOWED_XSB_CHARS.has(ch)) {
          throw new Error(
            `Invalid symbol "${ch}" at row ${r + 1}, col ${c + 1}. Allowed: # space @ + $ . *`
          );
        }
        const key = posKey(r, c);
        if (ch === "#") {
          walls[r][c] = true;
        } else if (ch === ".") {
          goals.add(key);
        } else if (ch === "$") {
          boxes.add(key);
        } else if (ch === "*") {
          goals.add(key);
          boxes.add(key);
        } else if (ch === "@") {
          if (player) {
            throw new Error("Invalid XSB: found more than one player (@ or +).");
          }
          player = { r, c };
        } else if (ch === "+") {
          if (player) {
            throw new Error("Invalid XSB: found more than one player (@ or +).");
          }
          goals.add(key);
          player = { r, c };
        }
      }
    }

    if (!player) {
      throw new Error("Invalid XSB: missing player symbol (@ or +).");
    }
    if (boxes.size === 0) {
      throw new Error("Invalid XSB: puzzle must contain at least one box ($ or *).");
    }
    if (goals.size !== boxes.size) {
      throw new Error(
        `Invalid XSB: box count (${boxes.size}) does not match goal count (${goals.size}).`
      );
    }

    const voids = computeVoidCells(rows, cols, walls, player, boxes, goals);
    return { rows, cols, walls, voids, goals, boxes, player };
  }

  function computeVoidCells(rows, cols, walls, player, boxes, goals) {
    const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
    const queue = [];
    let touchedEntity = false;

    const pushIfOpen = (r, c) => {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      if (walls[r][c] || visited[r][c]) return;
      visited[r][c] = true;
      queue.push([r, c]);
    };

    for (let c = 0; c < cols; c += 1) {
      pushIfOpen(0, c);
      pushIfOpen(rows - 1, c);
    }
    for (let r = 1; r < rows - 1; r += 1) {
      pushIfOpen(r, 0);
      pushIfOpen(r, cols - 1);
    }

    let head = 0;
    while (head < queue.length) {
      const [r, c] = queue[head++];
      const key = posKey(r, c);
      if ((player.r === r && player.c === c) || boxes.has(key) || goals.has(key)) {
        touchedEntity = true;
      }
      pushIfOpen(r - 1, c);
      pushIfOpen(r + 1, c);
      pushIfOpen(r, c - 1);
      pushIfOpen(r, c + 1);
    }

    // If border flood-fill reaches playable content, the map isn't enclosed; keep all non-walls as floor.
    if (touchedEntity) {
      return Array.from({ length: rows }, () => Array(cols).fill(false));
    }
    return visited;
  }

  function cloneBoard(board) {
    return {
      rows: board.rows,
      cols: board.cols,
      walls: board.walls,
      voids: board.voids,
      goals: board.goals,
      boxes: new Set(board.boxes),
      player: { r: board.player.r, c: board.player.c },
    };
  }

  function serializeBoard(board) {
    const lines = [];
    for (let r = 0; r < board.rows; r += 1) {
      let rowStr = "";
      for (let c = 0; c < board.cols; c += 1) {
        if (board.walls[r][c]) {
          rowStr += "#";
          continue;
        }
        const key = posKey(r, c);
        const hasPlayer = board.player.r === r && board.player.c === c;
        const hasBox = board.boxes.has(key);
        const hasGoal = board.goals.has(key);

        if (hasPlayer && hasGoal) rowStr += "+";
        else if (hasPlayer) rowStr += "@";
        else if (hasBox && hasGoal) rowStr += "*";
        else if (hasBox) rowStr += "$";
        else if (hasGoal) rowStr += ".";
        else rowStr += " ";
      }
      lines.push(rowStr.replace(/\s+$/, ""));
    }
    return lines.join("\n");
  }

  function isWallAt(board, r, c) {
    if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) return true;
    return board.walls[r][c];
  }

  function computeStaticCornerDeadlocks(board) {
    const deadlocks = new Set();
    for (let r = 0; r < board.rows; r += 1) {
      for (let c = 0; c < board.cols; c += 1) {
        if (board.walls[r][c] || board.voids[r][c]) continue;
        const key = posKey(r, c);
        if (board.goals.has(key)) continue;

        const upWall = isWallAt(board, r - 1, c);
        const downWall = isWallAt(board, r + 1, c);
        const leftWall = isWallAt(board, r, c - 1);
        const rightWall = isWallAt(board, r, c + 1);

        if ((upWall && leftWall) || (upWall && rightWall) || (downWall && leftWall) || (downWall && rightWall)) {
          deadlocks.add(key);
        }
      }
    }
    return deadlocks;
  }

  function isBoardSolved(board) {
    for (const key of board.boxes) {
      if (!board.goals.has(key)) return false;
    }
    return true;
  }

  function getDeadlockedBoxes(board) {
    const stuck = [];
    for (const key of board.boxes) {
      if (!board.goals.has(key) && state.deadlockCells.has(key)) {
        stuck.push(key);
      }
    }
    return stuck;
  }

  function applyMove(board, rawDir) {
    const dirKey = rawDir.toLowerCase();
    const delta = DIRS[dirKey];
    if (!delta) return { ok: false, reason: "Invalid direction." };

    const nr = board.player.r + delta.dr;
    const nc = board.player.c + delta.dc;
    if (isWallAt(board, nr, nc)) {
      return { ok: false, reason: "Blocked by a wall." };
    }

    const nextKey = posKey(nr, nc);
    if (board.boxes.has(nextKey)) {
      const br = nr + delta.dr;
      const bc = nc + delta.dc;
      const behindKey = posKey(br, bc);
      if (isWallAt(board, br, bc)) {
        return { ok: false, reason: "Cannot push box into a wall." };
      }
      if (board.boxes.has(behindKey)) {
        return { ok: false, reason: "Cannot push two boxes at once." };
      }
      const nextBoard = cloneBoard(board);
      nextBoard.boxes.delete(nextKey);
      nextBoard.boxes.add(behindKey);
      nextBoard.player = { r: nr, c: nc };
      return {
        ok: true,
        pushed: true,
        dir: dirKey,
        action: dirKey.toUpperCase(),
        pushedPos: behindKey,
        board: nextBoard,
      };
    }

    const nextBoard = cloneBoard(board);
    nextBoard.player = { r: nr, c: nc };
    return {
      ok: true,
      pushed: false,
      dir: dirKey,
      action: dirKey,
      pushedPos: null,
      board: nextBoard,
    };
  }

  function buildReplayFrames(startBoard, actionsStr) {
    const frames = [
      {
        board: cloneBoard(startBoard),
        lastDir: "d",
        pushedPos: null,
        action: null,
        moves: 0,
        pushes: 0,
        isSolved: isBoardSolved(startBoard),
      },
    ];

    let current = cloneBoard(startBoard);
    let moves = 0;
    let pushes = 0;
    let mismatch = false;

    for (let i = 0; i < actionsStr.length; i += 1) {
      const ch = actionsStr[i];
      const step = applyMove(current, ch);
      if (!step.ok) {
        mismatch = true;
        break;
      }
      current = step.board;
      moves += 1;
      if (step.pushed) pushes += 1;
      frames.push({
        board: current,
        lastDir: step.dir,
        pushedPos: step.pushedPos,
        action: step.action,
        moves,
        pushes,
        isSolved: isBoardSolved(current),
      });
    }

    return { frames, mismatch };
  }

  // ---------------------------------------------------------------------------
  // Board Rendering
  // ---------------------------------------------------------------------------
  function computeCellSize(board) {
    const maxDim = Math.max(board.rows, board.cols);
    if (maxDim <= 6) return 54;
    if (maxDim <= 8) return 48;
    if (maxDim <= 10) return 42;
    if (maxDim <= 13) return 36;
    return 30;
  }

  function renderBoard(board, lastDir = "d", pushedPos = null) {
    if (!board) {
      el.boardGrid.hidden = true;
      el.boardEmpty.hidden = false;
      el.boardGrid.innerHTML = "";
      return;
    }

    el.boardEmpty.hidden = true;
    el.boardGrid.hidden = false;

    const cellSize = computeCellSize(board);
    el.boardGrid.style.setProperty("--cell-size", `${cellSize}px`);
    el.boardGrid.style.gridTemplateColumns = `repeat(${board.cols}, var(--cell-size))`;

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < board.rows; r += 1) {
      for (let c = 0; c < board.cols; c += 1) {
        const key = posKey(r, c);
        const tile = document.createElement("div");
        tile.className = "tile";
        tile.setAttribute("role", "gridcell");

        const isWall = board.walls[r][c];
        const isVoid = board.voids[r][c];
        const isGoal = board.goals.has(key);
        const hasBox = board.boxes.has(key);
        const hasPlayer = board.player.r === r && board.player.c === c;

        if (isWall) {
          tile.classList.add("wall");
          tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} wall`);
        } else if (isVoid) {
          tile.classList.add("void");
          tile.setAttribute("aria-label", "empty");
        } else if (isGoal) {
          tile.classList.add("goal");
          tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} goal`);
        } else {
          tile.classList.add("floor");
          tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} floor`);
        }

        if (hasBox) {
          const box = document.createElement("div");
          box.className = "box-sprite";
          if (isGoal) {
            box.classList.add("on-goal");
            tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} box on goal`);
          } else if (state.deadlockCells.has(key)) {
            box.classList.add("deadlocked");
            box.title = "Corner deadlock: box cannot leave this non-goal corner.";
            tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} deadlocked box`);
          } else {
            tile.setAttribute("aria-label", `Row ${r + 1} Col ${c + 1} box`);
          }
          if (pushedPos && pushedPos === key) {
            box.classList.add("just-pushed");
          }
          tile.appendChild(box);
        }

        if (hasPlayer) {
          const playerEl = document.createElement("div");
          playerEl.className = "player-sprite";
          playerEl.dataset.dir = lastDir || "d";
          tile.setAttribute(
            "aria-label",
            `Row ${r + 1} Col ${c + 1} player${isGoal ? " on goal" : ""}`
          );
          tile.appendChild(playerEl);
        }

        fragment.appendChild(tile);
      }
    }

    el.boardGrid.innerHTML = "";
    el.boardGrid.appendChild(fragment);
  }

  function updateStats({ stepText, moves, pushes, status }) {
    el.statStep.textContent = stepText;
    el.statMoves.textContent = String(moves);
    el.statPushes.textContent = String(pushes);
    el.statStatus.textContent = status;
  }

  // ---------------------------------------------------------------------------
  // Loading Levels & Resetting Modes
  // ---------------------------------------------------------------------------
  function loadBaseBoard(rawXsb, info) {
    stopReplayTimer();
    const parsed = parseXsb(rawXsb);
    const normalized = normalizeXsb(rawXsb);

    state.baseBoard = parsed;
    state.baseXsb = normalized;
    state.levelInfo = info;
    state.deadlockCells = computeStaticCornerDeadlocks(parsed);

    // Reset replay
    state.replayFrames = [
      {
        board: cloneBoard(parsed),
        lastDir: "d",
        pushedPos: null,
        action: null,
        moves: 0,
        pushes: 0,
        isSolved: isBoardSolved(parsed),
      },
    ];
    state.replayActions = "";
    state.replayIndex = 0;
    state.activeReplayResult = null;
    state.replayBaseIsSubState = false;
    el.resultSummary.hidden = true;

    // Reset comparison when switching to a brand new level
    state.comparisonResults = [];
    renderComparisonTable([]);
    el.comparisonNote.innerHTML =
      "Click <strong>Run All 4 &amp; Compare</strong> to benchmark every solver on the current board.";

    // Reset manual play
    resetManualPlay(false);
    state.aiBaseline = null;
    updatePlayScoreboard();

    el.boardLevelTitle.textContent = info.name || "Custom Level";
    refreshActiveView();
  }

  function refreshActiveView() {
    if (!state.baseBoard) {
      el.boardCaption.textContent = "Interactive solution replay board";
      renderBoard(null);
      updateStats({ stepText: "0 / 0", moves: 0, pushes: 0, status: "Ready" });
      updateReplayControls();
      return;
    }

    if (state.boardMode === "play") {
      el.boardCaption.textContent = "Manual play mode — push every box onto a goal (.)";
      renderBoard(state.playBoard, state.playLastDir, state.playPushedPos);
      const solved = isBoardSolved(state.playBoard);
      const stuck = getDeadlockedBoxes(state.playBoard).length > 0;
      const status = solved ? "Solved!" : stuck ? "Deadlock" : state.playMoves > 0 ? "Playing" : "Ready";
      updateStats({
        stepText: `${state.playMoves} mov`,
        moves: state.playMoves,
        pushes: state.playPushes,
        status,
      });
      renderPlayRibbon();
      updatePlayButtons();
      updatePlayScoreboard();
    } else {
      const frame = state.replayFrames[state.replayIndex] || state.replayFrames[0];
      const total = Math.max(0, state.replayFrames.length - 1);
      el.boardCaption.textContent = state.activeReplayResult
        ? `Replaying ${ALGO_LABELS[state.activeReplayResult.algorithm] || state.activeReplayResult.algorithm}${state.replayBaseIsSubState ? " (from manual position)" : ""}`
        : "Interactive solution replay board";

      renderBoard(frame.board, frame.lastDir, frame.pushedPos);
      const status = frame.isSolved
        ? "Solved!"
        : state.activeReplayResult && !state.activeReplayResult.solved
          ? formatStatusLabel(state.activeReplayResult.status)
          : total > 0
            ? "Replaying"
            : "Ready";

      updateStats({
        stepText: `${state.replayIndex} / ${total}`,
        moves: frame.moves,
        pushes: frame.pushes,
        status,
      });
      renderActionRibbon();
      updateReplayControls();
    }
  }

  // ---------------------------------------------------------------------------
  // Tabs & Mode Switching
  // ---------------------------------------------------------------------------
  function switchInputTab(tab) {
    state.inputTab = tab;
    const isPreset = tab === "preset";
    el.tabPreset.classList.toggle("active", isPreset);
    el.tabPreset.setAttribute("aria-selected", String(isPreset));
    el.presetPanel.hidden = !isPreset;

    el.tabCustom.classList.toggle("active", !isPreset);
    el.tabCustom.setAttribute("aria-selected", String(!isPreset));
    el.customPanel.hidden = isPreset;

    if (isPreset && el.levelSelect.value && state.levelInfo?.sourceType !== "preset") {
      selectPresetLevel(el.levelSelect.value);
    }
  }

  function switchBoardMode(mode) {
    if (state.boardMode === mode) return;
    stopReplayTimer();
    state.boardMode = mode;

    const isSolver = mode === "solver";
    el.btnModeSolver.classList.toggle("active", isSolver);
    el.btnModeSolver.setAttribute("aria-selected", String(isSolver));
    el.replayPanel.hidden = !isSolver;

    el.btnModePlay.classList.toggle("active", !isSolver);
    el.btnModePlay.setAttribute("aria-selected", String(!isSolver));
    el.playPanel.hidden = isSolver;

    refreshActiveView();
  }

  // ---------------------------------------------------------------------------
  // Replay Controls & Ribbon
  // ---------------------------------------------------------------------------
  function stopReplayTimer() {
    if (state.replayTimer !== null) {
      window.clearInterval(state.replayTimer);
      state.replayTimer = null;
    }
    el.playIcon.hidden = false;
    el.pauseIcon.hidden = true;
    el.playText.textContent = "Play";
  }

  function startReplayTimer() {
    stopReplayTimer();
    const total = state.replayFrames.length - 1;
    if (total <= 0) return;

    if (state.replayIndex >= total) {
      state.replayIndex = 0;
      refreshActiveView();
    }

    const delayMs = Number(el.speedSlider.value) || 340;
    el.playIcon.hidden = true;
    el.pauseIcon.hidden = false;
    el.playText.textContent = "Pause";

    state.replayTimer = window.setInterval(() => {
      if (state.replayIndex >= total) {
        stopReplayTimer();
        return;
      }
      state.replayIndex += 1;
      refreshActiveView();
      if (state.replayIndex >= total) {
        stopReplayTimer();
      }
    }, delayMs);
  }

  function updateReplayControls() {
    const total = Math.max(0, state.replayFrames.length - 1);
    const hasSteps = total > 0;
    el.btnReset.disabled = !hasSteps || state.replayIndex === 0;
    el.btnPrev.disabled = !hasSteps || state.replayIndex === 0;
    el.btnPlay.disabled = !hasSteps;
    el.btnNext.disabled = !hasSteps || state.replayIndex >= total;
    el.btnEnd.disabled = !hasSteps || state.replayIndex >= total;
    el.replayScrubber.disabled = !hasSteps;
    el.replayScrubber.max = String(total);
    el.replayScrubber.value = String(state.replayIndex);
  }

  function renderActionRibbon() {
    const actions = state.replayActions;
    if (!actions) {
      el.actionLegendCount.textContent =
        "Lowercase = walk (u/d/l/r) · Uppercase = push (U/D/L/R)";
      el.actionRibbon.innerHTML =
        '<span class="empty-inline">Solve a puzzle to inspect and click through individual moves and pushes.</span>';
      return;
    }

    const pushes = countPushes(actions);
    el.actionLegendCount.textContent =
      `${actions.length} moves · ${pushes} pushes (lowercase = walk, uppercase = push)`;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < actions.length; i += 1) {
      const ch = actions[i];
      const stepNum = i + 1;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "move-chip";
      if (ch === ch.toUpperCase()) chip.classList.add("is-push");
      if (stepNum < state.replayIndex) chip.classList.add("is-past");
      if (stepNum === state.replayIndex) chip.classList.add("is-current");
      chip.textContent = ch;
      chip.title = `Step ${stepNum}: ${ch === ch.toUpperCase() ? "Push" : "Walk"} ${DIRS[ch.toLowerCase()]?.label || ""}`;
      chip.addEventListener("click", () => {
        stopReplayTimer();
        state.replayIndex = stepNum;
        refreshActiveView();
      });
      fragment.appendChild(chip);
    }
    el.actionRibbon.innerHTML = "";
    el.actionRibbon.appendChild(fragment);

    const activeChip = el.actionRibbon.querySelector(".move-chip.is-current");
    if (activeChip) {
      activeChip.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function applyReplayResult(result, customStartBoard = null, isSubState = false) {
    stopReplayTimer();
    const startBoard = customStartBoard || state.baseBoard;
    if (!startBoard) return;

    state.activeReplayResult = result;
    state.replayBaseIsSubState = isSubState;
    state.replayActions = result.solved ? filterActions(result.actions) : "";

    const built = buildReplayFrames(startBoard, state.replayActions);
    state.replayFrames = built.frames;
    state.replayIndex = 0;

    if (built.mismatch) {
      showAlert(
        "Backend returned an action that could not be replayed on the current board. Check level synchronization.",
        "warning"
      );
    }

    renderSummaryPanel(result);
    if (state.boardMode !== "solver") {
      switchBoardMode("solver");
    } else {
      refreshActiveView();
    }

    renderComparisonTable(state.comparisonResults);
  }

  // ---------------------------------------------------------------------------
  // Manual Play (Human vs. AI)
  // ---------------------------------------------------------------------------
  function resetManualPlay(shouldRefresh = true) {
    if (!state.baseBoard) {
      state.playBoard = null;
      state.playHistory = [];
      state.playActions = [];
      state.playMoves = 0;
      state.playPushes = 0;
      state.playLastDir = "d";
      state.playPushedPos = null;
      updatePlayButtons();
      renderPlayRibbon();
      setPlayFeedback("Load a puzzle first, then use Arrow keys or WASD to play.", "");
      return;
    }

    state.playBoard = cloneBoard(state.baseBoard);
    state.playHistory = [];
    state.playActions = [];
    state.playMoves = 0;
    state.playPushes = 0;
    state.playLastDir = "d";
    state.playPushedPos = null;

    if (isBoardSolved(state.playBoard)) {
      setPlayFeedback("All boxes are already on goals!", "is-win");
    } else {
      setPlayFeedback("Keys: Arrow keys or WASD to move · Z to undo · R to reset.", "");
    }

    if (shouldRefresh) {
      refreshActiveView();
    }
  }

  function setPlayFeedback(text, modifierClass = "") {
    el.playFeedback.textContent = text;
    el.playFeedback.className = "play-feedback" + (modifierClass ? ` ${modifierClass}` : "");
  }

  function updatePlayButtons() {
    const hasBoard = Boolean(state.playBoard);
    const hasHistory = state.playHistory.length > 0;
    el.btnPlayUndo.disabled = !hasBoard || !hasHistory;
    el.btnPlayReset.disabled = !hasBoard || !hasHistory;
    document.querySelectorAll(".dpad-btn").forEach((btn) => {
      btn.disabled = !hasBoard;
    });
  }

  function renderPlayRibbon() {
    el.playMoveCount.textContent = `${state.playMoves} moves · ${state.playPushes} pushes`;
    if (state.playActions.length === 0) {
      el.playRibbon.innerHTML =
        '<span class="empty-inline">Press Arrow keys, WASD, or the D-pad buttons to start playing.</span>';
      return;
    }
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < state.playActions.length; i += 1) {
      const ch = state.playActions[i];
      const chip = document.createElement("span");
      chip.className = "move-chip";
      if (ch === ch.toUpperCase()) chip.classList.add("is-push");
      if (i === state.playActions.length - 1) chip.classList.add("is-current");
      chip.textContent = ch;
      fragment.appendChild(chip);
    }
    el.playRibbon.innerHTML = "";
    el.playRibbon.appendChild(fragment);
    el.playRibbon.scrollTop = el.playRibbon.scrollHeight;
  }

  function updatePlayScoreboard() {
    el.playHumanScore.textContent = `${state.playMoves} moves · ${state.playPushes} pushes`;
    const ai = state.aiBaseline;
    if (!ai) {
      el.playAiScore.textContent = "Not run yet";
      el.playScoreVerdict.textContent = "Solve or click Compare vs. A*";
      return;
    }

    if (!ai.solved) {
      el.playAiScore.textContent = formatStatusLabel(ai.status);
      el.playScoreVerdict.textContent = "A* did not return a solution on this board.";
      return;
    }

    el.playAiScore.textContent = `${ai.moves} moves · ${ai.pushes} pushes`;

    const humanSolved = state.playBoard && isBoardSolved(state.playBoard);
    if (!humanSolved) {
      const diff = state.playMoves - ai.moves;
      if (diff <= 0) {
        el.playScoreVerdict.textContent = `A* target: ${ai.moves} moves`;
      } else {
        el.playScoreVerdict.textContent = `${diff} move(s) over A* baseline so far`;
      }
      return;
    }

    if (state.playMoves === ai.moves) {
      el.playScoreVerdict.textContent = "Tied optimal A*!";
    } else if (state.playMoves < ai.moves) {
      el.playScoreVerdict.textContent = `Beat A* by ${ai.moves - state.playMoves} move(s)!`;
    } else {
      el.playScoreVerdict.textContent = `+${state.playMoves - ai.moves} move(s) vs. A*`;
    }
  }

  function handleManualMove(dir) {
    if (!state.playBoard) return;
    if (isBoardSolved(state.playBoard)) {
      setPlayFeedback("Puzzle already solved! Click Reset (R) to play again.", "is-win");
      return;
    }

    const result = applyMove(state.playBoard, dir);
    if (!result.ok) {
      state.playLastDir = dir.toLowerCase();
      setPlayFeedback(result.reason, "");
      renderBoard(state.playBoard, state.playLastDir, state.playPushedPos);
      return;
    }

    state.playHistory.push({
      board: state.playBoard,
      lastDir: state.playLastDir,
      pushedPos: state.playPushedPos,
      moves: state.playMoves,
      pushes: state.playPushes,
    });

    state.playBoard = result.board;
    state.playLastDir = result.dir;
    state.playPushedPos = result.pushedPos;
    state.playActions.push(result.action);
    state.playMoves += 1;
    if (result.pushed) state.playPushes += 1;

    if (isBoardSolved(state.playBoard)) {
      const msg = state.aiBaseline && state.aiBaseline.solved
        ? `Solved in ${state.playMoves} moves (${state.playPushes} pushes) vs. A* ${state.aiBaseline.moves} moves!`
        : `Solved in ${state.playMoves} moves and ${state.playPushes} pushes! Click Compare vs. A* to check optimality.`;
      setPlayFeedback(msg, "is-win");
    } else {
      const stuck = getDeadlockedBoxes(state.playBoard);
      if (stuck.length > 0) {
        setPlayFeedback(
          "Corner deadlock! A box is trapped in a non-goal corner (red). Press Undo (Z) or Reset (R).",
          "is-deadlock"
        );
      } else {
        setPlayFeedback(
          result.pushed
            ? `Pushed box ${DIRS[result.dir].label.toLowerCase()}.`
            : `Moved ${DIRS[result.dir].label.toLowerCase()}.`,
          ""
        );
      }
    }

    refreshActiveView();
  }

  function handleManualUndo() {
    if (!state.playHistory.length) return;
    const prev = state.playHistory.pop();
    state.playBoard = prev.board;
    state.playLastDir = prev.lastDir;
    state.playPushedPos = prev.pushedPos;
    state.playMoves = prev.moves;
    state.playPushes = prev.pushes;
    state.playActions.pop();

    const stuck = getDeadlockedBoxes(state.playBoard);
    if (stuck.length > 0) {
      setPlayFeedback("Undid last move. Warning: a box is still trapped in a corner.", "is-deadlock");
    } else {
      setPlayFeedback("Undid last move.", "");
    }
    refreshActiveView();
  }

  // ---------------------------------------------------------------------------
  // Backend Response Normalization & Display
  // ---------------------------------------------------------------------------
  function formatStatusLabel(status) {
    const s = String(status || "").toLowerCase();
    if (s === "solved" || s === "ok" || s === "success") return "Solved";
    if (s === "unsolvable" || s === "no_solution" || s === "unsat") return "Unsolvable";
    if (s === "limit_reached" || s === "depth_limit" || s === "node_limit") return "Limit Hit";
    if (s === "timeout" || s === "time_limit") return "Timed Out";
    if (s === "error") return "Error";
    return status ? String(status) : "Unknown";
  }

  function badgeClassForStatus(status, solved) {
    if (solved) return "badge-solved";
    const s = String(status || "").toLowerCase();
    if (s.includes("limit") || s.includes("timeout")) return "badge-limit";
    return "badge-fail";
  }

  function normalizeSolverResult(raw, fallbackAlgo, fallbackPruning) {
    const data = raw || {};
    const algo = String(data.algorithm || fallbackAlgo || "").toLowerCase();
    const actionsRaw =
      data.actions ?? data.solution ?? data.path ?? data.moves_str ?? data.move_sequence ?? "";
    const actions = Array.isArray(actionsRaw)
      ? filterActions(actionsRaw.join(""))
      : filterActions(String(actionsRaw));

    const statusRaw = String(data.status || (data.solved ? "solved" : "unsolvable")).toLowerCase();
    const solved =
      typeof data.solved === "boolean"
        ? data.solved
        : statusRaw === "solved" || statusRaw === "success";

    const moves = solved
      ? data.moves ?? data.num_moves ?? data.total_moves ?? actions.length
      : null;
    const pushes = solved
      ? data.pushes ?? data.num_pushes ?? data.total_pushes ?? countPushes(actions)
      : null;
    const nodesExpanded =
      data.nodes_expanded ?? data.expanded_nodes ?? data.expanded ?? data.nodes ?? null;

    let timeMs = data.runtime_ms ?? data.time_ms ?? data.elapsed_ms ?? null;
    if (timeMs === null && data.time_sec !== undefined) {
      timeMs = Number(data.time_sec) * 1000;
    } else if (timeMs === null && data.runtime !== undefined) {
      timeMs = Number(data.runtime);
    }

    const optimal = typeof data.optimal === "boolean" ? data.optimal : null;
    const deadlockPruning =
      typeof data.deadlock_pruning === "boolean" ? data.deadlock_pruning : Boolean(fallbackPruning);

    return {
      algorithm: algo,
      status: solved ? "solved" : statusRaw,
      solved,
      actions,
      moves: moves !== null ? Number(moves) : null,
      pushes: pushes !== null ? Number(pushes) : null,
      nodesExpanded: nodesExpanded !== null ? Number(nodesExpanded) : null,
      timeMs: timeMs !== null ? Number(timeMs) : null,
      optimal,
      deadlockPruning,
      message: data.message || data.error || null,
    };
  }

  function renderSummaryPanel(result) {
    if (!result) {
      el.resultSummary.hidden = true;
      return;
    }
    el.resultSummary.hidden = false;
    el.resAlgo.textContent = ALGO_FULL_NAMES[result.algorithm] || result.algorithm.toUpperCase();
    el.resStatus.textContent = formatStatusLabel(result.status);
    el.resPruning.textContent = result.deadlockPruning ? "ON (corner traps)" : "OFF";
    el.resMoves.textContent = result.solved ? formatNumber(result.moves) : "—";
    el.resPushes.textContent = result.solved ? formatNumber(result.pushes) : "—";
    el.resNodes.textContent = formatNumber(result.nodesExpanded);
    el.resTime.textContent = formatMs(result.timeMs);

    if (!result.solved) {
      el.resOptimal.textContent = "—";
    } else if (result.optimal === true) {
      el.resOptimal.textContent = "Yes";
    } else if (result.optimal === false) {
      el.resOptimal.textContent = "No";
    } else if (result.algorithm === "bfs" || result.algorithm === "astar") {
      el.resOptimal.textContent = "Yes (guaranteed)";
    } else {
      el.resOptimal.textContent = "Check Compare";
    }
  }

  function renderComparisonTable(results) {
    if (!results || results.length === 0) {
      el.comparisonTbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">No comparison run yet. Load a puzzle and click <strong>Run All 4 &amp; Compare</strong>.</td></tr>';
      return;
    }

    const solvedRows = results.filter((r) => r.solved);
    const minMoves = solvedRows.length
      ? Math.min(...solvedRows.map((r) => r.moves ?? Infinity))
      : Infinity;
    const minPushes = solvedRows.length
      ? Math.min(...solvedRows.map((r) => r.pushes ?? Infinity))
      : Infinity;
    const minNodes = solvedRows.length
      ? Math.min(...solvedRows.map((r) => r.nodesExpanded ?? Infinity))
      : Infinity;
    const minTime = solvedRows.length
      ? Math.min(...solvedRows.map((r) => r.timeMs ?? Infinity))
      : Infinity;

    const provenRow = solvedRows.find((r) => r.algorithm === "bfs" || r.algorithm === "astar");
    const optimalMovesRef = provenRow ? provenRow.moves : null;

    el.comparisonTbody.innerHTML = "";
    results.forEach((r) => {
      const tr = document.createElement("tr");
      if (
        state.activeReplayResult &&
        state.activeReplayResult.algorithm === r.algorithm &&
        !state.replayBaseIsSubState
      ) {
        tr.classList.add("active-row");
      }

      const bestMoves = r.solved && r.moves === minMoves;
      const bestPushes = r.solved && r.pushes === minPushes;
      const bestNodes = r.solved && r.nodesExpanded === minNodes;
      const bestTime = r.solved && r.timeMs === minTime;

      let optimalLabel = "—";
      if (r.solved) {
        if (r.optimal === true) optimalLabel = "Yes";
        else if (r.optimal === false) optimalLabel = "No";
        else if (optimalMovesRef !== null) {
          optimalLabel = r.moves === optimalMovesRef ? "Yes" : "No";
        }
      }

      const algoTitle = ALGO_FULL_NAMES[r.algorithm] || r.algorithm.toUpperCase();
      const badgeCls = badgeClassForStatus(r.status, r.solved);

      tr.innerHTML = `
        <td><strong>${escapeHtml(algoTitle)}</strong></td>
        <td><span class="badge ${badgeCls}">${escapeHtml(formatStatusLabel(r.status))}</span></td>
        <td class="num ${bestMoves ? "metric-best" : ""}">${r.solved ? formatNumber(r.moves) : "—"}</td>
        <td class="num ${bestPushes ? "metric-best" : ""}">${r.solved ? formatNumber(r.pushes) : "—"}</td>
        <td class="num ${bestNodes ? "metric-best" : ""}">${formatNumber(r.nodesExpanded)}</td>
        <td class="num ${bestTime ? "metric-best" : ""}">${formatMs(r.timeMs)}</td>
        <td class="center">${escapeHtml(optimalLabel)}</td>
        <td class="center"></td>
      `;

      const actionCell = tr.lastElementChild;
      if (r.solved && r.actions) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-table-replay";
        btn.textContent = "Replay";
        btn.addEventListener("click", () => {
          applyReplayResult(r, null, false);
          el.boardGrid.scrollIntoView({ behavior: "smooth", block: "center" });
        });
        actionCell.appendChild(btn);
      } else {
        actionCell.textContent = "—";
      }

      el.comparisonTbody.appendChild(tr);
    });
  }

  // ---------------------------------------------------------------------------
  // Backend API Calls
  // ---------------------------------------------------------------------------
  async function loadPresetLevels() {
    setBackendStatus(false, "Checking backend...");
    el.serverStatus.classList.remove("status-offline");
    el.serverStatus.classList.add("status-checking");

    try {
      const data = await fetchJson("/api/levels", { method: "GET" }, 5000);
      const rawLevels = Array.isArray(data)
        ? data
        : data && Array.isArray(data.levels)
          ? data.levels
          : [];
      state.levels = rawLevels.map((lvl, idx) => ({
        id: lvl.id ?? lvl.key ?? String(idx),
        name: lvl.name ?? lvl.title ?? `Level ${idx + 1}`,
        xsb: lvl.xsb ?? (Array.isArray(lvl.grid) ? lvl.grid.join("\n") : lvl.level ?? ""),
        description: lvl.description ?? lvl.difficulty ?? "",
        rows: lvl.rows,
        cols: lvl.cols,
        boxes: lvl.boxes,
      }));

      setBackendStatus(true, `Backend online (${state.levels.length} levels)`);
      populateLevelDropdown();

      if (state.levels.length > 0 && !state.baseBoard) {
        selectPresetLevel(state.levels[0].id);
      }
    } catch (err) {
      setBackendStatus(false, "Backend offline");
      el.levelSelect.innerHTML = '<option value="">Backend offline — use Custom XSB</option>';
      el.levelMeta.textContent =
        "Start Flask (python app.py) and open http://127.0.0.1:5000 to load preset levels.";
    }
  }

  function populateLevelDropdown() {
    if (!state.levels.length) {
      el.levelSelect.innerHTML = '<option value="">No preset levels returned</option>';
      el.levelMeta.textContent = "Switch to Custom XSB to enter a board manually.";
      return;
    }

    el.levelSelect.innerHTML = "";
    state.levels.forEach((lvl) => {
      const opt = document.createElement("option");
      opt.value = lvl.id;
      opt.textContent = lvl.name;
      el.levelSelect.appendChild(opt);
    });
  }

  function selectPresetLevel(levelId) {
    const lvl = state.levels.find((item) => String(item.id) === String(levelId));
    if (!lvl) return;

    el.levelSelect.value = lvl.id;
    try {
      loadBaseBoard(lvl.xsb, {
        id: lvl.id,
        name: lvl.name,
        sourceType: "preset",
        description: lvl.description,
      });
      const dims = `${state.baseBoard.rows}×${state.baseBoard.cols}, ${state.baseBoard.boxes.size} box(es)`;
      el.levelMeta.textContent = lvl.description ? `${lvl.description} · ${dims}` : dims;
      clearAlert();
    } catch (err) {
      showAlert(`Failed to parse preset "${lvl.name}": ${err.message}`, "error");
    }
  }

  function ensureActiveBoardForSolve() {
    if (state.inputTab === "custom" && !state.baseBoard) {
      previewCustomXsb();
    }
    if (!state.baseBoard) {
      showAlert("Load a preset level or paste a valid Custom XSB grid first.", "warning");
      return false;
    }
    return true;
  }

  function buildSolvePayload(algorithm, useDeadlock, overrideXsb = null) {
    const payload = {
      algorithm,
      deadlock_pruning: useDeadlock,
    };
    if (overrideXsb) {
      payload.xsb = overrideXsb;
    } else if (state.levelInfo && state.levelInfo.sourceType === "preset" && state.levelInfo.id !== null) {
      payload.level_id = state.levelInfo.id;
      payload.xsb = state.baseXsb;
    } else {
      payload.xsb = state.baseXsb;
    }
    return payload;
  }

  async function runSingleSolve({
    algorithm = null,
    overrideXsb = null,
    customStartBoard = null,
    isSubState = false,
    asBaselineOnly = false,
  } = {}) {
    if (state.isBusy) return;
    if (!state.backendOnline) {
      showAlert(
        "Python backend is not connected. Run `python app.py` and open http://127.0.0.1:5000 to run AI solvers.",
        "warning"
      );
      return;
    }
    if (!overrideXsb && !ensureActiveBoardForSolve()) return;

    const chosenAlgo = algorithm || el.algorithmSelect.value;
    const useDeadlock = el.deadlockToggle.checked;

    setBusy(true, `Running ${ALGO_LABELS[chosenAlgo] || chosenAlgo} in Python...`);
    try {
      const payload = buildSolvePayload(chosenAlgo, useDeadlock, overrideXsb);
      const raw = await fetchJson("/api/solve", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const result = normalizeSolverResult(raw, chosenAlgo, useDeadlock);

      if (chosenAlgo === "astar" && !isSubState) {
        state.aiBaseline = result;
        updatePlayScoreboard();
      }

      if (asBaselineOnly) {
        if (result.solved) {
          showAlert(
            `A* baseline ready: ${result.moves} moves, ${result.pushes} pushes (${formatNumber(result.nodesExpanded)} nodes, ${formatMs(result.timeMs)} ms).`,
            "success"
          );
        } else {
          showAlert(
            `A* returned "${formatStatusLabel(result.status)}" on this board.${result.message ? ` ${result.message}` : ""}`,
            "warning"
          );
        }
        return;
      }

      applyReplayResult(result, customStartBoard, isSubState);

      if (result.solved) {
        showAlert(
          `${ALGO_LABELS[result.algorithm]} solved the puzzle in ${result.moves} moves (${result.pushes} pushes, ${formatNumber(result.nodesExpanded)} nodes, ${formatMs(result.timeMs)} ms).`,
          "success"
        );
      } else {
        showAlert(
          `${ALGO_LABELS[result.algorithm]} finished with status: ${formatStatusLabel(result.status)}.${result.message ? ` ${result.message}` : ""}`,
          "warning"
        );
      }
    } catch (err) {
      showAlert(`Solver request failed: ${err.message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function runCompareAll() {
    if (state.isBusy) return;
    if (!state.backendOnline) {
      showAlert(
        "Python backend is not connected. Run `python app.py` and open http://127.0.0.1:5000 to benchmark all 4 solvers.",
        "warning"
      );
      return;
    }
    if (!ensureActiveBoardForSolve()) return;

    const useDeadlock = el.deadlockToggle.checked;
    setBusy(true, "Running BFS, IDS, GBFS, and A* on the current board...");

    try {
      let rawList = null;
      try {
        const comparePayload = buildSolvePayload("all", useDeadlock);
        delete comparePayload.algorithm;
        const data = await fetchJson(
          "/api/compare",
          {
            method: "POST",
            body: JSON.stringify(comparePayload),
          },
          120000
        );
        rawList = Array.isArray(data)
          ? data
          : data && Array.isArray(data.results)
            ? data.results
            : null;
      } catch (err) {
        // Fallback to sequential /api/solve calls if /api/compare is not defined
        if (err.status !== 404 && err.status !== 405) {
          throw err;
        }
        rawList = [];
        for (const algo of ALGO_ORDER) {
          const singlePayload = buildSolvePayload(algo, useDeadlock);
          const singleRaw = await fetchJson("/api/solve", {
            method: "POST",
            body: JSON.stringify(singlePayload),
          });
          rawList.push({ ...singleRaw, algorithm: algo });
        }
      }

      if (!rawList || rawList.length === 0) {
        throw new Error("Backend returned no comparison results.");
      }

      const normalized = rawList.map((item, idx) =>
        normalizeSolverResult(item, item.algorithm || ALGO_ORDER[idx] || "bfs", useDeadlock)
      );
      state.comparisonResults = normalized;

      const astarRes = normalized.find((r) => r.algorithm === "astar");
      if (astarRes) {
        state.aiBaseline = astarRes;
        updatePlayScoreboard();
      }

      el.comparisonNote.textContent =
        `Level: ${state.levelInfo?.name || "Custom"} · Deadlock pruning: ${useDeadlock ? "ON" : "OFF"} · Best values highlighted in green.`;

      renderComparisonTable(normalized);

      const selectedAlgo = el.algorithmSelect.value;
      const preferred =
        normalized.find((r) => r.algorithm === selectedAlgo && r.solved) ||
        normalized.find((r) => r.solved);

      if (preferred) {
        applyReplayResult(preferred, null, false);
        showAlert(
          `Comparison complete! Loaded ${ALGO_LABELS[preferred.algorithm]} (${preferred.moves} moves) into the replay board.`,
          "success"
        );
      } else {
        showAlert("Comparison complete, but none of the algorithms solved this board.", "warning");
      }
    } catch (err) {
      showAlert(`Comparison failed: ${err.message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  function previewCustomXsb() {
    const raw = el.customXsb.value;
    try {
      loadBaseBoard(raw, {
        id: null,
        name: "Custom XSB Puzzle",
        sourceType: "custom",
        description: "User-entered grid",
      });
      clearAlert();
    } catch (err) {
      showAlert(err.message, "error");
    }
  }

  // ---------------------------------------------------------------------------
  // Event Wiring
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.tabPreset.addEventListener("click", () => switchInputTab("preset"));
    el.tabCustom.addEventListener("click", () => switchInputTab("custom"));

    el.levelSelect.addEventListener("change", (e) => {
      if (e.target.value) {
        selectPresetLevel(e.target.value);
      }
    });

    el.btnLoadSample.addEventListener("click", () => {
      el.customXsb.value = SAMPLE_XSB;
      previewCustomXsb();
    });

    el.btnPreviewCustom.addEventListener("click", previewCustomXsb);

    el.deadlockToggle.addEventListener("change", () => {
      el.deadlockLabel.textContent = el.deadlockToggle.checked ? "ON" : "OFF";
    });

    const syncCustomInputIfNeeded = () => {
      if (state.inputTab !== "custom" || !el.customXsb.value.trim()) return true;
      if (normalizeXsb(el.customXsb.value) === state.baseXsb && state.levelInfo?.sourceType === "custom") {
        return true;
      }
      try {
        loadBaseBoard(el.customXsb.value, {
          id: null,
          name: "Custom XSB Puzzle",
          sourceType: "custom",
          description: "User-entered grid",
        });
        return true;
      } catch (err) {
        showAlert(err.message, "error");
        return false;
      }
    };

    el.btnSolve.addEventListener("click", () => {
      if (syncCustomInputIfNeeded()) runSingleSolve();
    });

    el.btnCompare.addEventListener("click", () => {
      if (syncCustomInputIfNeeded()) runCompareAll();
    });

    el.btnModeSolver.addEventListener("click", () => switchBoardMode("solver"));
    el.btnModePlay.addEventListener("click", () => switchBoardMode("play"));

    // Replay buttons
    el.btnReset.addEventListener("click", () => {
      stopReplayTimer();
      state.replayIndex = 0;
      refreshActiveView();
    });
    el.btnPrev.addEventListener("click", () => {
      stopReplayTimer();
      if (state.replayIndex > 0) {
        state.replayIndex -= 1;
        refreshActiveView();
      }
    });
    el.btnPlay.addEventListener("click", () => {
      if (state.replayTimer !== null) {
        stopReplayTimer();
      } else {
        startReplayTimer();
      }
    });
    el.btnNext.addEventListener("click", () => {
      stopReplayTimer();
      if (state.replayIndex < state.replayFrames.length - 1) {
        state.replayIndex += 1;
        refreshActiveView();
      }
    });
    el.btnEnd.addEventListener("click", () => {
      stopReplayTimer();
      state.replayIndex = Math.max(0, state.replayFrames.length - 1);
      refreshActiveView();
    });

    el.replayScrubber.addEventListener("input", (e) => {
      stopReplayTimer();
      state.replayIndex = Number(e.target.value) || 0;
      refreshActiveView();
    });

    el.speedSlider.addEventListener("input", (e) => {
      const ms = Number(e.target.value) || 340;
      el.speedValue.textContent = `${ms} ms/step`;
      if (state.replayTimer !== null) {
        startReplayTimer();
      }
    });

    // Manual Play controls
    document.querySelectorAll(".dpad-btn").forEach((btn) => {
      btn.addEventListener("click", () => handleManualMove(btn.dataset.dir));
    });

    el.btnPlayUndo.addEventListener("click", handleManualUndo);
    el.btnPlayReset.addEventListener("click", () => resetManualPlay(true));

    el.btnPlayCompare.addEventListener("click", () => {
      if (!ensureActiveBoardForSolve()) return;
      runSingleSolve({
        algorithm: "astar",
        overrideXsb: state.baseXsb,
        asBaselineOnly: true,
      });
    });

    el.btnPlaySolveHere.addEventListener("click", () => {
      if (!state.playBoard) {
        showAlert("Load a puzzle first before solving from the current position.", "warning");
        return;
      }
      if (isBoardSolved(state.playBoard)) {
        setPlayFeedback("Puzzle is already solved from this position!", "is-win");
        return;
      }
      const stuck = getDeadlockedBoxes(state.playBoard);
      if (stuck.length > 0) {
        setPlayFeedback(
          "A box is trapped in a static corner deadlock. Undo (Z) or Reset (R) before solving.",
          "is-deadlock"
        );
        return;
      }
      const snapshotBoard = cloneBoard(state.playBoard);
      const snapshotXsb = serializeBoard(snapshotBoard);
      runSingleSolve({
        algorithm: el.algorithmSelect.value,
        overrideXsb: snapshotXsb,
        customStartBoard: snapshotBoard,
        isSubState: true,
      });
    });

    // Keyboard controls for Manual Play mode
    document.addEventListener("keydown", (e) => {
      if (state.boardMode !== "play" || !state.playBoard) return;

      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const keyMap = {
        ArrowUp: "u",
        w: "u",
        W: "u",
        ArrowDown: "d",
        s: "d",
        S: "d",
        ArrowLeft: "l",
        a: "l",
        A: "l",
        ArrowRight: "r",
        d: "r",
        D: "r",
      };

      if (keyMap[e.key]) {
        e.preventDefault();
        handleManualMove(keyMap[e.key]);
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        handleManualUndo();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        resetManualPlay(true);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  function init() {
    el.deadlockLabel.textContent = el.deadlockToggle.checked ? "ON" : "OFF";
    el.speedValue.textContent = `${el.speedSlider.value} ms/step`;
    bindEvents();
    refreshActiveView();
    loadPresetLevels();
  }

  init();
})();