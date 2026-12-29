import { GAME_CONFIG } from "./config.js";
import { AlembicMachine } from "./alembic.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelEl = document.getElementById("hud-level");
const scoreEl = document.getElementById("hud-score");
const purityEl = document.getElementById("hud-purity");
const tempEl = document.getElementById("hud-temp");
const stabilityEl = document.getElementById("hud-stability");

const alembic = new AlembicMachine();

const state = {
  running: true,
  paused: false,
  levelComplete: false,
  score: GAME_CONFIG.gameplay.initialScore,
  stability: GAME_CONFIG.gameplay.initialStability,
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
    if (key === " " && state.levelComplete) {
      advanceLevel();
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
}

function update(dt) {
  if (state.paused || state.levelComplete) {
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

  if (alembic.dropsCollected >= alembic.getCurrentLevel().targetDrops) {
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

function drawOverlay() {
  const { width, height } = GAME_CONFIG.canvas;

  if (state.levelComplete) {
    const current = alembic.getCurrentLevel();
    const hasNext = alembic.levelIndex + 1 < GAME_CONFIG.levels.length;
    ctx.fillStyle = "rgba(5, 8, 17, 0.78)";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = GAME_CONFIG.colors.alembicCore;
    ctx.font = "bold 30px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`LEVEL ${current.level} COMPLETE!`, width / 2, height / 2 - 24);

    ctx.fillStyle = GAME_CONFIG.colors.isotopeVolatile;
    ctx.font = "18px 'Courier New', monospace";
    ctx.fillText(`SCORE: ${state.score}`, width / 2, height / 2 + 12);

    ctx.fillStyle = GAME_CONFIG.colors.text;
    ctx.font = "16px 'Courier New', monospace";
    ctx.fillText(
      hasNext ? "Press [SPACE] to start LEVEL 2" : "ALL LEVELS COMPLETE!",
      width / 2,
      height / 2 + 48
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
  purityEl.textContent = `${Math.round(alembic.purity)}%`;
  tempEl.textContent = `${Math.round(alembic.temperature)}°C`;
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
