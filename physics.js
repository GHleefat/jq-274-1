(function () {
  "use strict";

  const canvas = document.getElementById("simCanvas");
  const ctx = canvas.getContext("2d");
  const dragHint = document.getElementById("dragHint");

  let width = 0;
  let height = 0;
  let dpr = window.devicePixelRatio || 1;

  const balls = [];
  let isPaused = false;
  let animationId = null;

  const config = {
    elasticity: 1.0,
    wallElasticity: 1.0,
    gravityEnabled: false,
    gravity: 0.2,
    createMass: 5,
    createRadius: 20,
    createColor: "#4f9dff",
  };

  const dragState = {
    active: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
  };

  function resizeCanvas() {
    const wrap = canvas.parentElement;
    width = wrap.clientWidth;
    height = wrap.clientHeight;
    dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  class Ball {
    constructor(x, y, vx, vy, mass, radius, color) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.mass = mass;
      this.radius = radius;
      this.color = color;
      this.trail = [];
      this.maxTrail = 12;
    }

    get momentumX() {
      return this.mass * this.vx;
    }

    get momentumY() {
      return this.mass * this.vy;
    }

    get kineticEnergy() {
      return 0.5 * this.mass * (this.vx * this.vx + this.vy * this.vy);
    }

    get speed() {
      return Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    }

    update(dt) {
      if (config.gravityEnabled) {
        this.vy += config.gravity * dt;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > this.maxTrail) {
        this.trail.shift();
      }

      this._handleWallCollision();
    }

    _handleWallCollision() {
      const r = this.radius;
      const e = config.wallElasticity;

      if (this.x - r < 0) {
        this.x = r;
        this.vx = -this.vx * e;
      } else if (this.x + r > width) {
        this.x = width - r;
        this.vx = -this.vx * e;
      }

      if (this.y - r < 0) {
        this.y = r;
        this.vy = -this.vy * e;
      } else if (this.y + r > height) {
        this.y = height - r;
        this.vy = -this.vy * e;
        if (config.gravityEnabled && Math.abs(this.vy) < 0.5) {
          this.vy = 0;
        }
      }
    }

    draw(ctx) {
      if (this.trail.length > 1) {
        ctx.beginPath();
        for (let i = 0; i < this.trail.length; i++) {
          const t = this.trail[i];
          const alpha = (i / this.trail.length) * 0.25;
          if (i === 0) {
            ctx.moveTo(t.x, t.y);
          } else {
            ctx.lineTo(t.x, t.y);
          }
          ctx.strokeStyle = hexToRgba(this.color, alpha);
          ctx.lineWidth = this.radius * 0.4 * (i / this.trail.length);
        }
        ctx.stroke();
      }

      const grad = ctx.createRadialGradient(
        this.x - this.radius * 0.35,
        this.y - this.radius * 0.35,
        this.radius * 0.1,
        this.x,
        this.y,
        this.radius,
      );
      grad.addColorStop(0, lightenColor(this.color, 0.4));
      grad.addColorStop(0.6, this.color);
      grad.addColorStop(1, darkenColor(this.color, 0.4));

      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = hexToRgba(this.color, 0.8);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const speed = this.speed;
      if (speed > 0.5) {
        const arrowLen = Math.min(speed * 1.2, this.radius * 1.8);
        const angle = Math.atan2(this.vy, this.vx);
        const startX = this.x + Math.cos(angle) * this.radius * 0.6;
        const startY = this.y + Math.sin(angle) * this.radius * 0.6;
        const endX = this.x + Math.cos(angle) * (this.radius * 0.6 + arrowLen);
        const endY = this.y + Math.sin(angle) * (this.radius * 0.6 + arrowLen);

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.stroke();

        const headLen = 6;
        const headAngle = Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(
          endX - headLen * Math.cos(angle - headAngle),
          endY - headLen * Math.sin(angle - headAngle),
        );
        ctx.lineTo(
          endX - headLen * Math.cos(angle + headAngle),
          endY - headLen * Math.sin(angle + headAngle),
        );
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.fill();
      }

      if (this.radius > 18) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.font = '11px "SF Mono", Menlo, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.mass.toFixed(1), this.x, this.y);
      }
    }
  }

  function resolveBallCollision(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = a.radius + b.radius;

    if (dist >= minDist || dist === 0) return;

    const nx = dx / dist;
    const ny = dy / dist;

    const overlap = minDist - dist;
    const totalMass = a.mass + b.mass;
    a.x -= nx * overlap * (b.mass / totalMass);
    a.y -= ny * overlap * (b.mass / totalMass);
    b.x += nx * overlap * (a.mass / totalMass);
    b.y += ny * overlap * (a.mass / totalMass);

    const tx = -ny;
    const ty = nx;

    const v1n = a.vx * nx + a.vy * ny;
    const v1t = a.vx * tx + a.vy * ty;
    const v2n = b.vx * nx + b.vy * ny;
    const v2t = b.vx * tx + b.vy * ty;

    if (v1n - v2n < 0) return;

    const before = {
      m1: a.mass,
      m2: b.mass,
      p1x: a.momentumX,
      p1y: a.momentumY,
      p2x: b.momentumX,
      p2y: b.momentumY,
      ke1: a.kineticEnergy,
      ke2: b.kineticEnergy,
    };
    before.totalP = Math.sqrt(
      Math.pow(before.p1x + before.p2x, 2) +
        Math.pow(before.p1y + before.p2y, 2),
    );
    before.totalKE = before.ke1 + before.ke2;

    const e = config.elasticity;
    const m1 = a.mass;
    const m2 = b.mass;

    const relativeVn = v1n - v2n;
    const impulse = (-(1 + e) * relativeVn) / (1 / m1 + 1 / m2);

    const v1nFinal = v1n + impulse / m1;
    const v2nFinal = v2n - impulse / m2;

    a.vx = v1nFinal * nx + v1t * tx;
    a.vy = v1nFinal * ny + v1t * ty;
    b.vx = v2nFinal * nx + v2t * tx;
    b.vy = v2nFinal * ny + v2t * ty;

    logCollision(a, b, before, e);
  }

  function logCollision(a, b, before, e) {
    const after = {
      p1x: a.momentumX,
      p1y: a.momentumY,
      p2x: b.momentumX,
      p2y: b.momentumY,
      ke1: a.kineticEnergy,
      ke2: b.kineticEnergy,
    };
    after.totalP = Math.sqrt(
      Math.pow(after.p1x + after.p2x, 2) + Math.pow(after.p1y + after.p2y, 2),
    );
    after.totalKE = after.ke1 + after.ke2;

    const deltaP = after.totalP - before.totalP;
    const deltaKE = after.totalKE - before.totalKE;
    const deltaPE_pct =
      before.totalP === 0 ? 0 : (deltaP / before.totalP) * 100;
    const deltaKE_pct =
      before.totalKE === 0 ? 0 : (deltaKE / before.totalKE) * 100;

    const keConserved = Math.abs(deltaKE_pct) < 0.5;
    const pConserved = Math.abs(deltaPE_pct) < 1.0;

    const logContainer = document.getElementById("collisionLog");
    if (!logContainer) return;

    const empty = logContainer.querySelector(".log-empty");
    if (empty) empty.remove();

    const id = ++window.__collisionId || (window.__collisionId = 1);
    const entry = document.createElement("div");
    entry.className = "log-entry " + (keConserved ? "conserved" : "loss");

    const statusBadge = keConserved
      ? '<span class="badge">KE 守恒</span>'
      : `<span class="badge">KE ${deltaKE_pct >= 0 ? "+" : ""}${deltaKE_pct.toFixed(1)}%</span>`;

    entry.innerHTML = `
      <div class="log-title">
        <span>碰撞 #${id} · e=${e.toFixed(2)} · m₁=${before.m1} m₂=${before.m2}</span>
        ${statusBadge}
      </div>
      <div class="log-row">
        <span>总动量 P 前/后:</span>
        <span class="val">${before.totalP.toFixed(2)} → ${after.totalP.toFixed(2)}</span>
      </div>
      <div class="log-row">
        <span>ΔP:</span>
        <span class="val ${Math.abs(deltaPE_pct) < 1 ? "delta-pos" : "delta-neg"}">
          ${deltaP >= 0 ? "+" : ""}${deltaP.toFixed(3)} (${deltaPE_pct >= 0 ? "+" : ""}${deltaPE_pct.toFixed(2)}%)
        </span>
      </div>
      <div class="log-row">
        <span>总动能 KE 前/后:</span>
        <span class="val">${before.totalKE.toFixed(2)} → ${after.totalKE.toFixed(2)}</span>
      </div>
      <div class="log-row">
        <span>ΔKE:</span>
        <span class="val ${keConserved ? "delta-pos" : "delta-neg"}">
          ${deltaKE >= 0 ? "+" : ""}${deltaKE.toFixed(3)} (${deltaKE_pct >= 0 ? "+" : ""}${deltaKE_pct.toFixed(2)}%)
        </span>
      </div>
    `;

    logContainer.insertBefore(entry, logContainer.firstChild);

    while (logContainer.children.length > 8) {
      logContainer.removeChild(logContainer.lastChild);
    }
  }

  function detectCollisions() {
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        resolveBallCollision(balls[i], balls[j]);
      }
    }
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(79, 157, 255, 0.06)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x <= width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(79, 157, 255, 0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, width - 2, height - 2);
  }

  function drawDragIndicator() {
    if (!dragState.active) return;

    const { startX, startY, currentX, currentY } = dragState;
    const dx = currentX - startX;
    const dy = currentY - startY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    ctx.beginPath();
    ctx.arc(startX, startY, config.createRadius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(config.createColor, 0.35);
    ctx.fill();
    ctx.strokeStyle = config.createColor;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (dist > 3) {
      const angle = Math.atan2(dy, dx);
      const len = Math.min(dist, 250);
      const endX = startX + Math.cos(angle) * len;
      const endY = startY + Math.sin(angle) * len;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, "rgba(79, 157, 255, 0.3)");
      grad.addColorStop(1, "rgba(34, 197, 94, 0.9)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.stroke();

      const headLen = 12;
      const headAngle = Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(
        endX - headLen * Math.cos(angle - headAngle),
        endY - headLen * Math.sin(angle - headAngle),
      );
      ctx.lineTo(
        endX - headLen * Math.cos(angle + headAngle),
        endY - headLen * Math.sin(angle + headAngle),
      );
      ctx.closePath();
      ctx.fillStyle = "rgba(34, 197, 94, 0.9)";
      ctx.fill();

      const speed = (dist / 10).toFixed(1);
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.font = '12px "SF Mono", Menlo, monospace';
      ctx.textAlign = "center";
      const labelY = Math.min(startY, endY) - 14;
      ctx.fillText(`v = ${speed}`, (startX + endX) / 2, labelY);
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    drawGrid();

    for (const ball of balls) {
      ball.draw(ctx);
    }

    drawDragIndicator();

    if (isPaused) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.6)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 36px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("⏸ 已暂停", width / 2, height / 2);
      ctx.font = "14px sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText('点击"继续"恢复模拟', width / 2, height / 2 + 36);
    }
  }

  function update(dt) {
    if (isPaused) return;
    for (const ball of balls) {
      ball.update(dt);
    }
    detectCollisions();
  }

  function updateStats() {
    let totalKE = 0;
    let totalPX = 0;
    let totalPY = 0;

    for (const ball of balls) {
      totalKE += ball.kineticEnergy;
      totalPX += ball.momentumX;
      totalPY += ball.momentumY;
    }

    const totalP = Math.sqrt(totalPX * totalPX + totalPY * totalPY);

    document.getElementById("ballCount").textContent = balls.length;
    document.getElementById("totalKE").textContent = totalKE.toFixed(2);
    document.getElementById("totalPX").textContent = totalPX.toFixed(2);
    document.getElementById("totalPY").textContent = totalPY.toFixed(2);
    document.getElementById("totalP").textContent = totalP.toFixed(2);
  }

  function loop() {
    update(1);
    render();
    updateStats();
    animationId = requestAnimationFrame(loop);
  }

  function addBall(x, y, vx, vy, mass, radius, color) {
    const r = radius;
    const clampedX = Math.max(r, Math.min(width - r, x));
    const clampedY = Math.max(r, Math.min(height - r, y));
    balls.push(new Ball(clampedX, clampedY, vx, vy, mass, radius, color));
  }

  function addRandomBall() {
    const colors = [
      "#4f9dff",
      "#a78bfa",
      "#f472b6",
      "#fb923c",
      "#22c55e",
      "#eab308",
      "#ef4444",
      "#06b6d4",
    ];
    const mass = 2 + Math.random() * 15;
    const radius = 12 + Math.random() * 28;
    const color = colors[Math.floor(Math.random() * colors.length)];
    const x = radius + Math.random() * (width - radius * 2);
    const y = radius + Math.random() * (height - radius * 2);
    const vx = (Math.random() - 0.5) * 8;
    const vy = (Math.random() - 0.5) * 8;
    addBall(x, y, vx, vy, mass, radius, color);
  }

  function setElasticityUI(value) {
    config.elasticity = value;
    const slider = document.getElementById("elasticitySlider");
    const label = document.getElementById("elasticityValue");
    if (slider) slider.value = value;
    if (label) label.textContent = value.toFixed(2);
  }

  function clearCollisionLog() {
    const logContainer = document.getElementById("collisionLog");
    if (logContainer) {
      logContainer.innerHTML = '<div class="log-empty">暂无碰撞记录</div>';
    }
    window.__collisionId = 0;
  }

  function pauseSimulation() {
    isPaused = true;
    const pauseBtn = document.getElementById("pauseBtn");
    if (pauseBtn) pauseBtn.textContent = "▶ 继续";
  }

  function setupTestEqualElastic() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(1.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 120, cy, 4, 0, 5, 24, "#4f9dff");
    addBall(cx + 120, cy, -4, 0, 5, 24, "#f472b6");
    pauseSimulation();
  }

  function setupTestEqualInelastic() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(0.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 120, cy, 5, 0, 5, 24, "#4f9dff");
    addBall(cx + 120, cy, -3, 0, 5, 24, "#f472b6");
    pauseSimulation();
  }

  function setupTestHeavyLight() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(1.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 150, cy, 3, 0, 15, 38, "#22c55e");
    addBall(cx + 100, cy, 0, 0, 3, 16, "#f59e0b");
    pauseSimulation();
  }

  function setupTestLightHeavy() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(1.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 120, cy, 6, 0, 2, 14, "#f59e0b");
    addBall(cx + 100, cy, 0, 0, 18, 42, "#22c55e");
    pauseSimulation();
  }

  function setupTestHeadOn() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(1.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 150, cy, 5, 0, 10, 32, "#4f9dff");
    addBall(cx + 150, cy, -3, 0, 6, 24, "#ef4444");
    pauseSimulation();
  }

  function setupTestStationary() {
    balls.length = 0;
    clearCollisionLog();
    setElasticityUI(1.0);
    config.gravityEnabled = false;
    const gravityToggle = document.getElementById("gravityToggle");
    if (gravityToggle) gravityToggle.checked = false;
    const cx = width / 2;
    const cy = height / 2;
    addBall(cx - 180, cy, 5, 0, 4, 20, "#a78bfa");
    addBall(cx, cy, 0, 0, 8, 30, "#06b6d4");
    pauseSimulation();
  }

  const testScenarios = {
    "equal-elastic": setupTestEqualElastic,
    "equal-inelastic": setupTestEqualInelastic,
    "heavy-light": setupTestHeavyLight,
    "light-heavy": setupTestLightHeavy,
    "head-on": setupTestHeadOn,
    stationary: setupTestStationary,
  };

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function handlePointerDown(e) {
    e.preventDefault();
    const pos = getCanvasPos(e);
    dragState.active = true;
    dragState.startX = pos.x;
    dragState.startY = pos.y;
    dragState.currentX = pos.x;
    dragState.currentY = pos.y;
    dragHint.classList.remove("hidden");
  }

  function handlePointerMove(e) {
    if (!dragState.active) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    dragState.currentX = pos.x;
    dragState.currentY = pos.y;
  }

  function handlePointerUp(e) {
    if (!dragState.active) return;
    const pos =
      e.type === "mouseup" || e.type === "touchend"
        ? { x: dragState.currentX, y: dragState.currentY }
        : getCanvasPos(e);

    const dx = pos.x - dragState.startX;
    const dy = pos.y - dragState.startY;

    let vx = dx / 10;
    let vy = dy / 10;

    const speed = Math.sqrt(vx * vx + vy * vy);
    if (speed < 0.3) {
      const angle = Math.random() * Math.PI * 2;
      const s = 2 + Math.random() * 3;
      vx = Math.cos(angle) * s;
      vy = Math.sin(angle) * s;
    }

    addBall(
      dragState.startX,
      dragState.startY,
      vx,
      vy,
      config.createMass,
      config.createRadius,
      config.createColor,
    );

    dragState.active = false;
    dragHint.classList.add("hidden");
  }

  function bindUI() {
    const massSlider = document.getElementById("massSlider");
    const massValue = document.getElementById("massValue");
    massSlider.addEventListener("input", () => {
      config.createMass = parseFloat(massSlider.value);
      massValue.textContent = config.createMass.toFixed(1);
    });

    const radiusSlider = document.getElementById("radiusSlider");
    const radiusValue = document.getElementById("radiusValue");
    radiusSlider.addEventListener("input", () => {
      config.createRadius = parseInt(radiusSlider.value, 10);
      radiusValue.textContent = config.createRadius;
    });

    const colorPicker = document.getElementById("colorPicker");
    colorPicker.addEventListener("input", () => {
      config.createColor = colorPicker.value;
    });

    const elasticitySlider = document.getElementById("elasticitySlider");
    const elasticityValue = document.getElementById("elasticityValue");
    elasticitySlider.addEventListener("input", () => {
      config.elasticity = parseFloat(elasticitySlider.value);
      elasticityValue.textContent = config.elasticity.toFixed(2);
    });

    const wallElasticitySlider = document.getElementById(
      "wallElasticitySlider",
    );
    const wallElasticityValue = document.getElementById("wallElasticityValue");
    wallElasticitySlider.addEventListener("input", () => {
      config.wallElasticity = parseFloat(wallElasticitySlider.value);
      wallElasticityValue.textContent = config.wallElasticity.toFixed(2);
    });

    const gravityToggle = document.getElementById("gravityToggle");
    gravityToggle.addEventListener("change", () => {
      config.gravityEnabled = gravityToggle.checked;
    });

    const gravitySlider = document.getElementById("gravitySlider");
    const gravityValue = document.getElementById("gravityValue");
    gravitySlider.addEventListener("input", () => {
      config.gravity = parseFloat(gravitySlider.value);
      gravityValue.textContent = config.gravity.toFixed(2);
    });

    const pauseBtn = document.getElementById("pauseBtn");
    pauseBtn.addEventListener("click", () => {
      isPaused = !isPaused;
      pauseBtn.textContent = isPaused ? "▶ 继续" : "⏸ 暂停";
    });

    const resetBtn = document.getElementById("resetBtn");
    resetBtn.addEventListener("click", () => {
      balls.length = 0;
      clearCollisionLog();
    });

    const randomBtn = document.getElementById("randomBtn");
    randomBtn.addEventListener("click", addRandomBall);

    const testBtns = document.querySelectorAll(".test-btn");
    testBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const testKey = btn.getAttribute("data-test");
        const setup = testScenarios[testKey];
        if (setup) setup();
      });
    });

    canvas.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    canvas.addEventListener("touchstart", handlePointerDown, {
      passive: false,
    });
    canvas.addEventListener("touchmove", handlePointerMove, { passive: false });
    canvas.addEventListener("touchend", handlePointerUp, { passive: false });

    window.addEventListener("resize", resizeCanvas);
  }

  function hexToRgba(hex, alpha) {
    const h = hex.replace("#", "");
    const full =
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h;
    const r = parseInt(full.substring(0, 2), 16);
    const g = parseInt(full.substring(2, 4), 16);
    const b = parseInt(full.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function lightenColor(hex, amount) {
    const rgba = hexToRgba(hex, 1);
    const match = rgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return hex;
    const r = Math.min(255, Math.round(parseInt(match[1], 10) + 255 * amount));
    const g = Math.min(255, Math.round(parseInt(match[2], 10) + 255 * amount));
    const b = Math.min(255, Math.round(parseInt(match[3], 10) + 255 * amount));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function darkenColor(hex, amount) {
    const rgba = hexToRgba(hex, 1);
    const match = rgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return hex;
    const r = Math.max(0, Math.round(parseInt(match[1], 10) * (1 - amount)));
    const g = Math.max(0, Math.round(parseInt(match[2], 10) * (1 - amount)));
    const b = Math.max(0, Math.round(parseInt(match[3], 10) * (1 - amount)));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function initDemo() {
    addBall(width * 0.3, height * 0.4, 5, 0, 8, 28, "#4f9dff");
    addBall(width * 0.7, height * 0.4, -4, 0, 4, 18, "#f472b6");
    addBall(width * 0.5, height * 0.7, 0, -3, 12, 36, "#22c55e");
    addBall(width * 0.2, height * 0.7, 3, -2, 3, 14, "#f59e0b");
    addBall(width * 0.8, height * 0.25, -2, 2, 6, 22, "#a78bfa");
  }

  function init() {
    resizeCanvas();
    bindUI();
    initDemo();
    loop();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
