import { GAME_CONFIG } from "./config.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("hud-score");
const stabilityEl = document.getElementById("hud-stability");

const state = {
  running: true,
  paused: false,
  score: GAME_CONFIG.gameplay.initialScore,
  stability: GAME_CONFIG.gameplay.initialStability,
  alembicAngle: 0,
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
  });

  window.addEventListener("keyup", (event) => {
    state.keys.delete(event.key.toLowerCase());
  });
}

function update(dt) {
  if (state.paused) {
    return;
  }

  state.elapsedTime += dt;

  const rotateLeft = state.keys.has("a") || state.keys.has("arrowleft");
  const rotateRight = state.keys.has("d") || state.keys.has("arrowright");

  if (rotateLeft) {
    state.alembicAngle -= GAME_CONFIG.gameplay.rotationSpeedRad * dt;
  }
  if (rotateRight) {
    state.alembicAngle += GAME_CONFIG.gameplay.rotationSpeedRad * dt;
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

function drawAlembic() {
  const cx = GAME_CONFIG.canvas.width / 2;
  const cy = GAME_CONFIG.canvas.height / 2;
  const radius = GAME_CONFIG.gameplay.alembicRadius;
  const pulse = Math.sin(state.elapsedTime * 3) * 4;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.alembicAngle);

  // Outer containment ring
  ctx.strokeStyle = GAME_CONFIG.colors.alembicRing;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius + pulse, 0, Math.PI * 2);
  ctx.stroke();

  // Inner core
  ctx.strokeStyle = GAME_CONFIG.colors.alembicCore;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Directional nozzle indicator
  ctx.fillStyle = GAME_CONFIG.colors.isotopeVolatile;
  ctx.beginPath();
  ctx.moveTo(radius + 14, 0);
  ctx.lineTo(radius - 4, -8);
  ctx.lineTo(radius - 4, 8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawOverlay() {
  if (!state.paused) {
    return;
  }

  const { width, height } = GAME_CONFIG.canvas;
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
  drawAlembic();
  drawOverlay();

  scoreEl.textContent = String(state.score).padStart(6, "0");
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
