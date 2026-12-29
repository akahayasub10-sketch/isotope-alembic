import { GAME_CONFIG } from "./config.js";
import { drawIsotopeSprite, drawVaporSprite, drawDropletSprite } from "./sprites.js";

const ISOTOPE_TYPES = ["stable", "volatile", "critical"];

export class AlembicMachine {
  constructor() {
    this.layout = GAME_CONFIG.alembicLayout;
    this.isotopes = [];
    this.spawnTimer = 0;
    this.valveAngle = 0;
  }

  rotateValve(deltaAngle) {
    this.valveAngle += deltaAngle;
  }

  spawnIsotope() {
    if (this.isotopes.length >= GAME_CONFIG.gameplay.maxActiveIsotopes) {
      return;
    }

    const type = ISOTOPE_TYPES[Math.floor(Math.random() * ISOTOPE_TYPES.length)];
    const { flask } = this.layout;

    this.isotopes.push({
      type,
      stage: "flask", // "flask" -> "vapor" -> "condenser" -> "done"
      progress: 0,
      speed: 0.28 + Math.random() * 0.14,
      x: flask.x + (Math.random() - 0.5) * 32,
      y: flask.y + 16,
      radius: 8,
      phase: Math.random() * Math.PI * 2,
    });
  }

  update(dt) {
    this.spawnTimer += dt;
    if (this.spawnTimer >= GAME_CONFIG.gameplay.isotopeSpawnInterval) {
      this.spawnTimer = 0;
      this.spawnIsotope();
    }

    for (const iso of this.isotopes) {
      iso.phase += dt * 4;
      iso.progress += iso.speed * dt;
      this.updateIsotopePosition(iso);
    }

    this.isotopes = this.isotopes.filter((iso) => iso.stage !== "done");
  }

  updateIsotopePosition(iso) {
    const { flask, vaporChamber, condensationOutlet } = this.layout;

    if (iso.stage === "flask") {
      // Rise from flask base up into the vapor chamber
      const startY = flask.y + 16;
      const targetY = vaporChamber.y + vaporChamber.height * 0.5;
      const startX = flask.x;
      const targetX = vaporChamber.x - vaporChamber.width * 0.25;

      const t = Math.min(iso.progress, 1);
      iso.x = startX + (targetX - startX) * t + Math.sin(iso.phase) * 6;
      iso.y = startY + (targetY - startY) * t;

      if (iso.progress >= 1) {
        iso.stage = "vapor";
        iso.progress = 0;
      }
    } else if (iso.stage === "vapor") {
      // Drift across the vapor chamber toward the condenser inlet
      const startX = vaporChamber.x - vaporChamber.width * 0.25;
      const endX = condensationOutlet.startX;
      const baseY = vaporChamber.y + vaporChamber.height * 0.35;

      const t = Math.min(iso.progress, 1);
      iso.x = startX + (endX - startX) * t;
      iso.y = baseY + Math.sin(iso.phase * 0.8) * 18;

      if (iso.progress >= 1) {
        iso.stage = "condenser";
        iso.progress = 0;
      }
    } else if (iso.stage === "condenser") {
      // Travel down the angled condensation outlet to the collector
      const t = Math.min(iso.progress, 1);
      iso.x = condensationOutlet.startX + (condensationOutlet.endX - condensationOutlet.startX) * t;
      iso.y = condensationOutlet.startY + (condensationOutlet.endY - condensationOutlet.startY) * t;

      if (iso.progress >= 1) {
        iso.stage = "done";
      }
    }
  }

  draw(ctx, elapsedTime) {
    this.drawFlask(ctx, elapsedTime);
    this.drawVaporChamber(ctx);
    this.drawCondensationOutlet(ctx);
    this.drawIsotopes(ctx);
  }

  drawFlask(ctx, elapsedTime) {
    const { flask } = this.layout;
    const { glassStroke, glassFill, flaskLiquid } = GAME_CONFIG.colors;

    ctx.save();

    // Liquid inside flask
    ctx.fillStyle = flaskLiquid;
    ctx.beginPath();
    ctx.arc(flask.x, flask.y, flask.radius - 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.closePath();
    ctx.fill();

    // Flask body
    ctx.strokeStyle = glassStroke;
    ctx.fillStyle = glassFill;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(flask.x, flask.y, flask.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flask neck connecting upward
    ctx.fillRect(
      flask.x - flask.neckWidth / 2,
      flask.y - flask.radius - flask.neckHeight + 8,
      flask.neckWidth,
      flask.neckHeight
    );
    ctx.strokeRect(
      flask.x - flask.neckWidth / 2,
      flask.y - flask.radius - flask.neckHeight + 8,
      flask.neckWidth,
      flask.neckHeight
    );

    // Subtle burner glow beneath flask
    const glowPulse = 0.25 + Math.sin(elapsedTime * 5) * 0.08;
    ctx.fillStyle = `rgba(255, 184, 77, ${glowPulse})`;
    ctx.beginPath();
    ctx.ellipse(flask.x, flask.y + flask.radius + 14, 48, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawVaporChamber(ctx) {
    const { vaporChamber } = this.layout;
    const { glassStroke, glassFill, alembicCore } = GAME_CONFIG.colors;

    ctx.save();
    ctx.strokeStyle = glassStroke;
    ctx.fillStyle = glassFill;
    ctx.lineWidth = 3;

    const x = vaporChamber.x - vaporChamber.width / 2;
    const y = vaporChamber.y;

    ctx.beginPath();
    ctx.roundRect(x, y, vaporChamber.width, vaporChamber.height, 24);
    ctx.fill();
    ctx.stroke();

    // Rotating control valve on top of the vapor chamber
    ctx.translate(vaporChamber.x, y - 14);
    ctx.rotate(this.valveAngle);
    ctx.strokeStyle = alembicCore;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 18);
    ctx.stroke();

    ctx.restore();
  }

  drawCondensationOutlet(ctx) {
    const { condensationOutlet } = this.layout;
    const { glassStroke, condenserCoil, alembicRing } = GAME_CONFIG.colors;

    ctx.save();

    // Condenser tube
    ctx.strokeStyle = glassStroke;
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(condensationOutlet.startX, condensationOutlet.startY);
    ctx.lineTo(condensationOutlet.endX, condensationOutlet.endY);
    ctx.stroke();

    // Inner tube hollow
    ctx.strokeStyle = GAME_CONFIG.canvas.backgroundColor;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(condensationOutlet.startX, condensationOutlet.startY);
    ctx.lineTo(condensationOutlet.endX, condensationOutlet.endY);
    ctx.stroke();

    // Cooling coil rings along the condenser
    ctx.strokeStyle = condenserCoil;
    ctx.lineWidth = 2;
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const cx = condensationOutlet.startX + (condensationOutlet.endX - condensationOutlet.startX) * t;
      const cy = condensationOutlet.startY + (condensationOutlet.endY - condensationOutlet.startY) * t;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outlet spout & collector beaker
    ctx.strokeStyle = alembicRing;
    ctx.lineWidth = 3;
    ctx.strokeRect(
      condensationOutlet.collectorX - 28,
      condensationOutlet.collectorY - 36,
      56,
      64
    );

    ctx.restore();
  }

  drawIsotopes(ctx) {
    for (const iso of this.isotopes) {
      if (iso.stage === "vapor") {
        drawVaporSprite(ctx, iso.x, iso.y, iso.radius * 1.6, 0.25);
        drawIsotopeSprite(ctx, iso.x, iso.y, iso.radius, iso.type, iso.phase);
      } else if (iso.stage === "condenser") {
        drawDropletSprite(ctx, iso.x, iso.y, iso.radius);
      } else {
        drawIsotopeSprite(ctx, iso.x, iso.y, iso.radius, iso.type, iso.phase);
      }
    }
  }
}
