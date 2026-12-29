export const GAME_CONFIG = {
  canvas: {
    width: 960,
    height: 600,
    backgroundColor: "#050811",
  },
  loop: {
    maxDeltaSeconds: 0.05,
    targetFps: 60,
  },
  colors: {
    grid: "rgba(41, 240, 181, 0.07)",
    alembicCore: "#29f0b5",
    alembicRing: "#1a7a68",
    isotopeStable: "#4deeea",
    isotopeVolatile: "#ffb84d",
    isotopeCritical: "#ff4d6d",
    text: "#e6f1ff",
    textMuted: "#7b8ba8",
  },
  gameplay: {
    initialScore: 0,
    initialStability: 100,
    alembicRadius: 72,
    rotationSpeedRad: 3.2,
  },
};
