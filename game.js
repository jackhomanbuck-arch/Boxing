"use strict";

const WORLD = { width: 960, height: 540 };
const RING = { left: 132, right: 828, top: 168, bottom: 450 };
const ROUND_LENGTH = 90;
const MIN_FIGHTER_SPACE = 74;
const PEER_PREFIX = "lobby-boxing-";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  aiBtn: document.getElementById("aiBtn"),
  hostBtn: document.getElementById("hostBtn"),
  leaveBtn: document.getElementById("leaveBtn"),
  joinBtn: document.getElementById("joinBtn"),
  copyBtn: document.getElementById("copyBtn"),
  startBtn: document.getElementById("startBtn"),
  restartBtn: document.getElementById("restartBtn"),
  joinCode: document.getElementById("joinCode"),
  lobbyCode: document.getElementById("lobbyCode"),
  statusLabel: document.getElementById("statusLabel"),
  localName: document.getElementById("localName"),
  modeText: document.getElementById("modeText"),
  healthText: document.getElementById("healthText"),
  bodyText: document.getElementById("bodyText"),
  blockText: document.getElementById("blockText"),
  staminaText: document.getElementById("staminaText"),
  healthBar: document.getElementById("healthBar"),
  bodyBar: document.getElementById("bodyBar"),
  blockBar: document.getElementById("blockBar"),
  staminaBar: document.getElementById("staminaBar"),
  roleText: document.getElementById("roleText"),
  comboText: document.getElementById("comboText"),
  enemyText: document.getElementById("enemyText"),
  clockText: document.getElementById("clockText"),
  feed: document.getElementById("feed"),
};

const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  guard: false,
};

const remoteInput = {
  up: false,
  down: false,
  left: false,
  right: false,
  guard: false,
};

const fighters = [
  createFighter({
    name: "Red",
    x: 356,
    y: 332,
    side: "left",
    color: "#f0c36b",
    shorts: "#149b93",
    glove: "#d63b34",
  }),
  createFighter({
    name: "Blue",
    x: 604,
    y: 332,
    side: "right",
    color: "#b87952",
    shorts: "#3d9856",
    glove: "#f1b832",
  }),
];

const player = fighters[0];
const enemy = fighters[1];
const particles = [];
const floaters = [];
const localAttackQueue = [];
const remoteAttackQueue = [];

let activeMode = "menu";
let playMode = "ai";
let localIndex = 0;
let roundTime = ROUND_LENGTH;
let resultTitle = "";
let resultSubtitle = "";
let lastTime = 0;
let screenShake = 0;
let dpr = 1;
let netSendTimer = 0;
let inputSendTimer = 0;

const network = {
  peer: null,
  conn: null,
  code: "",
  connected: false,
  connecting: false,
};

function createFighter(config) {
  return {
    ...config,
    maxHealth: 106,
    health: 106,
    maxHeadHealth: 100,
    headHealth: 100,
    maxBodyHealth: 118,
    bodyHealth: 118,
    maxStamina: 100,
    staminaCap: 100,
    stamina: 100,
    maxBlock: 80,
    block: 80,
    power: 6,
    speed: 6,
    facing: config.side === "left" ? 1 : -1,
    guard: false,
    attack: null,
    attackCooldown: 0,
    hitFlash: 0,
    aiTimer: 0,
    aiMove: "close",
    stunned: 0,
    rocked: 0,
    combo: 0,
    comboTimer: 0,
  };
}

function resetFighter(fighter, index) {
  fighter.x = index === 0 ? 356 : 604;
  fighter.y = index === 0 ? 332 : 328;
  fighter.facing = index === 0 ? 1 : -1;
  fighter.maxHeadHealth = 100;
  fighter.headHealth = 100;
  fighter.maxBodyHealth = 118;
  fighter.bodyHealth = 118;
  fighter.maxStamina = 100;
  fighter.staminaCap = 100;
  fighter.stamina = 100;
  fighter.maxBlock = 80;
  fighter.block = 80;
  fighter.power = 6;
  fighter.speed = 6;
  fighter.guard = false;
  fighter.attack = null;
  fighter.attackCooldown = 0;
  fighter.hitFlash = 0;
  fighter.aiTimer = 0.1;
  fighter.aiMove = "close";
  fighter.stunned = 0;
  fighter.rocked = 0;
  fighter.combo = 0;
  fighter.comboTimer = 0;
  updateHealthTotal(fighter);
}

function resetMatch(modeLabel) {
  fighters.forEach(resetFighter);
  particles.length = 0;
  floaters.length = 0;
  localAttackQueue.length = 0;
  remoteAttackQueue.length = 0;
  roundTime = ROUND_LENGTH;
  resultTitle = "";
  resultSubtitle = "";
  activeMode = "fight";
  pushFeed(modeLabel === "pvp" ? "PVP match started." : "AI match started.");
  sendStateNow();
  updateUi();
}

function startAiMatch() {
  closeNetwork();
  playMode = "ai";
  localIndex = 0;
  resetMatch("ai");
}

function startHostMatch() {
  if (playMode !== "pvp-host") {
    startAiMatch();
    return;
  }
  if (!network.connected) {
    pushFeed("Create a lobby and wait for your friend to join first.");
    return;
  }
  resetMatch("pvp");
}

function restartMatch() {
  if (playMode === "pvp-guest") {
    sendNet({ type: "restart-request" });
    pushFeed("Rematch request sent.");
    return;
  }
  if (playMode === "pvp-host") {
    startHostMatch();
    return;
  }
  startAiMatch();
}

function queueAttack(type) {
  if (activeMode !== "fight") return;
  localAttackQueue.push(type);
  if (playMode === "pvp-guest") sendInputNow();
}

function attackConfig(type, actor) {
  const power = actor.power;
  if (type === "body") {
    return {
      type,
      target: "body",
      stamina: 14,
      fatigue: 1.6,
      damage: 10 + power * 1.45,
      range: 78,
      duration: 0.36,
      hitAt: 0.19,
      cooldown: 0.45,
      knockback: 14,
      staminaDamage: 14 + power * 0.45,
      blockDamage: 13 + power * 0.7,
    };
  }
  if (type === "hook") {
    return {
      type,
      target: "head",
      stamina: 20,
      fatigue: 2.2,
      damage: 13 + power * 1.75,
      range: 86,
      duration: 0.42,
      hitAt: 0.23,
      cooldown: 0.58,
      knockback: 22,
      staminaDamage: 5 + power * 0.22,
      blockDamage: 18 + power * 0.9,
    };
  }
  return {
    type: "jab",
    target: "head",
    stamina: 8,
    fatigue: 0.7,
    damage: 7 + power * 1.15,
    range: 104,
    duration: 0.24,
    hitAt: 0.12,
    cooldown: 0.28,
    knockback: 12,
    staminaDamage: 2 + power * 0.12,
    blockDamage: 8 + power * 0.45,
  };
}

function startAttack(actor, type) {
  const config = attackConfig(type, actor);
  if (actor.attack || actor.attackCooldown > 0 || actor.stamina < config.stamina || actor.stunned > 0) return false;
  actor.attack = {
    ...config,
    elapsed: 0,
    didHit: false,
  };
  actor.stamina -= config.stamina;
  actor.staminaCap = Math.max(actor.maxStamina * 0.42, actor.staminaCap - config.fatigue);
  actor.attackCooldown = config.cooldown;
  return true;
}

function updateFight(dt) {
  if (playMode === "pvp-guest") {
    updateParticles(dt);
    inputSendTimer -= dt;
    if (inputSendTimer <= 0) sendInputNow();
    return;
  }

  roundTime = Math.max(0, roundTime - dt);

  while (localAttackQueue.length) {
    startAttack(fighters[localIndex], localAttackQueue.shift());
  }
  while (remoteAttackQueue.length) {
    startAttack(fighters[1], remoteAttackQueue.shift());
  }

  updateControlledFighter(fighters[0], fighters[1], localIndex === 0 ? input : remoteInput, dt);
  if (playMode === "pvp-host") {
    updateControlledFighter(fighters[1], fighters[0], localIndex === 1 ? input : remoteInput, dt);
  } else {
    updateAiFighter(fighters[1], fighters[0], dt);
  }

  separateFighters();
  updateFighter(fighters[0], fighters[1], dt);
  updateFighter(fighters[1], fighters[0], dt);
  separateFighters();
  updateParticles(dt);

  if (isFighterOut(fighters[0])) {
    finishMatch(fighters[1], "Knockout");
  } else if (isFighterOut(fighters[1])) {
    finishMatch(fighters[0], "Knockout");
  } else if (roundTime <= 0) {
    finishDecision();
  }

  netSendTimer -= dt;
  if (netSendTimer <= 0) sendStateNow();
}

function updateControlledFighter(actor, target, controls, dt) {
  const guardActive = controls.guard && actor.stamina > 1 && actor.block > 0 && !actor.attack;
  actor.guard = guardActive;
  if (actor.guard) actor.stamina = Math.max(0, actor.stamina - 15 * dt);

  let dx = 0;
  let dy = 0;
  if (controls.left) dx -= 1;
  if (controls.right) dx += 1;
  if (controls.up) dy -= 1;
  if (controls.down) dy += 1;
  moveFighter(actor, dx, dy, dt, actor.guard ? 0.48 : 1);
  actor.facing = target.x >= actor.x ? 1 : -1;
}

function updateAiFighter(actor, target, dt) {
  actor.aiTimer -= dt;

  if (actor.aiTimer <= 0) {
    const roll = Math.random();
    actor.aiMove = roll < 0.44 ? "close" : roll < 0.68 ? "circle" : roll < 0.88 ? "guard" : "back";
    actor.aiTimer = 0.35 + Math.random() * 0.55;
  }

  const dist = distance(actor, target);
  const shouldGuard = actor.aiMove === "guard" || (target.attack && dist < 120 && Math.random() < 0.022);
  actor.guard = shouldGuard && actor.stamina > 8 && actor.block > 0 && !actor.attack;
  if (actor.guard) actor.stamina = Math.max(0, actor.stamina - 11 * dt);

  let dx = 0;
  let dy = 0;
  if (actor.stunned <= 0 && !actor.attack) {
    const towardX = Math.sign(target.x - actor.x);
    const towardY = Math.sign(target.y - actor.y);
    if (dist > 114 || (actor.aiMove === "close" && dist > 88)) {
      dx += towardX;
      dy += towardY * 0.45;
    }
    if (dist < 72) {
      dx -= towardX * 1.35;
      dy -= towardY * 0.9;
    }
    if (actor.aiMove === "circle") {
      dx += -towardY * 0.65;
      dy += towardX * 0.65;
    }
    if (actor.aiMove === "back" && dist < 134) {
      dx -= towardX;
      dy -= towardY * 0.6;
    }
  }

  moveFighter(actor, dx, dy, dt, actor.guard ? 0.42 : 0.9);
  actor.facing = target.x >= actor.x ? 1 : -1;

  if (dist < 104 && actor.attackCooldown <= 0 && actor.stunned <= 0 && Math.random() < 0.7 * dt) {
    const roll = Math.random();
    startAttack(actor, roll < 0.24 ? "body" : roll < 0.58 ? "hook" : "jab");
  }
}

function moveFighter(fighter, dx, dy, dt, multiplier) {
  if (fighter.stunned > 0) {
    dx = 0;
    dy = 0;
  }
  const length = Math.hypot(dx, dy) || 1;
  const fatigue = 0.58 + 0.42 * clamp(fighter.stamina / Math.max(1, fighter.staminaCap), 0, 1);
  const rockedDrag = fighter.rocked > 0 ? 0.62 : 1;
  const speed = (128 + fighter.speed * 8) * multiplier * fatigue * rockedDrag;
  const attackDrag = fighter.attack ? 0.44 : 1;
  fighter.x += (dx / length) * speed * attackDrag * dt;
  fighter.y += (dy / length) * speed * attackDrag * dt;
  fighter.x = clamp(fighter.x, RING.left + 36, RING.right - 36);
  fighter.y = clamp(fighter.y, RING.top + 38, RING.bottom - 12);
}

function separateFighters() {
  const dx = fighters[1].x - fighters[0].x;
  const dy = (fighters[1].y - fighters[0].y) * 1.15;
  const dist = Math.hypot(dx, dy);
  if (dist >= MIN_FIGHTER_SPACE) return;

  const nx = dist > 0.01 ? dx / dist : fighters[0].facing;
  const ny = dist > 0.01 ? dy / dist : 0;
  const overlap = MIN_FIGHTER_SPACE - dist;
  const firstShare = fighters[1].attack ? 0.64 : 0.5;
  const secondShare = fighters[0].attack ? 0.64 : 0.5;
  const totalShare = firstShare + secondShare;

  fighters[0].x -= nx * overlap * (firstShare / totalShare);
  fighters[1].x += nx * overlap * (secondShare / totalShare);
  fighters[0].y -= (ny / 1.15) * overlap * (firstShare / totalShare);
  fighters[1].y += (ny / 1.15) * overlap * (secondShare / totalShare);

  fighters.forEach((fighter) => {
    fighter.x = clamp(fighter.x, RING.left + 36, RING.right - 36);
    fighter.y = clamp(fighter.y, RING.top + 38, RING.bottom - 12);
  });
}

function updateFighter(actor, target, dt) {
  actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
  actor.hitFlash = Math.max(0, actor.hitFlash - dt);
  actor.stunned = Math.max(0, actor.stunned - dt);
  actor.rocked = Math.max(0, actor.rocked - dt);
  actor.comboTimer = Math.max(0, actor.comboTimer - dt);
  if (actor.comboTimer <= 0) actor.combo = 0;

  if (!actor.guard && actor.block < actor.maxBlock) {
    actor.block = Math.min(actor.maxBlock, actor.block + (18 + actor.speed * 1.6) * dt);
  }
  if (!actor.attack && actor.staminaCap < actor.maxStamina) {
    actor.staminaCap = Math.min(actor.maxStamina, actor.staminaCap + 2.2 * dt);
  }
  if (!actor.guard && !actor.attack && actor.stunned <= 0) {
    const bodyBonus = 0.72 + bodyPercent(actor) * 0.28;
    actor.stamina = Math.min(actor.staminaCap, actor.stamina + (17 + actor.speed * 0.7) * bodyBonus * dt);
  }

  if (!actor.attack) return;
  actor.attack.elapsed += dt;
  const attack = actor.attack;

  if (!attack.didHit && attack.elapsed >= attack.hitAt) {
    attack.didHit = true;
    resolveHit(actor, target, attack);
  }

  if (attack.elapsed >= attack.duration) {
    actor.attack = null;
  }
}

function resolveHit(actor, target, attack) {
  const dx = target.x - actor.x;
  const dy = (target.y - actor.y) * 1.25;
  const inFront = Math.sign(dx || actor.facing) === actor.facing || Math.abs(dx) < 24;
  const closeEnough = Math.hypot(dx, dy) <= attack.range;

  if (!inFront || !closeEnough) {
    addFloater(actor.x + actor.facing * 58, actor.y - 94, "MISS", "#fff7e8");
    return;
  }

  let damage = attack.damage * (0.74 + 0.48 * staminaPercent(actor));
  let blocked = false;
  let blockBroken = false;
  const guardFacing = Math.sign(actor.x - target.x || target.facing) === target.facing || Math.abs(dx) < 28;
  if (target.guard && target.block > 0 && target.stamina > 0 && guardFacing) {
    blocked = true;
    const blockBefore = target.block;
    const guardCost = attack.type === "hook" ? 15 : attack.type === "body" ? 12 : 8;
    target.block = Math.max(0, target.block - attack.blockDamage);
    target.stamina = Math.max(0, target.stamina - guardCost);
    blockBroken = blockBefore > 0 && target.block <= 0;
    damage *= blockBroken ? 0.68 : attack.type === "hook" ? 0.4 : attack.type === "body" ? 0.46 : 0.24;
    if (blockBroken) {
      target.guard = false;
      target.stunned = Math.max(target.stunned, 0.18);
    }
  }

  const crit = Math.random() < 0.06;
  if (crit) damage *= 1.42;
  damage = Math.max(2, Math.round(damage));

  if (attack.target === "body") {
    target.bodyHealth = Math.max(0, target.bodyHealth - damage);
    target.stamina = Math.max(0, target.stamina - Math.round(attack.staminaDamage * (blocked ? 0.45 : 1)));
    target.staminaCap = Math.max(target.maxStamina * 0.35, target.staminaCap - (blocked ? 0.9 : 2.6));
  } else {
    target.headHealth = Math.max(0, target.headHealth - damage);
    target.stamina = Math.max(0, target.stamina - Math.round(attack.staminaDamage * (blocked ? 0.35 : 1)));
  }
  updateHealthTotal(target);
  target.hitFlash = 0.16;

  if (!blocked || blockBroken) {
    const headDanger = attack.target === "head" && (crit || damage >= 18 || headPercent(target) < 0.3);
    const bodyDanger = attack.target === "body" && (damage >= 17 || bodyPercent(target) < 0.28);
    if (headDanger) {
      target.rocked = Math.max(target.rocked, attack.type === "hook" ? 1.8 : 1.1);
      target.stunned = Math.max(target.stunned, attack.type === "hook" ? 0.28 : 0.14);
    } else if (bodyDanger) {
      target.rocked = Math.max(target.rocked, 0.9);
      target.stunned = Math.max(target.stunned, 0.16);
    } else {
      target.stunned = Math.max(target.stunned, attack.type === "hook" ? 0.12 : 0.05);
    }
  }

  target.x += actor.facing * attack.knockback * (blocked ? 0.35 : 1);
  target.x = clamp(target.x, RING.left + 36, RING.right - 36);

  const color = blocked ? "#79d1a2" : crit ? "#fff0a8" : "#f26b55";
  const label = blockBroken ? "BLOCK BREAK" : blocked ? "BLOCK" : attack.target === "body" ? `BODY ${damage}` : String(damage);
  addFloater(target.x, target.y - 122, label, color);
  burst(target.x - actor.facing * 16, target.y - (attack.target === "body" ? 62 : 82), color, crit ? 16 : 9);
  screenShake = Math.max(screenShake, attack.type === "hook" ? 8 : 4);

  actor.combo += 1;
  actor.comboTimer = 2.1;
}

function finishMatch(winner, method) {
  if (activeMode !== "fight") return;
  activeMode = "result";
  const localWon = winner === fighters[localIndex];
  resultTitle = localWon ? "You Win" : "You Lose";
  resultSubtitle = `${winner.name} wins by ${method}.`;
  pushFeed(resultSubtitle);
  sendStateNow();
}

function finishDecision() {
  const scores = fighters.map((fighter) => {
    return healthPercent(fighter) * 0.7 + staminaPercent(fighter) * 0.18 + blockPercent(fighter) * 0.12;
  });
  finishMatch(scores[0] >= scores[1] ? fighters[0] : fighters[1], "decision");
}

function updateHealthTotal(fighter) {
  fighter.maxHealth = Math.round(fighter.maxHeadHealth * 0.68 + fighter.maxBodyHealth * 0.32);
  fighter.health = Math.round(fighter.headHealth * 0.68 + fighter.bodyHealth * 0.32);
}

function healthPercent(fighter) {
  return fighter.maxHealth ? fighter.health / fighter.maxHealth : 0;
}

function headPercent(fighter) {
  return fighter.maxHeadHealth ? fighter.headHealth / fighter.maxHeadHealth : 0;
}

function bodyPercent(fighter) {
  return fighter.maxBodyHealth ? fighter.bodyHealth / fighter.maxBodyHealth : 0;
}

function staminaPercent(fighter) {
  return fighter.maxStamina ? fighter.stamina / fighter.maxStamina : 0;
}

function blockPercent(fighter) {
  return fighter.maxBlock ? fighter.block / fighter.maxBlock : 0;
}

function isFighterOut(fighter) {
  return fighter.headHealth <= 0 || fighter.bodyHealth <= 0 || fighter.health <= 0;
}

function createLobby() {
  closeNetwork();
  if (!window.Peer) {
    pushFeed("Multiplayer library did not load. Check your internet connection and refresh.");
    return;
  }

  const code = randomCode();
  network.code = code;
  network.connecting = true;
  playMode = "pvp-host";
  localIndex = 0;
  activeMode = "waiting";
  ui.lobbyCode.textContent = code;
  ui.statusLabel.textContent = "Creating lobby";
  pushFeed(`Lobby ${code} created. Share the code with your friend.`);

  network.peer = new Peer(`${PEER_PREFIX}${code}`);
  network.peer.on("open", () => {
    network.connecting = false;
    ui.statusLabel.textContent = "Waiting for friend";
    pushFeed("Waiting for a player to join.");
    updateUi();
  });
  network.peer.on("connection", (conn) => {
    if (network.conn && network.conn.open) {
      conn.close();
      return;
    }
    setupHostConnection(conn);
  });
  network.peer.on("error", (error) => {
    network.connecting = false;
    ui.statusLabel.textContent = "Lobby error";
    pushFeed(`Lobby error: ${cleanError(error)}`);
    updateUi();
  });
  updateUi();
}

function joinLobby() {
  const code = cleanCode(ui.joinCode.value);
  if (!code) {
    pushFeed("Enter a lobby code first.");
    return;
  }
  closeNetwork();
  if (!window.Peer) {
    pushFeed("Multiplayer library did not load. Check your internet connection and refresh.");
    return;
  }

  network.code = code;
  network.connecting = true;
  playMode = "pvp-guest";
  localIndex = 1;
  activeMode = "waiting";
  ui.lobbyCode.textContent = code;
  ui.statusLabel.textContent = "Joining lobby";
  pushFeed(`Joining lobby ${code}.`);

  network.peer = new Peer();
  network.peer.on("open", () => {
    setupGuestConnection(network.peer.connect(`${PEER_PREFIX}${code}`, { reliable: true }));
  });
  network.peer.on("error", (error) => {
    network.connecting = false;
    ui.statusLabel.textContent = "Join failed";
    pushFeed(`Join error: ${cleanError(error)}`);
    updateUi();
  });
  updateUi();
}

function setupHostConnection(conn) {
  network.conn = conn;
  conn.on("open", () => {
    network.connected = true;
    network.connecting = false;
    ui.statusLabel.textContent = "Friend connected";
    pushFeed("Friend joined. Host can start the match.");
    sendNet({ type: "hello", state: serializeState() });
    updateUi();
  });
  conn.on("data", (message) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "input") {
      Object.assign(remoteInput, sanitizeInput(message.input));
      if (Array.isArray(message.attacks)) remoteAttackQueue.push(...message.attacks.filter(isAttackType));
    }
    if (message.type === "restart-request") {
      pushFeed("Friend wants a rematch.");
    }
  });
  conn.on("close", () => {
    network.connected = false;
    ui.statusLabel.textContent = "Friend left";
    pushFeed("Friend disconnected.");
    updateUi();
  });
}

function setupGuestConnection(conn) {
  network.conn = conn;
  conn.on("open", () => {
    network.connected = true;
    network.connecting = false;
    ui.statusLabel.textContent = "Connected";
    pushFeed("Connected. Waiting for host to start.");
    sendInputNow();
    updateUi();
  });
  conn.on("data", (message) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "hello" && message.state) applyState(message.state);
    if (message.type === "state") applyState(message.state);
  });
  conn.on("close", () => {
    network.connected = false;
    ui.statusLabel.textContent = "Disconnected";
    pushFeed("Lobby disconnected.");
    updateUi();
  });
}

function closeNetwork() {
  if (network.conn) network.conn.close();
  if (network.peer) network.peer.destroy();
  network.peer = null;
  network.conn = null;
  network.code = "";
  network.connected = false;
  network.connecting = false;
  ui.lobbyCode.textContent = "-----";
}

function leaveLobby() {
  closeNetwork();
  playMode = "ai";
  localIndex = 0;
  activeMode = "menu";
  resultTitle = "";
  resultSubtitle = "";
  ui.statusLabel.textContent = "Pick a mode";
  pushFeed("Left multiplayer.");
  updateUi();
}

function sendInputNow() {
  if (playMode !== "pvp-guest" || !network.connected) return;
  const attacks = localAttackQueue.splice(0, localAttackQueue.length);
  sendNet({ type: "input", input: sanitizeInput(input), attacks });
  inputSendTimer = 0.05;
}

function sendStateNow() {
  if (playMode !== "pvp-host" || !network.connected) return;
  sendNet({ type: "state", state: serializeState() });
  netSendTimer = 0.05;
}

function sendNet(message) {
  if (!network.conn || !network.conn.open) return;
  network.conn.send(message);
}

function serializeState() {
  return {
    activeMode,
    roundTime,
    resultTitle,
    resultSubtitle,
    fighters: fighters.map(serializeFighter),
  };
}

function serializeFighter(fighter) {
  return {
    name: fighter.name,
    x: fighter.x,
    y: fighter.y,
    side: fighter.side,
    color: fighter.color,
    shorts: fighter.shorts,
    glove: fighter.glove,
    maxHealth: fighter.maxHealth,
    health: fighter.health,
    maxHeadHealth: fighter.maxHeadHealth,
    headHealth: fighter.headHealth,
    maxBodyHealth: fighter.maxBodyHealth,
    bodyHealth: fighter.bodyHealth,
    maxStamina: fighter.maxStamina,
    staminaCap: fighter.staminaCap,
    stamina: fighter.stamina,
    maxBlock: fighter.maxBlock,
    block: fighter.block,
    power: fighter.power,
    speed: fighter.speed,
    facing: fighter.facing,
    guard: fighter.guard,
    attack: fighter.attack,
    attackCooldown: fighter.attackCooldown,
    hitFlash: fighter.hitFlash,
    stunned: fighter.stunned,
    rocked: fighter.rocked,
    combo: fighter.combo,
    comboTimer: fighter.comboTimer,
  };
}

function applyState(state) {
  if (!state || !Array.isArray(state.fighters)) return;
  activeMode = state.activeMode || activeMode;
  roundTime = Number.isFinite(state.roundTime) ? state.roundTime : roundTime;
  resultTitle = state.resultTitle || "";
  resultSubtitle = state.resultSubtitle || "";
  state.fighters.slice(0, 2).forEach((source, index) => {
    Object.assign(fighters[index], source);
  });
  updateUi();
}

function sanitizeInput(source) {
  return {
    up: Boolean(source?.up),
    down: Boolean(source?.down),
    left: Boolean(source?.left),
    right: Boolean(source?.right),
    guard: Boolean(source?.guard),
  };
}

function isAttackType(type) {
  return type === "jab" || type === "hook" || type === "body";
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function cleanCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

function cleanError(error) {
  return String(error?.message || error || "unknown error").replace(`${PEER_PREFIX}${network.code}`, "this code");
}

async function copyLobbyLink() {
  if (!network.code) {
    pushFeed("Create a lobby first.");
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("join", network.code);
  const text = url.href;
  try {
    await navigator.clipboard.writeText(text);
    pushFeed("Lobby link copied.");
  } catch {
    pushFeed(`Share code ${network.code}.`);
  }
}

function pushFeed(text) {
  const item = document.createElement("div");
  item.className = "feed-item";
  item.textContent = text;
  ui.feed.prepend(item);
  while (ui.feed.children.length > 7) {
    ui.feed.lastElementChild.remove();
  }
}

function updateUi() {
  const local = fighters[localIndex];
  const opponent = fighters[localIndex === 0 ? 1 : 0];

  ui.localName.textContent = local.name;
  ui.modeText.textContent = activeMode === "fight" ? "Fight" : activeMode === "waiting" ? "Lobby" : activeMode === "result" ? "Result" : "Menu";
  ui.healthText.textContent = `${Math.ceil(local.headHealth)} / ${local.maxHeadHealth}`;
  ui.bodyText.textContent = `${Math.ceil(local.bodyHealth)} / ${local.maxBodyHealth}`;
  ui.blockText.textContent = `${Math.ceil(local.block)} / ${local.maxBlock}`;
  ui.staminaText.textContent = `${Math.ceil(local.stamina)} / ${Math.ceil(local.staminaCap)}`;
  ui.healthBar.style.width = `${clamp(headPercent(local) * 100, 0, 100)}%`;
  ui.bodyBar.style.width = `${clamp(bodyPercent(local) * 100, 0, 100)}%`;
  ui.blockBar.style.width = `${clamp(blockPercent(local) * 100, 0, 100)}%`;
  ui.staminaBar.style.width = `${clamp(staminaPercent(local) * 100, 0, 100)}%`;
  ui.roleText.textContent = playMode === "pvp-host" ? "Host" : playMode === "pvp-guest" ? "Guest" : "Solo";
  ui.comboText.textContent = `${local.combo}x`;
  ui.enemyText.textContent = playMode === "ai" ? "AI" : opponent.name;
  ui.clockText.textContent = formatClock(roundTime);

  if (playMode === "pvp-host") {
    ui.startBtn.textContent = network.connected ? "Start PVP Match" : "Waiting";
  } else if (playMode === "pvp-guest") {
    ui.startBtn.textContent = "Host Starts";
  } else {
    ui.startBtn.textContent = activeMode === "fight" ? "Fighting" : "Start AI Match";
  }
  ui.startBtn.disabled = playMode === "pvp-guest" || (playMode === "pvp-host" && !network.connected);
  ui.restartBtn.disabled = activeMode === "fight" && playMode === "pvp-guest";
}

function draw() {
  resizeCanvas();
  const shakeX = (Math.random() - 0.5) * screenShake;
  const shakeY = (Math.random() - 0.5) * screenShake;

  ctx.save();
  ctx.setTransform(
    (canvas.width / dpr / WORLD.width) * dpr,
    0,
    0,
    (canvas.height / dpr / WORLD.height) * dpr,
    shakeX * dpr,
    shakeY * dpr
  );

  drawBackdrop();
  drawRing();
  [...fighters].sort((a, b) => a.y - b.y).forEach(drawFighter);
  drawParticles();
  drawFloaters();
  drawFightHud();
  drawCanvasStatus();
  ctx.restore();
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(320, Math.round(rect.width * dpr));
  const height = Math.max(180, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function drawBackdrop() {
  const wall = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  wall.addColorStop(0, "#111111");
  wall.addColorStop(0.45, "#2a1716");
  wall.addColorStop(1, "#101715");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(255, 247, 232, 0.06)";
  for (let i = 0; i < 30; i += 1) {
    const x = 18 + i * 34;
    const h = 24 + ((i * 19) % 28);
    ctx.fillRect(x, 86 - h * 0.35, 18, h);
  }

  ctx.fillStyle = "rgba(232, 185, 35, 0.2)";
  ctx.fillRect(0, 96, WORLD.width, 8);
  ctx.fillStyle = "rgba(20, 155, 147, 0.18)";
  ctx.fillRect(0, 119, WORLD.width, 5);
}

function drawRing() {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(116, 154);
  ctx.lineTo(844, 154);
  ctx.lineTo(898, 454);
  ctx.lineTo(64, 454);
  ctx.closePath();
  const mat = ctx.createLinearGradient(0, 154, 0, 454);
  mat.addColorStop(0, "#f0cf7a");
  mat.addColorStop(0.58, "#d9a64a");
  mat.addColorStop(1, "#a96c34");
  ctx.fillStyle = mat;
  ctx.fill();

  ctx.strokeStyle = "rgba(83, 45, 28, 0.55)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i += 1) {
    const y = 186 + i * 38;
    ctx.beginPath();
    ctx.moveTo(126 - i * 7, y);
    ctx.lineTo(834 + i * 7, y);
    ctx.stroke();
  }
  drawRopes();
  ctx.restore();
}

function drawRopes() {
  const posts = [
    [104, 150],
    [856, 150],
    [73, 454],
    [887, 454],
  ];
  ctx.lineCap = "round";
  [156, 182, 208].forEach((offset, index) => {
    ctx.strokeStyle = index === 1 ? "#fff7e8" : "#d63b34";
    ctx.lineWidth = index === 1 ? 4 : 6;
    ctx.beginPath();
    ctx.moveTo(104, offset);
    ctx.lineTo(856, offset);
    ctx.stroke();
  });

  [270, 330, 390].forEach((y, index) => {
    ctx.strokeStyle = index === 1 ? "#fff7e8" : "#149b93";
    ctx.lineWidth = index === 1 ? 4 : 6;
    ctx.beginPath();
    ctx.moveTo(86, y);
    ctx.lineTo(874, y);
    ctx.stroke();
  });

  posts.forEach(([x, y]) => {
    ctx.fillStyle = "#29201b";
    ctx.fillRect(x - 8, y - 24, 16, 62);
    ctx.fillStyle = "#e8b923";
    ctx.fillRect(x - 11, y - 30, 22, 12);
  });
}

function drawFighter(fighter) {
  const scale = 0.86 + (fighter.y - RING.top) / 520;
  const x = fighter.x;
  const y = fighter.y;
  const facing = fighter.facing;
  const flash = fighter.hitFlash > 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);

  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 7, 45, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fighter.shorts;
  ctx.fillRect(-21, -62, 42, 36);
  ctx.fillStyle = flash ? "#fff2ce" : fighter.color;
  roundedRect(-18, -106, 36, 48, 8);
  ctx.fill();

  ctx.fillStyle = "#191919";
  roundedRect(-18, -28, 13, 36, 5);
  ctx.fill();
  roundedRect(5, -28, 13, 36, 5);
  ctx.fill();

  ctx.fillStyle = fighter.color;
  ctx.beginPath();
  ctx.arc(0, -128, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.arc(7, -132, 3, 0, Math.PI * 2);
  ctx.fill();

  drawArms(fighter);
  ctx.restore();
  drawNameplate(fighter);
}

function drawArms(fighter) {
  const attack = fighter.attack;
  const progress = attack ? Math.min(1, attack.elapsed / attack.duration) : 0;
  const punch = attack ? Math.sin(progress * Math.PI) : 0;
  const guard = fighter.guard;
  const bodyPunch = attack?.target === "body";

  const leadX = guard ? 20 : 20 + punch * (attack?.type === "hook" ? 42 : bodyPunch ? 44 : 56);
  const leadY = guard ? -106 : bodyPunch ? -66 + punch * 10 : -88 - punch * (attack?.type === "hook" ? 12 : 4);
  const rearX = guard ? 8 : -22 + punch * (attack?.type === "hook" ? 24 : 8);
  const rearY = guard ? -118 : -86;

  ctx.strokeStyle = fighter.color;
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(14, -92);
  ctx.lineTo(leadX, leadY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-14, -92);
  ctx.lineTo(rearX, rearY);
  ctx.stroke();

  ctx.fillStyle = fighter.glove;
  ctx.beginPath();
  ctx.arc(leadX, leadY, attack?.type === "hook" ? 14 : 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(rearX, rearY, 12, 0, Math.PI * 2);
  ctx.fill();
}

function drawNameplate(fighter) {
  const width = 90;
  const pct = healthPercent(fighter);
  ctx.save();
  ctx.translate(fighter.x - width / 2, fighter.y - 152);
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  roundedRect(0, 0, width, 20, 6);
  ctx.fill();
  ctx.fillStyle = fighter === fighters[0] ? "#149b93" : "#d63b34";
  roundedRect(4, 4, Math.max(0, (width - 8) * pct), 12, 5);
  ctx.fill();
  ctx.restore();
}

function drawParticles() {
  particles.forEach((p) => {
    const pct = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, pct);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * pct, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

function drawFloaters() {
  ctx.save();
  ctx.font = "800 20px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  floaters.forEach((f) => {
    const pct = 1 - f.age / f.life;
    ctx.globalAlpha = Math.max(0, pct);
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillText(f.text, f.x + 2, f.y + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawFightHud() {
  drawFighterHud(fighters[0], 44, 20, 316, false);
  drawFighterHud(fighters[1], 600, 20, 316, true);

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
  roundedRect(420, 20, 120, 46, 8);
  ctx.fill();
  ctx.fillStyle = "#fff7e8";
  ctx.font = "900 25px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(formatClock(roundTime), 480, 43);
  ctx.restore();
}

function drawFighterHud(fighter, x, y, width, mirror) {
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  roundedRect(x - 12, y - 8, width + 24, 94, 8);
  ctx.fill();

  ctx.textAlign = mirror ? "right" : "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff7e8";
  ctx.font = "900 15px Inter, system-ui, sans-serif";
  ctx.fillText(fighter.name, mirror ? x + width : x, y + 2);

  drawHudMeter("HEAD", headPercent(fighter), x, y + 18, width, "#e2463d", mirror);
  drawHudMeter("BODY", bodyPercent(fighter), x, y + 34, width, "#e96c35", mirror);
  drawHudCapMeter("STA", fighter.stamina, fighter.staminaCap, fighter.maxStamina, x, y + 50, width, "#149b93", mirror);
  drawHudMeter("BLK", blockPercent(fighter), x, y + 66, width, "#9eb7ff", mirror);

  if (fighter.rocked > 0) {
    ctx.fillStyle = "#fff0a8";
    ctx.font = "900 13px Inter, system-ui, sans-serif";
    ctx.fillText("ROCKED", mirror ? x + width : x, y + 88);
  }
  ctx.restore();
}

function drawHudMeter(label, pct, x, y, width, color, mirror) {
  const fill = clamp(pct, 0, 1) * width;
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  roundedRect(x, y, width, 10, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundedRect(mirror ? x + width - fill : x, y, fill, 10, 5);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 247, 232, 0.76)";
  ctx.font = "800 9px Inter, system-ui, sans-serif";
  ctx.textAlign = mirror ? "left" : "right";
  ctx.fillText(label, mirror ? x - 7 : x + width + 7, y + 5);
}

function drawHudCapMeter(label, value, cap, max, x, y, width, color, mirror) {
  const capFill = clamp(cap / Math.max(1, max), 0, 1) * width;
  const fill = clamp(value / Math.max(1, max), 0, 1) * width;
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  roundedRect(x, y, width, 10, 5);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 247, 232, 0.18)";
  roundedRect(mirror ? x + width - capFill : x, y, capFill, 10, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundedRect(mirror ? x + width - fill : x, y, fill, 10, 5);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 247, 232, 0.76)";
  ctx.font = "800 9px Inter, system-ui, sans-serif";
  ctx.textAlign = mirror ? "left" : "right";
  ctx.fillText(label, mirror ? x - 7 : x + width + 7, y + 5);
}

function drawCanvasStatus() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (activeMode === "menu") {
    drawOverlayText("Lobby Boxing", "Create a lobby, join a code, or fight AI");
  } else if (activeMode === "waiting") {
    drawOverlayText("Lobby Ready", network.code ? `Code ${network.code}` : "Waiting for a code");
  } else if (activeMode === "result") {
    drawOverlayText(resultTitle, resultSubtitle);
  }
  ctx.restore();
}

function drawOverlayText(title, subtitle) {
  const boxX = 276;
  const boxY = 106;
  const boxW = 408;
  const boxH = 86;
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  roundedRect(boxX, boxY, boxW, boxH, 8);
  ctx.fill();
  ctx.fillStyle = "#fff7e8";
  ctx.font = "900 34px Inter, system-ui, sans-serif";
  ctx.fillText(title, WORLD.width / 2, boxY + 32);
  ctx.fillStyle = "rgba(255, 247, 232, 0.78)";
  ctx.font = "700 15px Inter, system-ui, sans-serif";
  ctx.fillText(subtitle, WORLD.width / 2, boxY + 66);
}

function roundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 170,
      vy: -80 - Math.random() * 90,
      life: 0.34 + Math.random() * 0.18,
      age: 0,
      color,
      size: 3 + Math.random() * 4,
    });
  }
}

function addFloater(x, y, text, color) {
  floaters.push({ x, y, text, color, age: 0, life: 0.78 });
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 280 * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }

  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const f = floaters[i];
    f.age += dt;
    f.y -= 44 * dt;
    if (f.age >= f.life) floaters.splice(i, 1);
  }

  screenShake = Math.max(0, screenShake - 38 * dt);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, (a.y - b.y) * 1.25);
}

function loop(timestamp) {
  const dt = Math.min(0.033, (timestamp - lastTime) / 1000 || 0);
  lastTime = timestamp;
  if (activeMode === "fight") updateFight(dt);
  draw();
  updateUi();
  requestAnimationFrame(loop);
}

function bindControls() {
  const keyMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    W: "up",
    s: "down",
    S: "down",
    a: "left",
    A: "left",
    d: "right",
    D: "right",
    " ": "guard",
    l: "guard",
    L: "guard",
  };

  document.addEventListener("keydown", (event) => {
    if (event.repeat && ["j", "J", "k", "K", "u", "U"].includes(event.key)) return;
    if (event.key === "j" || event.key === "J") {
      event.preventDefault();
      queueAttack("jab");
      return;
    }
    if (event.key === "k" || event.key === "K") {
      event.preventDefault();
      queueAttack("hook");
      return;
    }
    if (event.key === "u" || event.key === "U") {
      event.preventDefault();
      queueAttack("body");
      return;
    }
    const action = keyMap[event.key];
    if (action) {
      event.preventDefault();
      input[action] = true;
      setButtonState(action, true);
      if (playMode === "pvp-guest") sendInputNow();
    }
  });

  document.addEventListener("keyup", (event) => {
    const action = keyMap[event.key];
    if (action) {
      event.preventDefault();
      input[action] = false;
      setButtonState(action, false);
      if (playMode === "pvp-guest") sendInputNow();
    }
  });

  document.querySelectorAll("[data-control]").forEach((button) => {
    const control = button.dataset.control;
    const set = (active) => {
      input[control] = active;
      button.classList.toggle("is-down", active);
      if (playMode === "pvp-guest") sendInputNow();
    };
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      set(true);
    });
    button.addEventListener("pointerup", () => set(false));
    button.addEventListener("pointercancel", () => set(false));
    button.addEventListener("lostpointercapture", () => set(false));
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      queueAttack(button.dataset.action);
      button.classList.add("is-down");
      window.setTimeout(() => button.classList.remove("is-down"), 120);
    });
  });

  ui.aiBtn.addEventListener("click", startAiMatch);
  ui.hostBtn.addEventListener("click", createLobby);
  ui.joinBtn.addEventListener("click", joinLobby);
  ui.leaveBtn.addEventListener("click", leaveLobby);
  ui.copyBtn.addEventListener("click", copyLobbyLink);
  ui.startBtn.addEventListener("click", () => (playMode === "pvp-host" ? startHostMatch() : startAiMatch()));
  ui.restartBtn.addEventListener("click", restartMatch);
  ui.joinCode.addEventListener("input", () => {
    ui.joinCode.value = cleanCode(ui.joinCode.value);
  });
}

function setButtonState(control, active) {
  document.querySelectorAll(`[data-control="${control}"]`).forEach((button) => {
    button.classList.toggle("is-down", active);
  });
}

function autoJoinFromUrl() {
  const code = cleanCode(new URLSearchParams(window.location.search).get("join"));
  if (!code) return;
  ui.joinCode.value = code;
  window.setTimeout(joinLobby, 300);
}

fighters.forEach(resetFighter);
bindControls();
pushFeed("Fight AI, create a lobby, or join with a code. No leveling, just matches.");
updateUi();
requestAnimationFrame(loop);
autoJoinFromUrl();
