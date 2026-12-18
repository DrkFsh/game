const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const levelEl = document.getElementById("level");
const healthEl = document.getElementById("health");
const healthValueEl = document.getElementById("healthValue");
const waveLabel = document.getElementById("waveLabel");
const bossBar = document.getElementById("bossBar");
const bossHealthEl = document.getElementById("bossHealth");
const prompt = document.getElementById("centerPrompt");
const promptEyebrow = document.getElementById("promptEyebrow");
const promptTitle = document.getElementById("promptTitle");
const promptText = document.getElementById("promptText");
const startButton = document.getElementById("startButton");
const upgradePanel = document.getElementById("upgradePanel");
const upgradeChoices = document.getElementById("upgradeChoices");
const mobileControls = document.getElementById("mobileControls");

const difficultyProfiles = {
  cadet: { enemyHealth: 0.75, enemySpeed: 0.82, enemyDamage: 0.7, enemyCount: 0.82, fireRate: 1.12 },
  veteran: { enemyHealth: 1, enemySpeed: 1, enemyDamage: 1, enemyCount: 1, fireRate: 1 },
  nightmare: { enemyHealth: 1.35, enemySpeed: 1.18, enemyDamage: 1.45, enemyCount: 1.35, fireRate: 0.78 }
};
let settings = {
  difficulty: "veteran",
  shake: true,
  particles: true,
  aimAssist: true,
  volume: 70
};
try {
  const saved = JSON.parse(localStorage.getItem("voidRaiderSettings") || "null");
  if (saved) settings = { ...settings, ...saved };
} catch (_) {}

document.addEventListener("touchmove", e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
document.addEventListener("gesturestart", e => e.preventDefault(), { passive: false });
document.addEventListener("gesturechange", e => e.preventDefault(), { passive: false });

let width = innerWidth;
let height = innerHeight;
let dpr = Math.min(devicePixelRatio || 1, 2);
let gameState = "menu";
let lastTime = 0;
let level = 1;
let kills = 0;
let spawnTimer = 0;
let shake = 0;
let stars = [];
let particles = [];
let bullets = [];
let enemyBullets = [];
let enemies = [];
let powerups = [];
let keys = {};
let mouse = { x: width / 2, y: height / 2, down: false };
let mobileMove = { x: 0, y: 0 };
const activeDirections = new Map();

const player = {
  x: 0, y: 0, r: 16, speed: 260, maxHealth: 100, health: 100,
  fireRate: 0.22, fireTimer: 0, damage: 24, projectileSpeed: 640,
  multishot: 1, pierce: 0, magnet: 100, invulnerable: 0,
  spread: 0, overclock: 1
};

const rarityWeights = [
  { name: "COMMON", color: "#aebbc3", weight: 50, power: 0.65 },
  { name: "UNCOMMON", color: "#75d59a", weight: 28, power: 0.85 },
  { name: "RARE", color: "#78b4ef", weight: 14, power: 1.05 },
  { name: "EPIC", color: "#bd8be8", weight: 6, power: 1.3 },
  { name: "LEGENDARY", color: "#e9b875", weight: 2, power: 1.65 },
  { name: "EXOTIC", color: "#ed91c9", weight: 0.5, power: 2.1 }
];

const upgrades = [
  { name: "Overcharged Rail", icon: "⌁", describe: power => `+${Math.round(35 * power)}% projectile damage`, apply: (p, power) => p.damage *= 1 + 0.35 * power },
  { name: "Flux Thrusters", icon: "⌃", describe: power => `+${Math.round(18 * power)}% movement speed`, apply: (p, power) => p.speed *= 1 + 0.18 * power },
  { name: "Aegis Plating", icon: "◇", describe: power => `+${Math.round(25 * power)} max hull and repair`, apply: (p, power) => { const repair = Math.round(25 * power); p.maxHealth += repair; p.health = Math.min(p.maxHealth, p.health + repair); } },
  { name: "Rapid Cycler", icon: "⟳", describe: power => `+${Math.round(22 * power)}% fire rate`, apply: (p, power) => p.fireRate = Math.max(0.075, p.fireRate * (1 - 0.22 * power)) },
  { name: "Twin Array", icon: "⋈", describe: power => `Add ${Math.max(1, Math.round(power))} projectile${power >= 1.5 ? "s" : ""} per volley`, apply: (p, power) => p.multishot += Math.max(1, Math.round(power)) },
  { name: "Wide Arc", icon: "⌁", describe: power => "Widen your weapon spread", apply: (p, power) => p.spread = Math.min(p.spread + 0.12 * power, 0.65) },
  { name: "Void Rounds", icon: "↠", describe: power => `Pierce ${Math.max(1, Math.round(power))} extra target${power >= 1.5 ? "s" : ""}`, apply: (p, power) => p.pierce += Math.max(1, Math.round(power)) },
  { name: "Temporal Core", icon: "◷", describe: power => `+${Math.round(15 * power)}% speed to ship and shots`, apply: (p, power) => { p.speed *= 1 + 0.15 * power; p.projectileSpeed *= 1 + 0.15 * power; } },
  { name: "Salvage Field", icon: "◎", describe: power => `Collect energy from ${Math.round(80 * power)}px farther away`, apply: (p, power) => p.magnet += 80 * power },
  { name: "Reinforced Hull", icon: "⬡", describe: () => "Restore your hull to full", apply: p => p.health = p.maxHealth }
];

function resize() {
  width = innerWidth;
  height = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!stars.length) createStars();
  player.x = Math.min(Math.max(player.x, 30), width - 30);
  player.y = Math.min(Math.max(player.y, 70), height - 30);
}

function getAimAngle() {
  if (settings.aimAssist && (window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window)) {
    let target = null;
    let nearest = Infinity;
    for (const enemy of enemies) {
      const d = dist(enemy, player);
      if (d < nearest) { nearest = d; target = enemy; }
    }
    if (target) return Math.atan2(target.y - player.y, target.x - player.x);
    return -Math.PI / 2;
  }
  return Math.atan2(mouse.y - player.y, mouse.x - player.x);
}

function createStars() {
  stars = Array.from({ length: Math.floor(width * height / 6500) }, () => ({
    x: Math.random() * width, y: Math.random() * height,
    r: Math.random() * 1.2 + 0.2, speed: Math.random() * 18 + 5,
    alpha: Math.random() * 0.6 + 0.2
  }));
}

function resetGame() {
  releaseInputs();
  level = 1;
  kills = 0;
  bullets = [];
  enemyBullets = [];
  enemies = [];
  particles = [];
  powerups = [];
  Object.assign(player, {
    x: width / 2, y: height * 0.72, r: 16, speed: 260, maxHealth: 100, health: 100,
    fireRate: 0.22, fireTimer: 0, damage: 24, projectileSpeed: 640,
    multishot: 1, pierce: 0, magnet: 100, invulnerable: 0, spread: 0, overclock: 1
  });
  levelEl.textContent = String(level).padStart(2, "0");
  healthEl.style.width = "100%";
  bossBar.classList.add("hidden");
  startLevel();
}

function startLevel() {
  gameState = "playing";
  prompt.classList.add("hidden");
  upgradePanel.classList.add("hidden");
  spawnTimer = 0;
  kills = 0;
  enemies = [];
  enemyBullets = [];
  levelEl.textContent = String(level).padStart(2, "0");
  const profile = difficultyProfiles[settings.difficulty];
  const enemyCount = level % 5 === 0 ? 1 : Math.max(5, Math.round((8 + level * 3) * profile.enemyCount));
  startLevel.enemyGoal = enemyCount;
  mobileControls.classList.toggle("active", gameState === "playing");
  waveLabel.textContent = level % 5 === 0 ? "GUARDIAN DETECTED" : "HOSTILES INBOUND";
  if (level % 5 === 0) {
    bossBar.classList.remove("hidden");
    spawnEnemy();
  } else {
    bossBar.classList.add("hidden");
  }
}

function spawnEnemy() {
  if (level % 5 === 0) {
    if (!enemies.some(e => e.boss)) {
      const bossIndex = (level / 5 - 1) % 4;
      const bosses = [
        { type: "overlord", r: 48, name: "OVERLORD", color: "#ff66c7", pattern: "radial" },
        { type: "dreadnought", r: 58, name: "DREADNOUGHT", color: "#ff9f62", pattern: "barrage" },
        { type: "swarmQueen", r: 52, name: "SWARM QUEEN", color: "#a58cff", pattern: "swarm" },
        { type: "mothership", r: 64, name: "MOTHERSHIP", color: "#63d7ee", pattern: "orbital" }
      ];
      const boss = bosses[bossIndex];
      const profile = difficultyProfiles[settings.difficulty];
      const health = (500 + level * 140) * profile.enemyHealth;
      document.querySelector("#bossBar .boss-heading strong").textContent = boss.name;
      enemies.push({
        x: width / 2, y: -70, r: boss.r, health,
        maxHealth: health, speed: 42 * profile.enemySpeed,
        damage: 30 * profile.enemyDamage, type: boss.type, bossType: boss.type,
        color: boss.color, pattern: boss.pattern,
        shootTimer: 1.5, angle: 0, boss: true
      });
    }
    return;
  }
  const profile = difficultyProfiles[settings.difficulty];
  const edge = Math.random();
  const x = edge < 0.5 ? -30 : width + 30;
  const y = 80 + Math.random() * (height - 180);
  const roll = Math.random();
  let type = "drone";
  if (level >= 2 && roll > 0.68) type = "striker";
  if (level >= 3 && roll > 0.82) type = "gunner";
  if (level >= 4 && roll > 0.88) type = "tank";
  if (level >= 5 && roll > 0.94) type = "splitter";
  if (level >= 6 && roll > 0.97) type = "shield";
  const stats = {
    drone: { health: 35 + level * 7, speed: 62 + level * 4, damage: 12, r: 14 },
    striker: { health: 24 + level * 5, speed: 105 + level * 5, damage: 10, r: 11 },
    gunner: { health: 48 + level * 8, speed: 52 + level * 3, damage: 14, r: 15 },
    tank: { health: 110 + level * 18, speed: 36 + level * 2, damage: 22, r: 20 },
    splitter: { health: 42 + level * 7, speed: 82 + level * 4, damage: 13, r: 16 },
    shield: { health: 80 + level * 12, speed: 44 + level * 2, damage: 16, r: 18 }
  }[type];
  const health = stats.health * profile.enemyHealth;
  const damage = stats.damage * profile.enemyDamage;
  const speed = stats.speed * profile.enemySpeed;
  enemies.push({
    x, y, r: stats.r, health, maxHealth: health,
    speed, damage, type, shootTimer: 1.5 + Math.random(),
    angle: Math.random() * Math.PI * 2
  });
}

function shoot() {
  if (player.fireTimer > 0 || gameState !== "playing") return;
  const angle = getAimAngle();
  const count = player.multishot;
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? 0 : (i - (count - 1) / 2) * (0.13 + player.spread);
    const a = angle + offset;
    bullets.push({
      x: player.x + Math.cos(a) * 20, y: player.y + Math.sin(a) * 20,
      vx: Math.cos(a) * player.projectileSpeed, vy: Math.sin(a) * player.projectileSpeed,
      r: 3, damage: player.damage, pierce: player.pierce
    });
  }
  player.fireTimer = player.fireRate;
  if (settings.shake) shake = Math.max(shake, 1.5);
}

function enemyShoot(e) {
  if (e.type === "tank" || e.type === "gunner" || e.type === "shield" || e.boss) {
    const angle = Math.atan2(player.y - e.y, player.x - e.x);
    let count = 3;
    if (e.type === "gunner") count = 5;
    if (e.type === "shield") count = 2;
    if (e.boss && e.pattern === "barrage") count = 7;
    if (e.boss && e.pattern === "orbital") count = 10;
    if (e.boss && e.pattern === "swarm") count = 16;
    if (e.boss && e.pattern === "radial") count = 14;
    for (let i = 0; i < count; i++) {
      let a = angle + (i - (count - 1) / 2) * 0.16;
      if (e.boss) {
        if (e.pattern === "radial") a = i / count * Math.PI * 2;
        if (e.pattern === "orbital") a = i / count * Math.PI * 2 + e.angle;
        if (e.pattern === "swarm") a = i / count * Math.PI * 2;
        if (e.pattern === "barrage") a = angle + (i - (count - 1) / 2) * 0.12;
      }
      const speed = e.boss ? (e.pattern === "swarm" ? 190 : 155) : 230;
      enemyBullets.push({
        x: e.x, y: e.y, vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed, r: e.boss ? 5 : 4
      });
    }
  }
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function burst(x, y, color, count = 12) {
  if (!settings.particles) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * 160 + 30;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.5, maxLife: 0.9, color, r: Math.random() * 2 + 1 });
  }
}

function update(dt) {
  for (const star of stars) {
    star.y += star.speed * dt;
    if (star.y > height) { star.y = 0; star.x = Math.random() * width; }
  }
  if (gameState !== "playing") {
    updateParticles(dt);
    return;
  }

  player.fireTimer -= dt;
  player.invulnerable -= dt;
  let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + mobileMove.x;
  let dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0) + mobileMove.y;
  const dl = Math.hypot(dx, dy);
  if (dl > 1) { dx /= dl; dy /= dl; }
  player.x = Math.max(24, Math.min(width - 24, player.x + dx * player.speed * dt));
  player.y = Math.max(76, Math.min(height - 24, player.y + dy * player.speed * dt));

  if (mouse.down) shoot();

  spawnTimer -= dt;
  if (level % 5 !== 0 && kills + enemies.length < startLevel.enemyGoal && spawnTimer <= 0) {
    spawnEnemy();
    spawnTimer = Math.max(0.22, 0.72 - level * 0.035);
  }
  if (level % 5 !== 0) waveLabel.textContent = `${String(kills).padStart(2, "0")} / ${startLevel.enemyGoal} HOSTILES`;

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -30 || b.x > width + 30 || b.y < -30 || b.y > height + 30) bullets.splice(i, 1);
  }

  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const b = enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -30 || b.x > width + 30 || b.y < -30 || b.y > height + 30) {
      enemyBullets.splice(i, 1);
    } else if (dist(b, player) < player.r + b.r && player.invulnerable <= 0) {
      const profile = difficultyProfiles[settings.difficulty];
      damagePlayer(12 * profile.enemyDamage);
      enemyBullets.splice(i, 1);
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.boss) {
      e.y = Math.min(120, e.y + (e.y < 120 ? 70 : 0) * dt);
      e.angle += dt;
      const orbitWidth = e.pattern === "dreadnought" ? Math.min(width * 0.38, 380) : Math.min(width * 0.28, 300);
      e.x = width / 2 + Math.sin(e.angle * (e.pattern === "mothership" ? 0.45 : 0.65)) * orbitWidth;
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        enemyShoot(e);
        if (e.pattern === "swarm") {
          for (let n = 0; n < 2; n++) {
            enemies.push({ x: e.x + (n ? 45 : -45), y: e.y + 55, r: 10, health: 35 + level * 5, maxHealth: 35 + level * 5, speed: 85 + level * 4, damage: 10, type: "drone", shootTimer: 2, angle: 0 });
          }
        }
        e.shootTimer = Math.max(0.45, 1.4 - level * 0.03);
      }
    } else {
      const a = Math.atan2(player.y - e.y, player.x - e.x);
      if (e.type === "gunner") {
        const preferred = 300;
        const d = dist(e, player);
        const moveToward = d > preferred ? 1 : d < preferred - 70 ? -0.7 : 0.25;
        e.x += Math.cos(a) * e.speed * moveToward * dt;
        e.y += Math.sin(a) * e.speed * moveToward * dt;
      } else if (e.type === "splitter") {
        e.angle += dt * 3;
        e.x += (Math.cos(a) * e.speed + Math.cos(e.angle) * 38) * dt;
        e.y += (Math.sin(a) * e.speed + Math.sin(e.angle) * 38) * dt;
      } else if (e.type === "shield") {
        e.x += Math.cos(a) * e.speed * 0.55 * dt;
        e.y += Math.sin(a) * e.speed * 0.55 * dt;
      } else {
        e.x += Math.cos(a) * e.speed * dt;
        e.y += Math.sin(a) * e.speed * dt;
      }
      if (e.type === "tank" || e.type === "gunner" || e.type === "shield") {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          enemyShoot(e);
          e.shootTimer = e.type === "gunner" ? 1.35 : e.type === "shield" ? 2.8 : 2.2;
        }
      }
    }

    if (dist(e, player) < e.r + player.r && player.invulnerable <= 0) {
      damagePlayer(e.damage);
      e.health -= 40;
      if (e.boss) e.health = Math.max(0, e.health);
    }

    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      if (dist(e, b) < e.r + b.r) {
        let damage = b.damage;
        if (e.type === "shield") damage *= 0.45;
        e.health -= damage;
        if (b.pierce > 0) b.pierce--; else bullets.splice(j, 1);
        burst(b.x, b.y, "#72dfff", 3);
        if (e.health <= 0) break;
      }
    }

    if (e.health <= 0) {
      burst(e.x, e.y, e.boss ? "#ff66c7" : "#6fe0f5", e.boss ? 60 : 16);
      if (e.boss) {
        enemies.splice(i, 1);
        bossBar.classList.add("hidden");
        if (settings.shake) shake = 14;
        setTimeout(nextLevel, 700);
      } else {
        enemies.splice(i, 1);
        kills++;
        if (e.type === "splitter") {
          const profile = difficultyProfiles[settings.difficulty];
          for (const side of [-1, 1]) {
            enemies.push({
              x: e.x + side * 18, y: e.y, r: 8,
              health: (25 + level * 4) * profile.enemyHealth,
              maxHealth: (25 + level * 4) * profile.enemyHealth,
              speed: (95 + level * 5) * profile.enemySpeed,
              damage: 8 * profile.enemyDamage, type: "drone", shootTimer: 2, angle: 0
            });
          }
        }
        if (Math.random() < 0.11) powerups.push({ x: e.x, y: e.y, r: 7, life: 10 });
      }
    }
  }

  for (let i = powerups.length - 1; i >= 0; i--) {
    const p = powerups[i];
    p.life -= dt;
    const d = dist(p, player);
    if (d < player.magnet) {
      const a = Math.atan2(player.y - p.y, player.x - p.x);
      p.x += Math.cos(a) * (220 + player.magnet - d) * dt;
      p.y += Math.sin(a) * (220 + player.magnet - d) * dt;
    }
    if (dist(p, player) < player.r + p.r) {
      player.health = Math.min(player.maxHealth, player.health + 18);
      powerups.splice(i, 1);
    } else if (p.life <= 0) powerups.splice(i, 1);
  }

  if (level % 5 !== 0 && kills >= startLevel.enemyGoal && enemies.length === 0) {
    nextLevel();
  }
  updateParticles(dt);
}

function damagePlayer(amount) {
  player.health -= amount;
  player.invulnerable = 0.8;
  if (settings.shake) shake = 8;
  burst(player.x, player.y, "#ff6f91", 10);
  if (player.health <= 0) gameOver();
}

function nextLevel() {
  if (gameState !== "playing") return;
  gameState = "upgrade";
  level++;
  levelEl.textContent = String(level).padStart(2, "0");
  showUpgrades();
}

function weightedRarity() {
  const sectorBonus = Math.min(1.5, level * 0.045);
  const adjusted = rarityWeights.map((r, i) => ({ ...r, effective: r.weight * (i >= 2 ? 1 + sectorBonus : 1) }));
  const total = adjusted.reduce((sum, r) => sum + r.effective, 0);
  let roll = Math.random() * total;
  for (const r of adjusted) {
    roll -= r.effective;
    if (roll <= 0) return r;
  }
  return adjusted[0];
}

function bindButtonAction(button, action) {
  let touchPointer = null;
  let lastTouchAction = -Infinity;

  button.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") return;
    touchPointer = e.pointerId;
    if (button.setPointerCapture) button.setPointerCapture(e.pointerId);
  });
  button.addEventListener("pointerup", e => {
    if (e.pointerId !== touchPointer) return;
    touchPointer = null;
    const rect = button.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    lastTouchAction = performance.now();
    e.preventDefault();
    action();
  });
  button.addEventListener("pointercancel", () => { touchPointer = null; });
  button.addEventListener("lostpointercapture", () => { touchPointer = null; });
  button.addEventListener("click", e => {
    if (performance.now() - lastTouchAction < 700) {
      e.preventDefault();
      return;
    }
    action();
  });
}

const settingsPanel = document.getElementById("settingsPanel");
const settingsButton = document.getElementById("settingsButton");
const closeSettings = document.getElementById("closeSettings");
const difficultyDescription = document.getElementById("difficultyDescription");
const shakeToggle = document.getElementById("shakeToggle");
const particlesToggle = document.getElementById("particlesToggle");
const aimToggle = document.getElementById("aimToggle");
const volumeSlider = document.getElementById("volumeSlider");
const volumeValue = document.getElementById("volumeValue");
const resetSettings = document.getElementById("resetSettings");

function saveSettings() {
  try { localStorage.setItem("voidRaiderSettings", JSON.stringify(settings)); } catch (_) {}
}

function syncSettingsPanel() {
  document.querySelectorAll("[data-difficulty]").forEach(button => {
    button.classList.toggle("active", button.dataset.difficulty === settings.difficulty);
  });
  shakeToggle.checked = settings.shake;
  particlesToggle.checked = settings.particles;
  aimToggle.checked = settings.aimAssist;
  volumeSlider.value = settings.volume;
  volumeValue.textContent = `${settings.volume}%`;
  difficultyDescription.textContent = {
    cadet: "Lower enemy health and damage. A forgiving run.",
    veteran: "Balanced threat and damage.",
    nightmare: "Stronger, faster enemies and heavier fire."
  }[settings.difficulty];
}

bindButtonAction(settingsButton, () => {
  syncSettingsPanel();
  settingsPanel.classList.remove("hidden");
});
bindButtonAction(closeSettings, () => settingsPanel.classList.add("hidden"));
document.querySelectorAll("[data-difficulty]").forEach(button => {
  bindButtonAction(button, () => {
    settings.difficulty = button.dataset.difficulty;
    syncSettingsPanel();
    saveSettings();
  });
});
shakeToggle.addEventListener("change", () => { settings.shake = shakeToggle.checked; saveSettings(); });
particlesToggle.addEventListener("change", () => { settings.particles = particlesToggle.checked; saveSettings(); });
aimToggle.addEventListener("change", () => { settings.aimAssist = aimToggle.checked; saveSettings(); });
volumeSlider.addEventListener("input", () => {
  settings.volume = Number(volumeSlider.value);
  volumeValue.textContent = `${settings.volume}%`;
  saveSettings();
});
bindButtonAction(resetSettings, () => {
  settings = { difficulty: "veteran", shake: true, particles: true, aimAssist: true, volume: 70 };
  syncSettingsPanel();
  saveSettings();
});
syncSettingsPanel();

function showUpgrades() {
  upgradeChoices.innerHTML = "";
  const pool = [...upgrades];
  const options = [];
  while (options.length < 3) options.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  for (const upgrade of options) {
    const rarity = weightedRarity();
    const card = document.createElement("button");
    card.className = `upgrade-card rarity-${rarity.name.toLowerCase()}`;
    card.style.setProperty("--rarity", rarity.color);
    card.innerHTML = `<span class="rarity">${rarity.name}</span><span class="upgrade-icon" aria-hidden="true">${upgrade.icon}</span><h3>${upgrade.name}</h3><p>${upgrade.describe(rarity.power)}</p>`;
    bindButtonAction(card, () => {
      upgrade.apply(player, rarity.power);
      startLevel();
    });
    upgradeChoices.appendChild(card);
  }
  upgradePanel.classList.remove("hidden");
}

function gameOver() {
  gameState = "menu";
  mobileControls.classList.remove("active");
  waveLabel.textContent = "SIGNAL LOST";
  promptEyebrow.textContent = `SIGNAL LOST // SECTOR ${level}`;
  promptTitle.innerHTML = "SHIP<br />DESTROYED<span class=\"title-period\">.</span>";
  promptText.textContent = `Fleet eliminated: ${kills}. Return stronger.`;
  startButton.innerHTML = "<span>REDEPLOY</span><span class=\"button-arrow\">↗</span>";
  prompt.classList.remove("hidden");
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.88;
  }

  const space = ctx.createLinearGradient(0, 0, width, height);
  space.addColorStop(0, "#080d13");
  space.addColorStop(0.55, "#0b1218");
  space.addColorStop(1, "#101619");
  ctx.fillStyle = space;
  ctx.fillRect(-20, -20, width + 40, height + 40);
  const glow = ctx.createRadialGradient(width * 0.72, height * 0.28, 8, width * 0.72, height * 0.28, width * 0.68);
  glow.addColorStop(0, "rgba(79, 125, 125, 0.13)");
  glow.addColorStop(1, "rgba(79, 125, 125, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  for (const s of stars) {
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = "#b8eaff";
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;

  if (gameState === "playing") {
    const grid = 96;
    ctx.strokeStyle = "rgba(145, 190, 185, 0.045)";
    ctx.lineWidth = 1;
    for (let x = player.x % grid; x < width; x += grid) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = (player.y % grid); y < height; y += grid) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
  }

  for (const p of powerups) {
    ctx.shadowBlur = 16; ctx.shadowColor = "#62dfff";
    ctx.fillStyle = "#62dfff";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;

  for (const b of bullets) {
    ctx.shadowBlur = 12; ctx.shadowColor = "#76efff";
    ctx.fillStyle = "#b9f6ff";
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  }

  for (const b of enemyBullets) {
    ctx.shadowBlur = 10; ctx.shadowColor = "#ff668f";
    ctx.fillStyle = "#ff93ad";
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;

  for (const e of enemies) drawEnemy(e);

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (gameState !== "menu" || prompt.classList.contains("hidden")) drawPlayer();
  ctx.restore();

  healthEl.style.width = `${Math.max(0, player.health / player.maxHealth * 100)}%`;
  healthValueEl.textContent = `${Math.ceil(Math.max(0, player.health / player.maxHealth * 100))}%`;
  if (gameState === "playing") {
    const boss = enemies.find(e => e.boss);
    if (boss) bossHealthEl.style.width = `${boss.health / boss.maxHealth * 100}%`;
  }
}

function drawPlayer() {
  if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2) return;
  const angle = getAimAngle();
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.shadowBlur = 18;
  ctx.shadowColor = "#62dfff";
  ctx.fillStyle = "#b7efff";
  ctx.strokeStyle = "#63dff7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(13, 15); ctx.lineTo(4, 11); ctx.lineTo(0, 16);
  ctx.lineTo(-4, 11); ctx.lineTo(-13, 15); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#091421";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, 7); ctx.lineTo(-5, 7); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffb36b";
  ctx.shadowBlur = 12;
  ctx.shadowColor = "#ff7b48";
  ctx.beginPath();
  ctx.moveTo(player.x - 4, player.y + 12);
  ctx.lineTo(player.x, player.y + 24 + Math.random() * 8);
  ctx.lineTo(player.x + 4, player.y + 12);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawEnemy(e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const enemyColors = {
    drone: "#ff668f", striker: "#ff7edb", gunner: "#ffb35c",
    tank: "#e7c85d", splitter: "#78d8a0", shield: "#79aaff"
  };
  const enemyColor = e.boss ? (e.color || "#ff66c7") : (enemyColors[e.type] || "#ff668f");
  ctx.shadowBlur = e.boss ? 28 : 12;
  ctx.shadowColor = enemyColor;
  ctx.strokeStyle = enemyColor;
  ctx.fillStyle = "#171321";
  ctx.lineWidth = e.boss ? 4 : 2;
  ctx.beginPath();
  if (e.boss) {
    ctx.rotate(e.angle * 0.25);
    const sides = e.bossType === "dreadnought" ? 8 : e.bossType === "mothership" ? 14 : 12;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      const r = i % 2 ? e.r * (e.bossType === "mothership" ? 0.82 : 0.72) : e.r;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else if (e.type === "tank") {
    ctx.rect(-e.r, -e.r, e.r * 2, e.r * 2);
  } else if (e.type === "striker") {
    ctx.moveTo(0, e.r); ctx.lineTo(e.r, -e.r); ctx.lineTo(0, -e.r * 0.45); ctx.lineTo(-e.r, -e.r); ctx.closePath();
  } else if (e.type === "gunner") {
    ctx.moveTo(0, -e.r); ctx.lineTo(e.r, -e.r * 0.25); ctx.lineTo(e.r * 0.55, e.r); ctx.lineTo(-e.r * 0.55, e.r); ctx.lineTo(-e.r, -e.r * 0.25); ctx.closePath();
  } else if (e.type === "splitter") {
    ctx.moveTo(e.r, 0); ctx.lineTo(0, e.r); ctx.lineTo(-e.r, 0); ctx.lineTo(0, -e.r); ctx.closePath();
  } else if (e.type === "shield") {
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.moveTo(e.r * 0.62, 0); ctx.arc(0, 0, e.r * 0.62, 0, Math.PI * 2);
  } else {
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath(); ctx.arc(0, 0, e.boss ? 12 : 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (!e.boss && e.health < e.maxHealth) {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2, 3);
    ctx.fillStyle = "#ff668f";
    ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2 * e.health / e.maxHealth, 3);
  }
}

function loop(time) {
  const dt = Math.min((time - lastTime) / 1000 || 0, 0.033);
  lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

addEventListener("resize", resize);
addEventListener("keydown", e => {
  if (e.key === "Escape" && !settingsPanel.classList.contains("hidden")) {
    settingsPanel.classList.add("hidden");
    return;
  }
  const key = e.key.toLowerCase();
  if (e.code === "Space" || key.startsWith("arrow")) e.preventDefault();
  const wasPressed = keys[key];
  keys[key] = true;
  if (e.code === "Space") {
    mouse.down = true;
    if (!wasPressed) shoot();
  }
});
addEventListener("keyup", e => {
  keys[e.key.toLowerCase()] = false;
  if (e.code === "Space") mouse.down = false;
});
function releaseInputs() {
  keys = {};
  mouse.down = false;
  for (const { button } of activeDirections.values()) button.classList.remove("pressed");
  activeDirections.clear();
  mobileMove = { x: 0, y: 0 };
}
addEventListener("blur", releaseInputs);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseInputs();
});
canvas.addEventListener("mousemove", e => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener("mousedown", e => {
  if (e.button === 0) {
    mouse.down = true;
    shoot();
  }
});
canvas.addEventListener("pointerdown", e => {
  if (e.pointerType === "touch" && gameState === "playing") {
    canvas.setPointerCapture(e.pointerId);
    mouse.down = true;
    shoot();
  }
});
canvas.addEventListener("pointerup", e => {
  if (e.pointerType === "touch") mouse.down = false;
});
canvas.addEventListener("pointercancel", e => {
  if (e.pointerType === "touch") mouse.down = false;
});
addEventListener("mouseup", () => { mouse.down = false; });
canvas.addEventListener("contextmenu", e => e.preventDefault());

bindButtonAction(startButton, () => {
  promptEyebrow.textContent = "DEEP SPACE // SECTOR 1";
  promptTitle.innerHTML = "<span>VOID</span><br />RAIDER<span class=\"title-period\">.</span>";
  promptText.textContent = "Destroy the hostile fleet. Survive the void.";
  startButton.innerHTML = "<span>LAUNCH MISSION</span><span class=\"button-arrow\">↗</span>";
  resetGame();
});

function updateMobileMove() {
  mobileMove = { x: 0, y: 0 };
  for (const direction of activeDirections.values()) {
    mobileMove.x += direction.x;
    mobileMove.y += direction.y;
  }
}

function nudgePlayer(direction) {
  const step = player.speed * 0.14;
  player.x = Math.max(24, Math.min(width - 24, player.x + direction.x * step));
  player.y = Math.max(76, Math.min(height - 24, player.y + direction.y * step));
}

function releaseDirection(pointerId) {
  const direction = activeDirections.get(pointerId);
  if (!direction) return;
  direction.button.classList.remove("pressed");
  activeDirections.delete(pointerId);
  updateMobileMove();
}

for (const button of document.querySelectorAll(".direction-key")) {
  let lastPointerDown = -Infinity;
  button.addEventListener("pointerdown", e => {
    if (gameState !== "playing") return;
    e.preventDefault();
    lastPointerDown = performance.now();
    if (button.setPointerCapture) button.setPointerCapture(e.pointerId);
    const direction = { x: Number(button.dataset.x), y: Number(button.dataset.y), button };
    activeDirections.set(e.pointerId, direction);
    button.classList.add("pressed");
    nudgePlayer(direction);
    updateMobileMove();
  });
  button.addEventListener("pointerup", e => releaseDirection(e.pointerId));
  button.addEventListener("pointercancel", e => releaseDirection(e.pointerId));
  button.addEventListener("lostpointercapture", e => releaseDirection(e.pointerId));
  button.addEventListener("click", () => {
    if (gameState !== "playing" || performance.now() - lastPointerDown < 700) return;
    nudgePlayer({ x: Number(button.dataset.x), y: Number(button.dataset.y) });
  });
}

const fireButton = document.getElementById("fireButton");
let lastFirePointerDown = -Infinity;
fireButton.addEventListener("pointerdown", e => {
  e.preventDefault();
  lastFirePointerDown = performance.now();
  if (fireButton.setPointerCapture) fireButton.setPointerCapture(e.pointerId);
  mouse.down = true;
  shoot();
});
fireButton.addEventListener("pointerup", () => { mouse.down = false; });
fireButton.addEventListener("pointercancel", () => { mouse.down = false; });
fireButton.addEventListener("lostpointercapture", () => { mouse.down = false; });
fireButton.addEventListener("click", () => {
  if (performance.now() - lastFirePointerDown < 700) return;
  mouse.down = true;
  shoot();
  mouse.down = false;
});

resize();
player.x = width / 2;
player.y = height * 0.72;
mouse.x = player.x;
mouse.y = player.y - 200;
requestAnimationFrame(loop);
