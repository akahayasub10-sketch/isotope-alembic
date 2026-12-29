import { GAME_CONFIG } from "./config.js";
import { drawIsotopeSprite, drawVaporSprite, drawDropletSprite } from "./sprites.js";

const ISOTOPE_TYPES = ["stable", "volatile", "critical"];

export class AlembicMachine {
  constructor() {
    this.layout = GAME_CONFIG.alembicLayout;
    this.pathways = GAME_CONFIG.pathways.map((p) => ({ ...p }));
    this.rings = GAME_CONFIG.alembicLayout.cyclotronRings.map((r) => ({ ...r }));
    this.units = GAME_CONFIG.alembicLayout.alembicUnits.map((u) => ({ ...u }));
    this.activeUnitIndex = 0;
    this.isotopes = [];
    this.elixirDrops = [];
    this.hazardTrails = [];
    this.effects = [];
    this.spawnTimer = 0;
    this.temperature = GAME_CONFIG.gameplay.initialTemp;
    this.purity = GAME_CONFIG.gameplay.initialPurity;
    this.levelIndex = 0;
    this.dropsCollected = 0;
    this.combo = 0;
    this.pureCombo = 0;
    this.maxCombo = 0;
    this.multiUnitChain = 0;
    this.lastUnitIndex = -1;
    this.timeSinceLastProcess = 99;
    this.overheatEventTimer = 0;
    this.coolingUsesLeft = GAME_CONFIG.gameplay.maxCoolingUses;
    this.coolingCooldownTimer = 0;
    this.totalSurvivalTime = 0;
  }

  activateCooling() {
    if (this.coolingUsesLeft <= 0 || this.coolingCooldownTimer > 0) {
      return false;
    }
    this.coolingUsesLeft -= 1;
    this.coolingCooldownTimer = GAME_CONFIG.gameplay.coolingCooldown;
    this.temperature = Math.max(20, this.temperature - GAME_CONFIG.gameplay.coolingAmount);
    this.overheatEventTimer = 0;
    const { flask } = this.layout;
    this.spawnBurst(flask.x, flask.y, GAME_CONFIG.colors.isotopeStable, 16);
    return true;
  }

  switchUnit(index = null) {
    if (index !== null && index >= 0 && index < this.units.length) {
      this.activeUnitIndex = index;
    } else {
      this.activeUnitIndex = (this.activeUnitIndex + 1) % this.units.length;
    }
  }

  getActiveUnit() {
    return this.units[this.activeUnitIndex];
  }

  getComboMultiplier() {
    return 1 + Math.floor(this.combo / 3) * 0.5;
  }

  getCurrentLevel() {
    return GAME_CONFIG.levels[this.levelIndex] || GAME_CONFIG.levels[GAME_CONFIG.levels.length - 1];
  }

  setLevel(index) {
    this.levelIndex = Math.min(index, GAME_CONFIG.levels.length - 1);
    this.dropsCollected = 0;
    this.isotopes = [];
    this.elixirDrops = [];
    this.hazardTrails = [];
    this.spawnTimer = 0;
    this.coolingUsesLeft = GAME_CONFIG.gameplay.maxCoolingUses;
    this.coolingCooldownTimer = 0;

    const currentLevel = this.getCurrentLevel();
    if (currentLevel.masterArena) {
      this.units = [
        { id: 0, label: "UNIT 1", x: 450, y: 245, angle: -0.35 },
        { id: 1, label: "UNIT 2", x: 450, y: 305, angle: 0 },
        { id: 2, label: "UNIT 3", x: 450, y: 365, angle: 0.35 },
      ];
      this.rings = [
        ...GAME_CONFIG.alembicLayout.cyclotronRings.map((r) => ({ ...r })),
        { radius: 265, thickness: 6, rotSpeed: 0.45, angle: 0.5, gapSize: 0.52, gateCount: 3, color: "#ffb84d" },
      ];
    } else {
      this.units = GAME_CONFIG.alembicLayout.alembicUnits.map((u) => ({ ...u }));
      this.rings = GAME_CONFIG.alembicLayout.cyclotronRings.map((r) => ({ ...r }));
    }
    this.activeUnitIndex = Math.min(this.activeUnitIndex, this.units.length - 1);

    for (const path of this.pathways) {
      path.x = path.baseX;
      path.y = path.baseY;
    }
  }

  rotateValve(deltaAngle) {
    this.getActiveUnit().angle += deltaAngle;
  }

  aimAt(targetX, targetY) {
    const unit = this.getActiveUnit();
    unit.angle = Math.atan2(targetY - unit.y, targetX - unit.x);
  }

  spawnIsotope() {
    if (this.isotopes.length >= GAME_CONFIG.gameplay.maxActiveIsotopes) {
      return;
    }

    const level = this.getCurrentLevel();
    const allowed = level.allowedTypes;
    const streams = this.layout.streams;
    const batchCount = level.level >= 2 && Math.random() < 0.4 ? 2 : 1;

    for (let i = 0; i < batchCount; i++) {
      if (this.isotopes.length >= GAME_CONFIG.gameplay.maxActiveIsotopes) {
        break;
      }
      const type = allowed[Math.floor(Math.random() * allowed.length)];
      const stream = streams[Math.floor(Math.random() * streams.length)];
      const unitIndex = stream.offsetY < 0 ? 0 : stream.offsetY > 0 ? 1 : Math.floor(Math.random() * this.units.length);
      const { flask } = this.layout;

      this.isotopes.push({
        type,
        stream,
        unitIndex,
        stage: "flask", // "flask" -> "guided" -> "done"
        progress: 0,
        x: flask.x + (Math.random() - 0.5) * 20,
        y: flask.y + 16,
        vx: 0,
        vy: 0,
        radius: 9,
        concentration: 1.0,
        decayRate: GAME_CONFIG.gameplay.vaporDecayRates[type] || 0.1,
        phase: Math.random() * Math.PI * 2,
        trail: [],
      });
    }
  }

  spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const speed = 50 + Math.random() * 90;
      this.effects.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45,
        maxLife: 0.45,
        color,
        radius: 3 + Math.random() * 2,
      });
    }
  }

  update(dt) {
    const events = { scoreDelta: 0, stabilityDelta: 0, timeDelta: 0 };
    const currentLevel = this.getCurrentLevel();
    this.timeSinceLastProcess += dt;
    this.overheatEventTimer = Math.max(0, this.overheatEventTimer - dt);
    this.coolingCooldownTimer = Math.max(0, this.coolingCooldownTimer - dt);
    this.totalSurvivalTime += dt;

    // Rotate cyclotron containment rings
    for (const ring of this.rings) {
      ring.angle += ring.rotSpeed * dt;
    }

    // Move condensation units horizontally and vertically when enabled for the level
    if (currentLevel.movingTargets) {
      for (const path of this.pathways) {
        path.phase += dt;
        path.x = path.baseX + Math.sin(path.phase * path.speedX) * path.moveX;
        path.y = path.baseY + Math.cos(path.phase * path.speedY) * path.moveY;
      }
    }

    this.spawnTimer += dt;
    if (this.spawnTimer >= this.getCurrentLevel().spawnInterval) {
      this.spawnTimer = 0;
      this.spawnIsotope();
    }

    for (const iso of this.isotopes) {
      iso.phase += dt * 4;
      iso.trail.push({ x: iso.x, y: iso.y });
      if (iso.trail.length > 8) {
        iso.trail.shift();
      }
      if (currentLevel.enableTrails && iso.stage === "guided" && Math.random() < 0.22) {
        const clusterCount = currentLevel.level >= 3 ? 2 : 1;
        for (let c = 0; c < clusterCount; c++) {
          const life = 1.4 + Math.random() * 2.0;
          const speed = 28 + Math.random() * 34;
          const dir = Math.random() * Math.PI * 2;
          this.hazardTrails.push({
            x: iso.x + (Math.random() - 0.5) * 14,
            y: iso.y + (Math.random() - 0.5) * 14,
            vx: Math.cos(dir) * speed,
            vy: Math.sin(dir) * speed,
            turnRate: (Math.random() - 0.5) * 3.0,
            decayRate: 0.75 + Math.random() * 0.65,
            radius: 10 + Math.random() * 5,
            life,
            maxLife: life,
          });
        }
      }
      this.updateIsotope(iso, dt, events);
    }

    for (const trail of this.hazardTrails) {
      // Curve trail movement direction over time
      const cos = Math.cos(trail.turnRate * dt);
      const sin = Math.sin(trail.turnRate * dt);
      const nvx = trail.vx * cos - trail.vy * sin;
      const nvy = trail.vx * sin + trail.vy * cos;
      trail.vx = nvx;
      trail.vy = nvy;

      trail.x += trail.vx * dt;
      trail.y += trail.vy * dt;
      trail.life -= trail.decayRate * dt;
    }

    for (const fx of this.effects) {
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.life -= dt;
    }

    // Update collectible elixir drops falling from condensation pathways
    for (const drop of this.elixirDrops) {
      drop.vy += 260 * dt;
      drop.y += drop.vy * dt;
      if (drop.y >= drop.targetY) {
        drop.collected = true;
        this.dropsCollected += 1;
        const tempBonus = this.isOptimalTemp() ? 1.5 : 1.0;
        const purityMultiplier = Math.max(0.5, 1 + (this.purity - 50) / 50);
        const highPurityBonus = this.purity >= 90 ? 1.25 : 1.0;
        const comboMultiplier = this.getComboMultiplier();
        events.scoreDelta += Math.round(
          GAME_CONFIG.gameplay.scorePerMatch * tempBonus * purityMultiplier * highPurityBonus * comboMultiplier
        );
        this.spawnBurst(drop.x, drop.targetY, drop.color, 8);
      }
    }

    // Gentle flask temperature drift toward ambient/heat balance
    this.temperature = Math.max(20, Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature - 1.5 * dt));

    this.isotopes = this.isotopes.filter((iso) => iso.stage !== "done");
    this.elixirDrops = this.elixirDrops.filter((drop) => !drop.collected);
    this.hazardTrails = this.hazardTrails.filter((t) => t.life > 0);
    this.effects = this.effects.filter((fx) => fx.life > 0);

    return events;
  }

  isOptimalTemp() {
    const { optimalTempMin, optimalTempMax } = GAME_CONFIG.gameplay;
    return this.temperature >= optimalTempMin && this.temperature <= optimalTempMax;
  }

  updateIsotope(iso, dt, events) {
    const { flask, vaporChamber } = this.layout;
    const chamberCx = vaporChamber.x;
    const chamberCy = vaporChamber.y + vaporChamber.height * 0.5;

    iso.concentration = Math.max(0, iso.concentration - iso.decayRate * dt);
    if (iso.concentration <= GAME_CONFIG.gameplay.minVaporConcentration) {
      iso.stage = "done";
      this.combo = 0;
      events.stabilityDelta -= 3;
      this.spawnBurst(iso.x, iso.y, GAME_CONFIG.colors.textMuted, 5);
      return;
    }

    if (iso.stage === "flask") {
      iso.progress += 0.45 * dt;
      const t = Math.min(iso.progress, 1);
      const unit = this.units[iso.unitIndex] || this.getActiveUnit();
      const wave = Math.sin(iso.phase * iso.stream.waveFreq) * iso.stream.waveAmp;

      iso.x = flask.x + (unit.x - flask.x) * t + wave;
      iso.y = flask.y + 16 + (unit.y - (flask.y + 16)) * t;

      if (t >= 1) {
        iso.stage = "guided";
        const speed = this.getCurrentLevel().particleSpeed;
        iso.vx = Math.cos(unit.angle) * speed;
        iso.vy = Math.sin(unit.angle) * speed;
        iso.alignmentAccuracy = this.computeAlignmentAccuracy(unit, iso.type);
        this.spawnBurst(iso.x, iso.y, GAME_CONFIG.colors.alembicCore, 6);
      }
    } else if (iso.stage === "guided") {
      iso.x += iso.vx * dt;
      iso.y += iso.vy * dt;

      // Soft separation between simultaneous guided particles
      for (const other of this.isotopes) {
        if (other === iso || other.stage !== "guided") {
          continue;
        }
        const dx = iso.x - other.x;
        const dy = iso.y - other.y;
        const dist = Math.hypot(dx, dy);
        const minDist = iso.radius + other.radius + 4;
        if (dist > 0 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          iso.x += (dx / dist) * push;
          iso.y += (dy / dist) * push;
        }
      }

      // Check temperature-sensitive zones
      if (this.getCurrentLevel().enableThermalZones) {
        for (const zone of this.layout.thermalZones) {
          if (Math.hypot(iso.x - zone.x, iso.y - zone.y) <= zone.radius + iso.radius) {
            this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 18 * dt);
          }
        }
      }

      // Check collision with cyclotron containment ring boundaries
      const rdx = iso.x - chamberCx;
      const rdy = iso.y - chamberCy;
      const rDist = Math.hypot(rdx, rdy);
      const rAngle = Math.atan2(rdy, rdx);

      for (const ring of this.rings) {
        if (Math.abs(rDist - ring.radius) <= iso.radius + ring.thickness * 0.5) {
          if (!this.isInsideRingGate(rAngle, ring)) {
            iso.stage = "done";
            this.combo = 0;
            this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 7);
            events.stabilityDelta -= Math.floor(GAME_CONFIG.gameplay.stabilityPenalty * 0.5);
            this.spawnBurst(iso.x, iso.y, ring.color, 10);
            return;
          }
        }
      }

      // Check collision with decaying hazard trails
      for (const trail of this.hazardTrails) {
        if (trail.life > trail.maxLife * 0.8) {
          continue; // brief grace period right after emission
        }
        const tdx = iso.x - trail.x;
        const tdy = iso.y - trail.y;
        if (Math.hypot(tdx, tdy) <= iso.radius + trail.radius) {
          iso.stage = "done";
          this.combo = 0;
          this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 10);
          events.stabilityDelta -= Math.floor(GAME_CONFIG.gameplay.stabilityPenalty * 0.6);
          this.spawnBurst(iso.x, iso.y, GAME_CONFIG.colors.isotopeCritical, 10);
          return;
        }
      }

      // Check collision with condensation pathways
      for (const path of this.pathways) {
        const dx = iso.x - path.x;
        const dy = iso.y - path.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= path.radius + iso.radius) {
          iso.stage = "done";
          const isRapidProcess = this.timeSinceLastProcess < 0.75;
          this.timeSinceLastProcess = 0;

          if (iso.type === path.id) {
            this.combo += 1;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            if (this.lastUnitIndex !== -1 && this.lastUnitIndex !== iso.unitIndex) {
              this.multiUnitChain += 1;
              events.scoreDelta += 50 * this.multiUnitChain;
              events.timeDelta += 1;
            } else {
              this.multiUnitChain = 0;
            }
            this.lastUnitIndex = iso.unitIndex;
            events.timeDelta += GAME_CONFIG.gameplay.cleanPassTimeBonus;
            const accuracy = iso.alignmentAccuracy ?? 1;
            if (accuracy >= 0.85) {
              events.scoreDelta += 50;
              this.purity = Math.min(100, this.purity + 3);
            } else if (accuracy < 0.5) {
              this.purity = Math.max(10, this.purity - 4);
              this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 3);
            } else {
              this.purity = Math.min(100, this.purity + 2);
            }

            if (this.purity >= 85 && accuracy >= 0.75) {
              this.pureCombo += 1;
              if (this.pureCombo >= 3) {
                events.scoreDelta += 75 * this.pureCombo;
                events.timeDelta += 1.5;
              }
            } else {
              this.pureCombo = 0;
            }
            const heatGain = isRapidProcess ? 10 : 4;
            if (isRapidProcess) {
              this.overheatEventTimer = 1.0;
            }
            this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + heatGain);
            this.elixirDrops.push({
              x: path.x,
              y: path.y + path.radius,
              vy: 40,
              targetY: GAME_CONFIG.canvas.height - 36,
              color: path.color,
              collected: false,
            });
            this.spawnBurst(path.x, path.y, path.color, 14);
          } else {
            this.combo = 0;
            this.pureCombo = 0;
            this.multiUnitChain = 0;
            this.overheatEventTimer = 1.2;
            this.purity = Math.max(10, this.purity - 12);
            this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 12);
            events.stabilityDelta -= GAME_CONFIG.gameplay.stabilityPenalty;
            this.spawnBurst(path.x, path.y, GAME_CONFIG.colors.isotopeCritical, 12);
          }
          return;
        }
      }

      // Out of bounds check
      const { width, height } = GAME_CONFIG.canvas;
      if (iso.x < -20 || iso.x > width + 20 || iso.y < -20 || iso.y > height + 20) {
        iso.stage = "done";
        this.combo = 0;
        this.temperature = Math.min(GAME_CONFIG.gameplay.maxTemp, this.temperature + 8);
        events.stabilityDelta -= Math.floor(GAME_CONFIG.gameplay.stabilityPenalty / 2);
      }
    }
  }

  computeAlignmentAccuracy(unit, type) {
    const targetPath = this.pathways.find((p) => p.id === type);
    if (!targetPath) {
      return 1;
    }
    const idealAngle = Math.atan2(targetPath.y - unit.y, targetPath.x - unit.x);
    let diff = Math.abs(unit.angle - idealAngle) % (Math.PI * 2);
    if (diff > Math.PI) {
      diff = Math.PI * 2 - diff;
    }
    return Math.max(0, 1 - diff / (Math.PI * 0.5));
  }

  isInsideRingGate(angle, ring) {
    const sector = (Math.PI * 2) / ring.gateCount;
    const norm = ((angle - ring.angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const inSector = norm % sector;
    return inSector <= ring.gapSize;
  }

  draw(ctx, elapsedTime) {
    this.drawFlask(ctx, elapsedTime);
    this.drawThermalZones(ctx, elapsedTime);
    this.drawCyclotronRings(ctx);
    this.drawHazardTrails(ctx, elapsedTime);
    this.drawVaporChamber(ctx);
    this.drawPathways(ctx);
    this.drawElixirDrops(ctx);
    this.drawEffects(ctx);
    this.drawIsotopes(ctx);
  }

  drawThermalZones(ctx, elapsedTime) {
    if (!this.getCurrentLevel().enableThermalZones) {
      return;
    }
    const pulse = 0.22 + Math.abs(Math.sin(elapsedTime * 5)) * 0.16;
    for (const zone of this.layout.thermalZones) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 77, 109, ${pulse})`;
      ctx.strokeStyle = GAME_CONFIG.colors.isotopeCritical;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawCyclotronRings(ctx) {
    const { vaporChamber } = this.layout;
    const cx = vaporChamber.x;
    const cy = vaporChamber.y + vaporChamber.height * 0.5;

    for (const ring of this.rings) {
      const sector = (Math.PI * 2) / ring.gateCount;
      ctx.save();
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.thickness;
      ctx.lineCap = "round";

      for (let i = 0; i < ring.gateCount; i++) {
        const start = ring.angle + i * sector + ring.gapSize;
        const end = ring.angle + (i + 1) * sector;
        ctx.beginPath();
        ctx.arc(cx, cy, ring.radius, start, end);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawHazardTrails(ctx, elapsedTime) {
    const pulse = 0.65 + Math.sin(elapsedTime * 10) * 0.35;
    for (const trail of this.hazardTrails) {
      const alpha = Math.max(0, (trail.life / trail.maxLife) * 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = GAME_CONFIG.colors.isotopeCritical;
      ctx.beginPath();
      ctx.arc(trail.x, trail.y, trail.radius, 0, Math.PI * 2);
      ctx.fill();

      // Visual warning ring on active blocking trails
      ctx.globalAlpha = alpha * pulse;
      ctx.strokeStyle = GAME_CONFIG.colors.isotopeVolatile;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(trail.x, trail.y, trail.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawElixirDrops(ctx) {
    for (const drop of this.elixirDrops) {
      drawDropletSprite(ctx, drop.x, drop.y, 10, drop.color);
    }
  }

  drawFlask(ctx, elapsedTime) {
    const { flask } = this.layout;
    const { glassStroke, glassFill, flaskLiquid } = GAME_CONFIG.colors;

    ctx.save();
    ctx.fillStyle = flaskLiquid;
    ctx.beginPath();
    ctx.arc(flask.x, flask.y, flask.radius - 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = glassStroke;
    ctx.fillStyle = glassFill;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(flask.x, flask.y, flask.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

    const glowPulse = 0.25 + Math.sin(elapsedTime * 5) * 0.08;
    ctx.fillStyle = `rgba(255, 184, 77, ${glowPulse})`;
    ctx.beginPath();
    ctx.ellipse(flask.x, flask.y + flask.radius + 14, 48, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawVaporChamber(ctx) {
    const { vaporChamber } = this.layout;
    const { glassStroke, glassFill, alembicCore, isotopeVolatile } = GAME_CONFIG.colors;
    const cx = vaporChamber.x;
    const cy = vaporChamber.y + vaporChamber.height * 0.5;

    ctx.save();
    ctx.strokeStyle = glassStroke;
    ctx.fillStyle = glassFill;
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.roundRect(
      vaporChamber.x - vaporChamber.width / 2,
      vaporChamber.y,
      vaporChamber.width,
      vaporChamber.height,
      24
    );
    ctx.fill();
    ctx.stroke();

    // Render each alembic processing unit
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      const isActive = i === this.activeUnitIndex;

      ctx.save();
      ctx.translate(unit.x, unit.y);
      ctx.rotate(unit.angle);

      ctx.strokeStyle = isActive ? alembicCore : GAME_CONFIG.colors.alembicRing;
      ctx.lineWidth = isActive ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();

      if (isActive) {
        ctx.strokeStyle = "rgba(41, 240, 181, 0.35)";
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(130, 0);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = isActive ? isotopeVolatile : GAME_CONFIG.colors.textMuted;
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(16, -7);
      ctx.lineTo(16, 7);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  drawPathways(ctx) {
    for (const path of this.pathways) {
      ctx.save();
      ctx.strokeStyle = path.color;
      ctx.fillStyle = "rgba(10, 16, 28, 0.75)";
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.arc(path.x, path.y, path.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = path.color;
      ctx.font = "bold 11px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillText(path.label, path.x, path.y + path.radius + 16);
      ctx.restore();
    }
  }

  drawEffects(ctx) {
    for (const fx of this.effects) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, fx.life / fx.maxLife);
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawIsotopes(ctx) {
    for (const iso of this.isotopes) {
      // Draw vapor trail
      for (let i = 0; i < iso.trail.length; i++) {
        const pt = iso.trail[i];
        const alpha = ((i + 1) / iso.trail.length) * 0.25;
        drawVaporSprite(ctx, pt.x, pt.y, iso.radius * 0.9, alpha);
      }

      const scaledRadius = Math.max(4, iso.radius * (0.5 + 0.5 * iso.concentration));
      if (iso.stage === "guided") {
        drawDropletSprite(ctx, iso.x, iso.y, scaledRadius, GAME_CONFIG.colors[`isotope${iso.type[0].toUpperCase()}${iso.type.slice(1)}`]);
      } else {
        drawIsotopeSprite(ctx, iso.x, iso.y, scaledRadius, iso.type, iso.phase);
      }
    }
  }
}
