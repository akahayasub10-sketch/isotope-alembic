import { GAME_CONFIG } from "./config.js";
import { AlembicMachine } from "./alembic.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelEl = document.getElementById("hud-level");
const scoreEl = document.getElementById("hud-score");
const comboEl = document.getElementById("hud-combo");
const timeEl = document.getElementById("hud-time");
const purityEl = document.getElementById("hud-purity");
const tempEl = document.getElementById("hud-temp");
const coolingEl = document.getElementById("hud-cooling");
const stabilityEl = document.getElementById("hud-stability");

const alembic = new AlembicMachine();

const state = {
  running: true,
  paused: false,
  levelComplete: false,
  gameOver: false,
  gameOverReason: "",
  lastTimeBonus: 0,
  score: GAME_CONFIG.gameplay.initialScore,
  stability: GAME_CONFIG.gameplay.initialStability,
  timeRemaining: alembic.getCurrentLevel().timeLimit,
  elapsedTime: 0,
  keys: new Set(),
};

function setupCanvas() {
  canvas.width = GAME_CONFIG.canvas.width;
  canvas.height = GAME_CONFIG.canvas.height;
}

function bindInput() {
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    state.keys.add(key);

    if (key === "p") {
      state.paused = !state.paused;
    }
    if (key === "tab") {
      event.preventDefault();
      alembic.switchUnit();
    }
    if (key === "1") {
      alembic.switchUnit(0);
    }
    if (key === "2") {
      alembic.switchUnit(1);
    }
    if (key === "3") {
      alembic.switchUnit(2);
    }
    if (key === "c") {
      alembic.activateCooling();
    }
    if (key === " " && state.levelComplete) {
      advanceLevel();
    }
    if (key === "r" && (state.gameOver || (state.levelComplete && alembic.levelIndex + 1 >= GAME_CONFIG.levels.length))) {
      restartGame();
    }
  });

  window.addEventListener("keyup", (event) => {
    state.keys.delete(event.key.toLowerCase());
  });

  canvas.addEventListener("mousemove", (event) => {
    if (state.paused) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = GAME_CONFIG.canvas.width / rect.width;
    const scaleY = GAME_CONFIG.canvas.height / rect.height;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;
    alembic.aimAt(mouseX, mouseY);
  });
}

function advanceLevel() {
  state.levelComplete = false;
  alembic.setLevel(alembic.levelIndex + 1);
  state.timeRemaining = alembic.getCurrentLevel().timeLimit;
}

function restartGame() {
  state.gameOver = false;
  state.gameOverReason = "";
  state.levelComplete = false;
  state.score = GAME_CONFIG.gameplay.initialScore;
  state.stability = GAME_CONFIG.gameplay.initialStability;
  alembic.temperature = GAME_CONFIG.gameplay.initialTemp;
  alembic.purity = GAME_CONFIG.gameplay.initialPurity;
  alembic.combo = 0;
  alembic.setLevel(0);
  state.timeRemaining = alembic.getCurrentLevel().timeLimit;
}

function update(dt) {
  if (state.paused || state.levelComplete || state.gameOver) {
    return;
  }

  state.elapsedTime += dt;

  const rotateLeft = state.keys.has("a") || state.keys.has("arrowleft");
  const rotateRight = state.keys.has("d") || state.keys.has("arrowright");

  if (rotateLeft) {
    alembic.rotateValve(-GAME_CONFIG.gameplay.rotationSpeedRad * dt);
  }
  if (rotateRight) {
    alembic.rotateValve(GAME_CONFIG.gameplay.rotationSpeedRad * dt);
  }

  const events = alembic.update(dt);
  state.score = Math.max(0, state.score + events.scoreDelta);
  state.stability = Math.max(0, Math.min(100, state.stability + events.stabilityDelta));
  state.timeRemaining = Math.max(0, state.timeRemaining - dt + events.timeDelta);

  if (alembic.temperature >= GAME_CONFIG.gameplay.maxTemp || state.stability <= 0) {
    state.gameOver = true;
    state.gameOverReason = "FLASK FAILURE: OVERHEATED";
    return;
  }

  if (state.timeRemaining <= 0) {
    state.gameOver = true;
    state.gameOverReason = "TIME EXPIRED";
    return;
  }

  const currentLevel = alembic.getCurrentLevel();
  const purityMet = alembic.purity >= (currentLevel.purityTarget || 0);
  if (alembic.dropsCollected >= currentLevel.targetDrops && purityMet) {
    state.lastTimeBonus = Math.round(state.timeRemaining * GAME_CONFIG.gameplay.timeBonusPerSecond);
    state.score += state.lastTimeBonus;
    state.levelComplete = true;
  }
}

function drawGrid() {
  const { width, height } = GAME_CONFIG.canvas;
  const step = 40;

  ctx.strokeStyle = GAME_CONFIG.colors.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();

  for (let x = 0; x <= width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }

  ctx.stroke();
}

function computeRank(score, purity, maxCombo) {
  if (purity >= 92 && maxCombo >= 8 && score >= 2500) return "S";
  if (purity >= 85 && maxCombo >= 5 && score >= 1500) return "A";
  if (purity >= 75 && score >= 800) return "B";
  if (score >= 400) return "C";
  return "D";
}

function drawOverlay() {
  const { width, height } = GAME_CONFIG.canvas;

  if (state.gameOver) {
    ctx.fillStyle = "rgba(20, 4, 8, 0.84)";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = GAME_CONFIG.colors.isotopeCritical;
    ctx.font = "bold 34px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(state.gameOverReason || "FLASK FAILURE", width / 2, height / 2 - 20);

    ctx.fillStyle = GAME_CONFIG.colors.text;
    ctx.font = "18px 'Courier New', monospace";
    ctx.fillText(`FINAL SCORE: ${state.score}`, width / 2, height / 2 + 16);
    ctx.fillText("Press [R] to Restart", width / 2, height / 2 + 50);
    return;
  }

  // Overheating warning banner (threshold or active overheat event)
  if (
    alembic.temperature >= GAME_CONFIG.gameplay.overheatWarningTemp ||
    alembic.overheatEventTimer > 0
  ) {
    const pulse = 0.4 + Math.abs(Math.sin(state.elapsedTime * 8)) * 0.6;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = GAME_CONFIG.colors.isotopeCritical;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.fillStyle = GAME_CONFIG.colors.isotopeCritical;
    ctx.font = "bold 18px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      alembic.temperature >= GAME_CONFIG.gameplay.overheatWarningTemp
        ? "WARNING: FLASK OVERHEATING!"
        : "THERMAL SPIKE: SLOW DOWN!",
      width / 2,
      34
    );
    ctx.restore();
  }

  if (state.levelComplete) {
    const current = alembic.getCurrentLevel();
    const hasNext = alembic.levelIndex + 1 < GAME_CONFIG.levels.length;
    ctx.fillStyle = "rgba(5, 8, 17, 0.78)";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = GAME_CONFIG.colors.alembicCore;
    ctx.font = "bold 30px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      hasNext ? `LEVEL ${current.level} COMPLETE!` : "ISOTOPE MASTER: VICTORY!",
      width / 2,
      height / 2 - 24
    );

    ctx.fillStyle = GAME_CONFIG.colors.isotopeVolatile;
    ctx.font = "18px 'Courier New', monospace";
    ctx.fillText(
      `SCORE: ${state.score}  |  TIME BONUS: +${state.lastTimeBonus}`,
      width / 2,
      height / 2 + 10
    );

    ctx.fillStyle = GAME_CONFIG.colors.isotopeStable;
    ctx.font = "15px 'Courier New', monospace";
    const rank = computeRank(state.score, alembic.purity, alembic.maxCombo);
    ctx.fillText(
      `RANK: ${rank}  |  PURITY: ${Math.round(alembic.purity)}%  |  MAX COMBO: ${alembic.maxCombo}  |  SURVIVAL: ${Math.round(alembic.totalSurvivalTime)}s`,
      width / 2,
      height / 2 + 36
    );

    ctx.fillStyle = GAME_CONFIG.colors.text;
    ctx.font = "16px 'Courier New', monospace";
    const nextLevelNum = alembic.levelIndex + 2;
    ctx.fillText(
      hasNext ? `Press [SPACE] to start LEVEL ${nextLevelNum}` : "ALL OBJECTIVES COMPLETE! Press [R] to Restart",
      width / 2,
      height / 2 + 70
    );
    return;
  }

  if (!state.paused) {
    return;
  }

  ctx.fillStyle = "rgba(5, 8, 17, 0.72)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = GAME_CONFIG.colors.alembicCore;
  ctx.font = "bold 32px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.fillText("PAUSED", width / 2, height / 2);
}

function render() {
  const { width, height, backgroundColor } = GAME_CONFIG.canvas;

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);

  drawGrid();
  alembic.draw(ctx, state.elapsedTime);
  drawOverlay();

  const currentLevel = alembic.getCurrentLevel();
  levelEl.textContent = `${currentLevel.level} (${alembic.dropsCollected}/${currentLevel.targetDrops})`;
  scoreEl.textContent = String(state.score).padStart(6, "0");
  comboEl.textContent = `x${alembic.getComboMultiplier().toFixed(1)}`;
  timeEl.textContent = `${Math.ceil(state.timeRemaining)}s`;
  purityEl.textContent = `${Math.round(alembic.purity)}%`;
  tempEl.textContent = `${Math.round(alembic.temperature)}°C`;
  tempEl.style.color =
    alembic.temperature >= GAME_CONFIG.gameplay.overheatWarningTemp
      ? GAME_CONFIG.colors.isotopeCritical
      : "";
  coolingEl.textContent =
    alembic.coolingCooldownTimer > 0
      ? `${alembic.coolingUsesLeft} (${Math.ceil(alembic.coolingCooldownTimer)}s)`
      : `${alembic.coolingUsesLeft} (READY)`;
  stabilityEl.textContent = `${state.stability}%`;
}

let lastTimestamp = 0;

function gameLoop(timestamp) {
  if (!state.running) {
    return;
  }

  if (lastTimestamp === 0) {
    lastTimestamp = timestamp;
  }

  const rawDt = (timestamp - lastTimestamp) / 1000;
  const dt = Math.min(rawDt, GAME_CONFIG.loop.maxDeltaSeconds);
  lastTimestamp = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  setupCanvas();
  bindInput();
  requestAnimationFrame(gameLoop);
}

init();
