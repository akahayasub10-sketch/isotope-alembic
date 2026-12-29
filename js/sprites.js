import { GAME_CONFIG } from "./config.js";

/**
 * Draws a glowing isotope orb sprite at (x, y).
 */
export function drawIsotopeSprite(ctx, x, y, radius, type = "stable", phase = 0) {
  const colorMap = {
    stable: GAME_CONFIG.colors.isotopeStable,
    volatile: GAME_CONFIG.colors.isotopeVolatile,
    critical: GAME_CONFIG.colors.isotopeCritical,
  };
  const color = colorMap[type] || colorMap.stable;
  const pulse = 1 + Math.sin(phase) * 0.12;

  ctx.save();
  ctx.translate(x, y);

  // Outer glow
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.7 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Core orb
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Specular highlight
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(-radius * 0.3, -radius * 0.3, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a rising vapor puff sprite inside the chamber.
 */
export function drawVaporSprite(ctx, x, y, radius, alpha = 0.35) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = GAME_CONFIG.colors.glassStroke;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a condensed droplet sprite exiting the condensation outlet.
 */
export function drawDropletSprite(ctx, x, y, size = 7, color = GAME_CONFIG.colors.alembicCore) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size, size * 0.4, 0, size);
  ctx.quadraticCurveTo(-size, size * 0.4, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
