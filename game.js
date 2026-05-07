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
  localBtn: document.getElementById("localBtn"),
  hostBtn: document.getElementById("hostBtn"),
  leaveBtn: document.getElementById("leaveBtn"),
  joinBtn: document.getElementById("joinBtn"),
  copyBtn: document.getElementById("copyBtn"),
  startBtn: document.getElementById("startBtn"),
  restartBtn: document.getElementById("restartBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  toggleHelpBtn: document.getElementById("toggleHelpBtn"),
  showHelpBtn: document.getElementById("showHelpBtn"),
  tutorialPanel: document.getElementById("tutorialPanel"),
  tutorialBody: document.getElementById("tutorialBody"),
  joinCode: document.getElementById("joinCode"),
  lobbyCode: document.getElementById("lobbyCode"),
  styleSelect: document.getElementById("styleSelect"),
  stylePreview: document.getElementById("stylePreview"),
  difficultySelect: document.getElementById("difficultySelect"),
  muteToggle: document.getElementById("muteToggle"),
  motionToggle: document.getElementById("motionToggle"),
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
  styleText: document.getElementById("styleText"),
  momentumText: document.getElementById("momentumText"),
  clockText: document.getElementById("clockText"),
  feed: document.getElementById("feed"),
};

const ARCHETYPES = {
  balanced: {
    label: "Balanced",
    head: 100,
    body: 118,
    stamina: 100,
    block: 80,
    power: 6,
    speed: 6,
    reach: 1,
    recovery: 1,
    counterBonus: 1.42,
    toughness: 1,
  },
  boxer: {
    label: "Out Boxer",
    head: 92,
    body: 110,
    stamina: 112,
    block: 72,
    power: 5.2,
    speed: 8.4,
    reach: 1.12,
    recovery: 1.18,
    counterBonus: 1.46,
    toughness: 0.95,
  },
  brawler: {
    label: "Brawler",
    head: 104,
    body: 116,
    stamina: 92,
    block: 76,
    power: 8.8,
    speed: 5,
    reach: 0.96,
    recovery: 0.9,
    counterBonus: 1.38,
    toughness: 1.05,
  },
  tank: {
    label: "Pressure Tank",
    head: 118,
    body: 132,
    stamina: 88,
    block: 100,
    power: 7,
    speed: 4.4,
    reach: 0.94,
    recovery: 0.82,
    counterBonus: 1.3,
    toughness: 1.2,
  },
  counter: {
    label: "Counter Specialist",
    head: 96,
    body: 112,
    stamina: 104,
    block: 86,
    power: 6.4,
    speed: 7.2,
    reach: 1.04,
    recovery: 1.1,
    counterBonus: 1.68,
    toughness: 0.98,
  },
};

const AI_STYLES = ["balanced", "boxer", "brawler", "tank", "counter"];
const STYLE_DESCRIPTIONS = {
  balanced: "Average stats. Good for learning spacing, blocking, and basic combos.",
  boxer: "Speed, reach, and stamina. Lower durability, so stay outside and jab.",
  brawler: "High power. Slower and more stamina-hungry, but scary up close.",
  tank: "Durable with strong block. Slow speed and recovery, built for pressure.",
  counter: "Strong counter damage and recovery. Best when slipping and punishing.",
};
const AI_DIFFICULTY = {
  easy: { label: "Easy", attack: 0.42, guard: 0.55, slip: 0.35, reaction: 1.35, punish: 0.55, spacing: 0.82 },
  normal: { label: "Normal", attack: 0.7, guard: 1, slip: 1, reaction: 1, punish: 1, spacing: 1 },
  hard: { label: "Hard", attack: 0.92, guard: 1.55, slip: 1.8, reaction: 0.72, punish: 1.65, spacing: 1.2 },
};
const INPUT_BUFFER = 0.15;
const MAX_REMOTE_ATTACKS = 3;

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

const secondInput = {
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
const pendingAttacks = [null, null];

let activeMode = "menu";
let playMode = "ai";
let localIndex = 0;
let roundTime = ROUND_LENGTH;
let resultTitle = "";
let resultSubtitle = "";
let lastTime = 0;
let screenShake = 0;
let hitStop = 0;
let screenFlash = 0;
let dpr = 1;
let netSendTimer = 0;
let inputSendTimer = 0;
let localStyle = "balanced";
let remoteStyle = "balanced";
let aiStyle = "brawler";
let aiDifficulty = "normal";
let paused = false;
let debugMode = false;
let tutorialVisible = true;
let audioMuted = false;
let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;
let hostRematchRequested = false;
let guestRematchRequested = false;
let resultBreakdown = "";
let audioContext = null;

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
    style: "balanced",
    styleLabel: "Balanced",
    power: 6,
    speed: 6,
    reach: 1,
    recovery: 1,
    counterBonus: 1.42,
    toughness: 1,
    facing: config.side === "left" ? 1 : -1,
    guard: false,
    attack: null,
    attackCooldown: 0,
    slipTimer: 0,
    evadeTimer: 0,
    slipCooldown: 0,
    slipDx: 0,
    slipDy: 0,
    slipCounterTimer: 0,
    vulnerable: 0,
    hitFlash: 0,
    aiTimer: 0,
    aiMove: "close",
    stunned: 0,
    rocked: 0,
    combo: 0,
    comboTimer: 0,
    lastAttackType: "",
    chainTimer: 0,
    momentum: 0,
  };
}

function resetFighter(fighter, index) {
  applyFighterStyle(fighter, styleForFighter(index));
  fighter.x = index === 0 ? 356 : 604;
  fighter.y = index === 0 ? 332 : 328;
  fighter.facing = index === 0 ? 1 : -1;
  fighter.headHealth = 100;
  fighter.bodyHealth = 118;
  fighter.staminaCap = 100;
  fighter.stamina = 100;
  fighter.block = 80;
  fighter.guard = false;
  fighter.attack = null;
  fighter.attackCooldown = 0;
  fighter.slipTimer = 0;
  fighter.evadeTimer = 0;
  fighter.slipCooldown = 0;
  fighter.slipDx = 0;
  fighter.slipDy = 0;
  fighter.slipCounterTimer = 0;
  fighter.vulnerable = 0;
  fighter.hitFlash = 0;
  fighter.aiTimer = 0.1;
  fighter.aiMove = "close";
  fighter.stunned = 0;
  fighter.rocked = 0;
  fighter.combo = 0;
  fighter.comboTimer = 0;
  fighter.lastAttackType = "";
  fighter.chainTimer = 0;
  fighter.momentum = 0;
  fighter.headHealth = fighter.maxHeadHealth;
  fighter.bodyHealth = fighter.maxBodyHealth;
  fighter.staminaCap = fighter.maxStamina;
  fighter.stamina = fighter.maxStamina;
  fighter.block = fighter.maxBlock;
  updateHealthTotal(fighter);
}

function styleForFighter(index) {
  if (playMode === "ai" && index !== localIndex) return aiStyle;
  if (playMode === "local") return index === 0 ? localStyle : remoteStyle;
  if (playMode === "pvp-host") return index === 0 ? localStyle : remoteStyle;
  if (playMode === "pvp-guest") return index === 1 ? localStyle : remoteStyle;
  return index === localIndex ? localStyle : aiStyle;
}

function applyFighterStyle(fighter, style) {
  const profile = ARCHETYPES[style] || ARCHETYPES.balanced;
  fighter.style = style;
  fighter.styleLabel = profile.label;
  fighter.maxHeadHealth = profile.head;
  fighter.maxBodyHealth = profile.body;
  fighter.maxStamina = profile.stamina;
  fighter.maxBlock = profile.block;
  fighter.power = profile.power;
  fighter.speed = profile.speed;
  fighter.reach = profile.reach;
  fighter.recovery = profile.recovery;
  fighter.counterBonus = profile.counterBonus;
  fighter.toughness = profile.toughness;
}

function resetMatch(modeLabel) {
  fighters.forEach(resetFighter);
  particles.length = 0;
  floaters.length = 0;
  localAttackQueue.length = 0;
  remoteAttackQueue.length = 0;
  pendingAttacks[0] = null;
  pendingAttacks[1] = null;
  roundTime = ROUND_LENGTH;
  resultTitle = "";
  resultSubtitle = "";
  resultBreakdown = "";
  paused = false;
  activeMode = "fight";
  const message = modeLabel === "pvp" ? "PVP match started." : modeLabel === "local" ? "Local 2P match started." : `AI match started against ${ARCHETYPES[aiStyle].label} on ${AI_DIFFICULTY[aiDifficulty].label}.`;
  pushFeed(message);
  hostRematchRequested = false;
  guestRematchRequested = false;
  if (playMode === "pvp-host" && network.connected) {
    sendNet({ type: "rematch-start", state: serializeState() });
  }
  sendStateNow();
  updateUi();
}

function startAiMatch() {
  syncLocalStyle();
  aiDifficulty = ui.difficultySelect.value;
  closeNetwork();
  playMode = "ai";
  localIndex = 0;
  aiStyle = AI_STYLES[Math.floor(Math.random() * AI_STYLES.length)];
  resetMatch("ai");
}

function startLocalMatch() {
  syncLocalStyle();
  closeNetwork();
  playMode = "local";
  localIndex = 0;
  remoteStyle = "brawler";
  resetMatch("local");
  pushFeed("Local 2P: P1 uses WASD + J/K/U/Shift/Space. P2 uses arrows + 1/2/3/Enter/0.");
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
    guestRematchRequested = true;
    pushFeed("Rematch request sent.");
    return;
  }
  if (playMode === "pvp-host") {
    hostRematchRequested = true;
    startHostMatch();
    return;
  }
  if (playMode === "local") {
    startLocalMatch();
    return;
  }
  startAiMatch();
}

function togglePause() {
  if (playMode === "pvp-host" || playMode === "pvp-guest") {
    pushFeed("Online matches cannot be paused.");
    return;
  }
  if (activeMode !== "fight") return;
  paused = !paused;
  ui.pauseBtn.textContent = paused ? "Resume" : "Pause";
  pushFeed(paused ? "Paused." : "Resumed.");
}

function queueAttack(type) {
  if (activeMode !== "fight") return;
  initAudio();
  queueAttackFor(localIndex, type, input);
  if (playMode === "pvp-guest") localAttackQueue.push(type);
  if (playMode === "pvp-guest") sendInputNow();
}

function queueAttackFor(index, type, controls = input) {
  if (!isAttackType(type)) return;
  pendingAttacks[index] = {
    type,
    ttl: INPUT_BUFFER,
    controls: sanitizeInput(controls),
  };
}

function updatePendingAttacks(dt) {
  pendingAttacks.forEach((pending, index) => {
    if (!pending) return;
    pending.ttl -= dt;
    if (pending.ttl <= 0) {
      pendingAttacks[index] = null;
      return;
    }
    const controls = index === 0 ? input : playMode === "local" ? secondInput : remoteInput;
    const executed = startAttack(fighters[index], pending.type, pending.controls || controls);
    const outOfGas = pending.type !== "slip" && fighters[index].attackCooldown <= 0 && fighters[index].stamina < attackConfig(pending.type, fighters[index]).stamina;
    if (executed || outOfGas) {
      pendingAttacks[index] = null;
    }
  });
}

function attackConfig(type, actor) {
  const power = actor.power;
  if (type === "body") {
    return {
      type,
      target: "body",
      stamina: 22,
      fatigue: 3.4,
      damage: 8 + power * 1.18,
      range: 78,
      duration: 0.36,
      hitAt: 0.19,
      cooldown: 0.45,
      knockback: 14,
      staminaDamage: 10 + power * 0.32,
      blockDamage: 13 + power * 0.7,
    };
  }
  if (type === "hook") {
    return {
      type,
      target: "head",
      stamina: 32,
      fatigue: 5,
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
    stamina: 14,
    fatigue: 1.6,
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

function startAttack(actor, type, controls = input) {
  if (type === "slip") return startSlip(actor, controls);
  const config = attackConfig(type, actor);
  config.range *= actor.reach;
  const chain = comboChain(actor, type);
  config.damage *= chain.damage;
  config.duration *= chain.duration;
  config.cooldown *= chain.cooldown / Math.max(0.7, actor.recovery);
  config.chainName = chain.name;
  applySpamTax(actor, config, type);
  if (actor.attack || actor.attackCooldown > 0 || actor.stamina < config.stamina || actor.stunned > 0) return false;
  actor.attack = {
    ...config,
    elapsed: 0,
    didHit: false,
  };
  actor.stamina -= config.stamina;
  actor.staminaCap = Math.max(actor.maxStamina * 0.42, actor.staminaCap - config.fatigue);
  actor.attackCooldown = config.cooldown;
  playSound(config.type === "hook" ? "hook" : config.type === "body" ? "body" : "jab");
  return true;
}

function startSlip(actor, controls = input) {
  if (actor.slipCooldown > 0 || actor.stamina < 14 || actor.attack || actor.stunned > 0) return false;
  let dx = 0;
  let dy = 0;
  if (controls.left) dx -= 1;
  if (controls.right) dx += 1;
  if (controls.up) dy -= 0.75;
  if (controls.down) dy += 0.75;
  if (!dx && !dy) dx = -actor.facing;
  const length = Math.hypot(dx, dy) || 1;
  actor.slipDx = dx / length;
  actor.slipDy = dy / length;
  actor.slipTimer = 0.22;
  actor.evadeTimer = 0.16;
  actor.slipCooldown = 0.72 / Math.max(0.75, actor.recovery);
  actor.stamina = Math.max(0, actor.stamina - 14);
  actor.staminaCap = Math.max(actor.maxStamina * 0.42, actor.staminaCap - 1.2);
  addFloater(actor.x, actor.y - 132, "SLIP", "#9eb7ff");
  playSound("slip");
  return true;
}

function comboChain(actor, nextType) {
  if (actor.chainTimer <= 0) return { name: "", damage: 1, duration: 1, cooldown: 1 };
  if (actor.lastAttackType === "jab" && nextType === "hook") {
    return { name: "JAB-HOOK", damage: 1.12, duration: 0.88, cooldown: 0.78 };
  }
  if (actor.lastAttackType === "body" && nextType === "hook") {
    return { name: "BODY-HOOK", damage: 1.22, duration: 0.96, cooldown: 0.9 };
  }
  if (actor.lastAttackType === "jab" && nextType === "body") {
    return { name: "JAB-BODY", damage: 1.08, duration: 0.9, cooldown: 0.82 };
  }
  return { name: "", damage: 1, duration: 1, cooldown: 1 };
}

function applySpamTax(actor, config, type) {
  const comboPressure = actor.comboTimer > 0 ? clamp(actor.combo, 0, 6) : 0;
  const repeated = actor.lastAttackType === type && actor.chainTimer > 0;
  const tax = 1 + comboPressure * 0.18 + (repeated ? 0.28 : 0);
  config.stamina = Math.round(config.stamina * tax);
  config.fatigue *= 1 + comboPressure * 0.22 + (repeated ? 0.36 : 0);
  config.cooldown *= 1 + comboPressure * 0.045;
}

function updateFight(dt) {
  if (playMode === "pvp-guest") {
    updateParticles(dt);
    inputSendTimer -= dt;
    if (inputSendTimer <= 0) sendInputNow();
    return;
  }

  roundTime = Math.max(0, roundTime - dt);

  while (remoteAttackQueue.length) {
    queueAttackFor(1, remoteAttackQueue.shift(), remoteInput);
  }
  updatePendingAttacks(dt);

  updateControlledFighter(fighters[0], fighters[1], localIndex === 0 ? input : remoteInput, dt);
  if (playMode === "pvp-host") {
    updateControlledFighter(fighters[1], fighters[0], localIndex === 1 ? input : remoteInput, dt);
  } else if (playMode === "local") {
    updateControlledFighter(fighters[1], fighters[0], secondInput, dt);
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
  if (actor.slipTimer > 0) {
    dx = actor.slipDx;
    dy = actor.slipDy;
    actor.guard = false;
  }
  moveFighter(actor, dx, dy, dt, actor.guard ? 0.48 : 1);
  actor.facing = target.x >= actor.x ? 1 : -1;
}

function updateAiFighter(actor, target, dt) {
  const diff = AI_DIFFICULTY[aiDifficulty] || AI_DIFFICULTY.normal;
  actor.aiTimer -= dt;

  if (actor.aiTimer <= 0) {
    const roll = Math.random();
    if (actor.stamina < 26 || actor.staminaCap < 48) {
      actor.aiMove = roll < 0.62 ? "back" : "guard";
    } else if (target.stamina < 28 || target.rocked > 0) {
      actor.aiMove = roll < 0.68 ? "close" : "circle";
    } else if (target.lastAttackType === "hook" && target.chainTimer > 0) {
      actor.aiMove = roll < 0.56 ? "guard" : "circle";
    } else {
      actor.aiMove = roll < 0.44 ? "close" : roll < 0.68 ? "circle" : roll < 0.88 ? "guard" : "back";
    }
    actor.aiTimer = (0.35 + Math.random() * 0.55) * diff.reaction;
  }

  const dist = distance(actor, target);
  const shouldGuard = actor.aiMove === "guard" || (target.attack && dist < 120 && Math.random() < 0.022 * diff.guard);
  actor.guard = shouldGuard && actor.stamina > 8 && actor.block > 0 && !actor.attack;
  if (actor.guard) actor.stamina = Math.max(0, actor.stamina - 11 * dt);

  if (target.attack?.type === "hook" && dist < 112 && actor.slipCooldown <= 0 && Math.random() < 0.018 * diff.slip) {
    startSlip(actor, { left: actor.facing > 0, right: actor.facing < 0, up: Math.random() < 0.5, down: false });
  }

  let dx = 0;
  let dy = 0;
  if (actor.stunned <= 0 && !actor.attack) {
    const towardX = Math.sign(target.x - actor.x);
    const towardY = Math.sign(target.y - actor.y);
    const desiredSpace = target.vulnerable > 0 ? 96 : 114 * diff.spacing;
    if (dist > desiredSpace || (actor.aiMove === "close" && dist > 88)) {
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
    if (actor.slipTimer > 0) {
      dx = actor.slipDx;
      dy = actor.slipDy;
    }
  }

  moveFighter(actor, dx, dy, dt, actor.guard ? 0.42 : 0.9);
  actor.facing = target.x >= actor.x ? 1 : -1;

  const punishChance = target.vulnerable > 0 ? diff.punish : 1;
  if (dist < 104 && actor.attackCooldown <= 0 && actor.stunned <= 0 && Math.random() < 0.7 * diff.attack * punishChance * dt) {
    const roll = Math.random();
    const pick = target.guard || target.stamina < 34 ? "body" : roll < 0.24 ? "body" : roll < 0.58 ? "hook" : "jab";
    startAttack(actor, pick);
  }
}

function moveFighter(fighter, dx, dy, dt, multiplier) {
  if (fighter.stunned > 0) {
    dx = 0;
    dy = 0;
  }
  const length = Math.hypot(dx, dy) || 1;
  const staminaRatio = clamp(fighter.stamina / Math.max(1, fighter.staminaCap), 0, 1);
  const fatigue = 0.46 + 0.54 * staminaRatio;
  const rockedDrag = fighter.rocked > 0 ? 0.62 : 1;
  const slipBoost = fighter.slipTimer > 0 ? 2.15 : 1;
  const edgeDrag = ringEdgeDrag(fighter, dx / length, dy / length);
  const speed = (128 + fighter.speed * 8) * multiplier * fatigue * rockedDrag * slipBoost * edgeDrag;
  const attackDrag = fighter.attack ? 0.44 : 1;
  fighter.x += (dx / length) * speed * attackDrag * dt;
  fighter.y += (dy / length) * speed * attackDrag * dt;
  fighter.x = clamp(fighter.x, RING.left + 36, RING.right - 36);
  fighter.y = clamp(fighter.y, RING.top + 38, RING.bottom - 12);
}

function ringEdgeDrag(fighter, dx, dy) {
  const nearLeft = fighter.x < RING.left + 58 && dx < 0;
  const nearRight = fighter.x > RING.right - 58 && dx > 0;
  const nearTop = fighter.y < RING.top + 58 && dy < 0;
  const nearBottom = fighter.y > RING.bottom - 32 && dy > 0;
  return nearLeft || nearRight || nearTop || nearBottom ? 0.52 : 1;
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
  actor.slipCooldown = Math.max(0, actor.slipCooldown - dt);
  actor.slipTimer = Math.max(0, actor.slipTimer - dt);
  actor.evadeTimer = Math.max(0, actor.evadeTimer - dt);
  actor.slipCounterTimer = Math.max(0, actor.slipCounterTimer - dt);
  actor.vulnerable = Math.max(0, actor.vulnerable - dt);
  actor.chainTimer = Math.max(0, actor.chainTimer - dt);
  actor.hitFlash = Math.max(0, actor.hitFlash - dt);
  actor.stunned = Math.max(0, actor.stunned - dt);
  actor.rocked = Math.max(0, actor.rocked - dt);
  actor.momentum *= Math.pow(0.22, dt);
  actor.comboTimer = Math.max(0, actor.comboTimer - dt);
  if (actor.comboTimer <= 0) actor.combo = 0;

  if (!actor.guard && actor.block < actor.maxBlock) {
    actor.block = Math.min(actor.maxBlock, actor.block + (18 + actor.speed * 1.6) * actor.recovery * dt);
  }
  if (!actor.attack && actor.staminaCap < actor.maxStamina) {
    actor.staminaCap = Math.min(actor.maxStamina, actor.staminaCap + 1.2 * actor.recovery * dt);
  }
  if (!actor.guard && !actor.attack && actor.stunned <= 0) {
    const bodyBonus = 0.72 + bodyPercent(actor) * 0.28;
    actor.stamina = Math.min(actor.staminaCap, actor.stamina + (10 + actor.speed * 0.45) * bodyBonus * actor.recovery * dt);
  }

  if (!actor.attack) return;
  actor.attack.elapsed += dt;
  const attack = actor.attack;

  if (!attack.didHit && attack.elapsed >= attack.hitAt) {
    attack.didHit = true;
    resolveHit(actor, target, attack);
  }

  if (attack.elapsed >= attack.duration) {
    if (!attack.didHit && attack.type === "hook") actor.vulnerable = Math.max(actor.vulnerable, 0.5);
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
    if (attack.type === "hook") actor.vulnerable = Math.max(actor.vulnerable, 0.5);
    return;
  }

  if (target.evadeTimer > 0) {
    target.slipCounterTimer = 0.5;
    actor.vulnerable = Math.max(actor.vulnerable, attack.type === "hook" ? 0.46 : 0.24);
    addFloater(target.x, target.y - 134, "SLIPPED", "#9eb7ff");
    addHitStop(0.035);
    return;
  }

  const counterHit = (target.attack && !target.guard) || target.vulnerable > 0;
  const slipCounter = actor.slipCounterTimer > 0;
  const pressure = ringPressure(target);
  let damage = attack.damage * attackPowerFactor(actor);
  if (counterHit) damage *= actor.counterBonus;
  if (slipCounter) damage *= 1.22;
  if (pressure.cornered) damage *= 1.16;
  else if (pressure.ropes) damage *= 1.08;
  damage /= target.toughness;
  let blocked = false;
  let blockBroken = false;
  const guardFacing = Math.sign(actor.x - target.x || target.facing) === target.facing || Math.abs(dx) < 28;
  if (target.guard && target.block > 0 && target.stamina > 0 && guardFacing) {
    blocked = true;
    const blockBefore = target.block;
    const guardCost = attack.type === "hook" ? 15 : attack.type === "body" ? 12 : 8;
    const exhaustionBreak = target.stamina < 24 ? 1.45 : 1;
    target.block = Math.max(0, target.block - attack.blockDamage * exhaustionBreak);
    target.stamina = Math.max(0, target.stamina - guardCost);
    blockBroken = blockBefore > 0 && target.block <= 0;
    damage *= blockBroken ? 0.68 : attack.type === "hook" ? 0.4 : attack.type === "body" ? 0.46 : 0.24;
    if (blockBroken) {
      target.guard = false;
      target.stunned = Math.max(target.stunned, 0.18);
      playSound("break");
    }
  }

  const crit = Math.random() < (counterHit ? 0.11 : 0.06);
  if (crit) damage *= 1.42;
  damage = Math.max(2, Math.round(damage));

  if (attack.target === "body") {
    target.bodyHealth = Math.max(0, target.bodyHealth - damage);
    target.stamina = Math.max(0, target.stamina - Math.round(attack.staminaDamage * (blocked ? 0.45 : 1)));
    target.staminaCap = Math.max(target.maxStamina * 0.35, target.staminaCap - (blocked ? 0.55 : 1.7));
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
    if (counterHit) {
      target.stunned = Math.max(target.stunned, 0.22);
      target.rocked = Math.max(target.rocked, 0.55);
    }
    if (pressure.cornered) target.stunned = Math.max(target.stunned, 0.14);
  }

  const pressureKnockback = pressure.ropes ? 0.45 : 1;
  target.x += actor.facing * attack.knockback * pressureKnockback * (blocked ? 0.35 : 1);
  target.y += Math.sign(target.y - actor.y || Math.random() - 0.5) * attack.knockback * 0.18 * pressureKnockback * (blocked ? 0.2 : 1);
  target.x = clamp(target.x, RING.left + 36, RING.right - 36);
  target.y = clamp(target.y, RING.top + 38, RING.bottom - 12);

  const color = blocked ? "#79d1a2" : counterHit ? "#fff0a8" : crit ? "#fff0a8" : "#f26b55";
  const prefix = blockBroken ? "BLOCK BREAK" : blocked ? "BLOCK" : counterHit ? "COUNTER" : pressure.cornered ? "CORNER" : pressure.ropes ? "ROPES" : attack.target === "body" ? "BODY" : "";
  const label = prefix ? `${prefix} ${blocked || blockBroken ? "" : damage}`.trim() : String(damage);
  addFloater(target.x, target.y - 122, label, color);
  if (attack.chainName && !blocked) addFloater(actor.x, actor.y - 146, attack.chainName, "#fff0a8");
  const impactX = target.x - actor.facing * 16;
  const impactY = target.y - (attack.target === "body" ? 62 : 82);
  burst(impactX, impactY, color, crit ? 16 : 9);
  hitSpark(impactX, impactY, color, blocked ? 0.65 : counterHit || crit ? 1.35 : 1);
  if (blocked && !blockBroken) playSound("block");
  if (!blocked) playSound("hit");
  addShake(attack.type === "hook" ? 11 : counterHit ? 8 : 4);
  addHitStop(counterHit ? 0.085 : attack.type === "hook" ? 0.055 : 0.035);
  addFlash(counterHit || crit ? 0.18 : 0.08);

  actor.combo += 1;
  actor.comboTimer = 2.1;
  actor.lastAttackType = attack.type;
  actor.chainTimer = 0.85;
  actor.momentum = clamp(actor.momentum + (counterHit ? 18 : 9), -100, 100);
  target.momentum = clamp(target.momentum - (counterHit ? 18 : 9), -100, 100);
}

function attackPowerFactor(actor) {
  const stamina = clamp(actor.stamina / Math.max(1, actor.staminaCap), 0, 1);
  return 0.18 + 0.82 * Math.pow(stamina, 1.45);
}

function ringPressure(fighter) {
  const nearLeft = fighter.x < RING.left + 64;
  const nearRight = fighter.x > RING.right - 64;
  const nearTop = fighter.y < RING.top + 56;
  const nearBottom = fighter.y > RING.bottom - 34;
  const ropeCount = [nearLeft, nearRight, nearTop, nearBottom].filter(Boolean).length;
  return {
    ropes: ropeCount > 0,
    cornered: ropeCount >= 2,
  };
}

function finishMatch(winner, method) {
  if (activeMode !== "fight") return;
  activeMode = "result";
  const localWon = winner === fighters[localIndex];
  resultTitle = method === "draw" ? "Draw" : localWon ? "You Win" : "You Lose";
  resultSubtitle = method === "draw" ? "The judges could not split it." : `${winner.name} wins by ${method}.`;
  pushFeed(resultSubtitle);
  playSound("result");
  sendStateNow();
}

function finishDecision() {
  const parts = fighters.map((fighter) => {
    const opponent = fighter === fighters[0] ? fighters[1] : fighters[0];
    const ringControl = ringPressure(opponent).cornered ? 0.06 : ringPressure(opponent).ropes ? 0.03 : 0;
    const momentumScore = clamp(fighter.momentum / 100, -0.08, 0.08);
    return {
      health: healthPercent(fighter) * 0.64,
      stamina: staminaPercent(fighter) * 0.16,
      block: blockPercent(fighter) * 0.1,
      ring: ringControl,
      momentum: momentumScore,
    };
  });
  const scores = parts.map((part) => part.health + part.stamina + part.block + part.ring + part.momentum);
  resultBreakdown = `Red ${scores[0].toFixed(2)} vs Blue ${scores[1].toFixed(2)} | Health ${parts[0].health.toFixed(2)}-${parts[1].health.toFixed(2)}, Stamina ${parts[0].stamina.toFixed(2)}-${parts[1].stamina.toFixed(2)}, Block ${parts[0].block.toFixed(2)}-${parts[1].block.toFixed(2)}, Ring ${parts[0].ring.toFixed(2)}-${parts[1].ring.toFixed(2)}, Momentum ${parts[0].momentum.toFixed(2)}-${parts[1].momentum.toFixed(2)}`;
  if (Math.abs(scores[0] - scores[1]) < 0.025) {
    finishMatch(fighters[localIndex], "draw");
  } else {
    finishMatch(scores[0] > scores[1] ? fighters[0] : fighters[1], "decision");
  }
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

function createLobby(retries = 0) {
  syncLocalStyle();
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
    if (isPeerCodeCollision(error) && retries < 3) {
      pushFeed("Lobby code was already taken. Trying a new code.");
      createLobby(retries + 1);
      return;
    }
    network.connecting = false;
    ui.statusLabel.textContent = "Lobby error";
    pushFeed(`Lobby error: ${cleanError(error)}`);
    updateUi();
  });
  updateUi();
}

function isPeerCodeCollision(error) {
  const text = String(error?.type || error?.message || error).toLowerCase();
  return text.includes("unavailable") || text.includes("taken") || text.includes("id");
}

function joinLobby() {
  syncLocalStyle();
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
      if (ARCHETYPES[message.style]) remoteStyle = message.style;
      Object.assign(remoteInput, sanitizeInput(message.input));
      if (Array.isArray(message.attacks)) remoteAttackQueue.push(...message.attacks.filter(isAttackType).slice(0, MAX_REMOTE_ATTACKS));
    }
    if (message.type === "restart-request") {
      guestRematchRequested = true;
      pushFeed("Friend wants a rematch. Press Restart or Start to accept.");
      ui.statusLabel.textContent = "Rematch requested";
      if (activeMode === "result" && hostRematchRequested) resetMatch("pvp");
    }
  });
  conn.on("close", () => {
    network.connected = false;
    ui.statusLabel.textContent = "Friend left";
    pushFeed(activeMode === "fight" ? "Friend disconnected during the fight." : "Friend disconnected.");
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
    if (message.type === "rematch-start" && message.state) {
      applyState(message.state);
      pushFeed("Host started the rematch.");
    }
  });
  conn.on("close", () => {
    network.connected = false;
    ui.statusLabel.textContent = "Disconnected";
    pushFeed(activeMode === "fight" ? "Disconnected during the fight." : "Lobby disconnected.");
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
  const attacks = localAttackQueue.splice(0, Math.min(localAttackQueue.length, MAX_REMOTE_ATTACKS));
  if (localAttackQueue.length > MAX_REMOTE_ATTACKS * 2) localAttackQueue.length = MAX_REMOTE_ATTACKS;
  sendNet({ type: "input", input: sanitizeInput(input), attacks, style: localStyle });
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
    resultBreakdown,
    localStyle,
    remoteStyle,
    aiStyle,
    aiDifficulty,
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
    style: fighter.style,
    styleLabel: fighter.styleLabel,
    power: fighter.power,
    speed: fighter.speed,
    reach: fighter.reach,
    recovery: fighter.recovery,
    counterBonus: fighter.counterBonus,
    toughness: fighter.toughness,
    facing: fighter.facing,
    guard: fighter.guard,
    attack: fighter.attack,
    attackCooldown: fighter.attackCooldown,
    slipTimer: fighter.slipTimer,
    evadeTimer: fighter.evadeTimer,
    slipCooldown: fighter.slipCooldown,
    slipDx: fighter.slipDx,
    slipDy: fighter.slipDy,
    slipCounterTimer: fighter.slipCounterTimer,
    vulnerable: fighter.vulnerable,
    hitFlash: fighter.hitFlash,
    stunned: fighter.stunned,
    rocked: fighter.rocked,
    combo: fighter.combo,
    comboTimer: fighter.comboTimer,
    lastAttackType: fighter.lastAttackType,
    chainTimer: fighter.chainTimer,
    momentum: fighter.momentum,
  };
}

function applyState(state) {
  if (!state || !Array.isArray(state.fighters)) return;
  activeMode = state.activeMode || activeMode;
  if (!["menu", "waiting", "fight", "result"].includes(activeMode)) activeMode = "waiting";
  roundTime = clamp(finiteNumber(state.roundTime, roundTime), 0, ROUND_LENGTH);
  resultTitle = String(state.resultTitle || "").slice(0, 40);
  resultSubtitle = String(state.resultSubtitle || "").slice(0, 90);
  resultBreakdown = String(state.resultBreakdown || "").slice(0, 220);
  if (ARCHETYPES[state.localStyle]) remoteStyle = state.localStyle;
  if (ARCHETYPES[state.remoteStyle]) localStyle = state.remoteStyle;
  if (ARCHETYPES[state.aiStyle]) aiStyle = state.aiStyle;
  if (AI_DIFFICULTY[state.aiDifficulty]) aiDifficulty = state.aiDifficulty;
  state.fighters.slice(0, 2).forEach((source, index) => {
    Object.assign(fighters[index], sanitizeFighterState(source, index));
    clampFighterState(fighters[index]);
  });
  updateUi();
}

function sanitizeFighterState(source, index) {
  const base = serializeFighter(fighters[index]);
  if (!source || typeof source !== "object") return base;
  const safe = { ...base };
  Object.keys(base).forEach((key) => {
    const value = source[key];
    if (typeof base[key] === "number") safe[key] = finiteNumber(value, base[key]);
    else if (typeof base[key] === "boolean") safe[key] = Boolean(value);
    else if (typeof base[key] === "string") safe[key] = String(value || base[key]).slice(0, 32);
    else if (key === "attack") safe[key] = sanitizeAttack(value);
  });
  return safe;
}

function sanitizeAttack(value) {
  if (!value || typeof value !== "object" || !isAttackType(value.type) || value.type === "slip") return null;
  const safe = attackConfig(value.type, { power: 6 });
  return {
    ...safe,
    damage: clamp(finiteNumber(value.damage, safe.damage), 1, 45),
    range: clamp(finiteNumber(value.range, safe.range), 40, 140),
    duration: clamp(finiteNumber(value.duration, safe.duration), 0.08, 0.9),
    hitAt: clamp(finiteNumber(value.hitAt, safe.hitAt), 0.03, 0.6),
    cooldown: clamp(finiteNumber(value.cooldown, safe.cooldown), 0.05, 1.2),
    knockback: clamp(finiteNumber(value.knockback, safe.knockback), 0, 40),
    staminaDamage: clamp(finiteNumber(value.staminaDamage, safe.staminaDamage), 0, 25),
    blockDamage: clamp(finiteNumber(value.blockDamage, safe.blockDamage), 0, 35),
    chainName: String(value.chainName || "").slice(0, 16),
    elapsed: clamp(finiteNumber(value.elapsed, 0), 0, 1),
    didHit: Boolean(value.didHit),
  };
}

function clampFighterState(fighter) {
  fighter.x = clamp(finiteNumber(fighter.x, 480), RING.left + 36, RING.right - 36);
  fighter.y = clamp(finiteNumber(fighter.y, 330), RING.top + 38, RING.bottom - 12);
  fighter.maxHeadHealth = clamp(finiteNumber(fighter.maxHeadHealth, 100), 60, 150);
  fighter.maxBodyHealth = clamp(finiteNumber(fighter.maxBodyHealth, 118), 70, 170);
  fighter.maxStamina = clamp(finiteNumber(fighter.maxStamina, 100), 60, 140);
  fighter.maxBlock = clamp(finiteNumber(fighter.maxBlock, 80), 40, 130);
  fighter.headHealth = clamp(finiteNumber(fighter.headHealth, fighter.maxHeadHealth), 0, fighter.maxHeadHealth);
  fighter.bodyHealth = clamp(finiteNumber(fighter.bodyHealth, fighter.maxBodyHealth), 0, fighter.maxBodyHealth);
  fighter.staminaCap = clamp(finiteNumber(fighter.staminaCap, fighter.maxStamina), fighter.maxStamina * 0.3, fighter.maxStamina);
  fighter.stamina = clamp(finiteNumber(fighter.stamina, fighter.staminaCap), 0, fighter.staminaCap);
  fighter.block = clamp(finiteNumber(fighter.block, fighter.maxBlock), 0, fighter.maxBlock);
  fighter.attackCooldown = clamp(finiteNumber(fighter.attackCooldown, 0), 0, 2);
  fighter.slipCooldown = clamp(finiteNumber(fighter.slipCooldown, 0), 0, 2);
  fighter.stunned = clamp(finiteNumber(fighter.stunned, 0), 0, 2);
  fighter.rocked = clamp(finiteNumber(fighter.rocked, 0), 0, 4);
  updateHealthTotal(fighter);
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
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
  return type === "jab" || type === "hook" || type === "body" || type === "slip";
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

function initAudio() {
  if (audioMuted || audioContext) return;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  audioContext = new AudioCtor();
}

function playSound(type) {
  if (audioMuted) return;
  initAudio();
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const gain = audioContext.createGain();
  const osc = audioContext.createOscillator();
  const settings = {
    jab: [220, 0.035, 0.035, "square"],
    hook: [110, 0.07, 0.06, "sawtooth"],
    body: [145, 0.06, 0.05, "triangle"],
    hit: [72, 0.09, 0.09, "triangle"],
    block: [320, 0.045, 0.045, "square"],
    break: [95, 0.14, 0.1, "sawtooth"],
    slip: [520, 0.035, 0.03, "sine"],
    result: [180, 0.2, 0.08, "triangle"],
  }[type] || [200, 0.05, 0.04, "sine"];
  osc.type = settings[3];
  osc.frequency.setValueAtTime(settings[0], now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, settings[0] * 0.55), now + settings[1]);
  gain.gain.setValueAtTime(settings[2], now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + settings[1]);
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start(now);
  osc.stop(now + settings[1] + 0.02);
}

function setReducedMotion(value) {
  reducedMotion = Boolean(value);
  ui.motionToggle.checked = reducedMotion;
}

function addShake(amount) {
  screenShake = Math.max(screenShake, reducedMotion ? amount * 0.18 : amount);
}

function addHitStop(amount) {
  hitStop = Math.max(hitStop, reducedMotion ? amount * 0.18 : amount);
}

function addFlash(amount) {
  screenFlash = Math.max(screenFlash, reducedMotion ? amount * 0.12 : amount);
}

function syncLocalStyle() {
  localStyle = ARCHETYPES[ui.styleSelect.value] ? ui.styleSelect.value : "balanced";
  if (activeMode !== "fight" && playMode !== "pvp-guest") {
    resetFighter(fighters[localIndex], localIndex);
    if (playMode === "ai") resetFighter(fighters[localIndex === 0 ? 1 : 0], localIndex === 0 ? 1 : 0);
  }
  if (playMode === "pvp-guest") sendInputNow();
  updateStylePreview();
  updateUi();
}

function setTutorialVisible(value) {
  tutorialVisible = Boolean(value);
  ui.tutorialBody.style.display = tutorialVisible ? "block" : "none";
  ui.toggleHelpBtn.textContent = tutorialVisible ? "Hide" : "Show";
  ui.showHelpBtn.textContent = tutorialVisible ? "Hide Help" : "How to Play";
}

function updateStylePreview() {
  const style = ARCHETYPES[ui.styleSelect.value] ? ui.styleSelect.value : "balanced";
  const profile = ARCHETYPES[style];
  const stats = [
    ["Power", profile.power, 10],
    ["Speed", profile.speed, 10],
    ["Reach", profile.reach, 1.2],
    ["Tough", profile.toughness, 1.25],
    ["Stamina", profile.stamina, 120],
  ];
  ui.stylePreview.innerHTML = `<p>${STYLE_DESCRIPTIONS[style]}</p>` + stats.map(([name, value, max]) => {
    const pct = clamp((value / max) * 100, 8, 100);
    return `<div class="stat-line"><span>${name}</span><i style="--fill:${pct}%"></i></div>`;
  }).join("");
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
  ui.roleText.textContent = playMode === "pvp-host" ? "Host" : playMode === "pvp-guest" ? "Guest" : playMode === "local" ? "Local P1" : "Solo";
  ui.comboText.textContent = `${local.combo}x`;
  ui.enemyText.textContent = playMode === "ai" ? "AI" : opponent.name;
  ui.styleText.textContent = local.styleLabel || ARCHETYPES[localStyle].label;
  ui.momentumText.textContent = momentumLabel(local.momentum - opponent.momentum);
  ui.clockText.textContent = formatClock(roundTime);

  if (playMode === "pvp-host") {
    ui.startBtn.textContent = network.connected ? "Start PVP Match" : "Waiting";
  } else if (playMode === "pvp-guest") {
    ui.startBtn.textContent = "Host Starts";
  } else if (playMode === "local") {
    ui.startBtn.textContent = activeMode === "fight" ? "Local Fight" : "Start Local 2P";
  } else {
    ui.startBtn.textContent = activeMode === "fight" ? "Fighting" : "Start AI Match";
  }
  ui.startBtn.disabled = playMode === "pvp-guest" || (playMode === "pvp-host" && !network.connected);
  ui.restartBtn.disabled = activeMode === "fight" && playMode === "pvp-guest";
  ui.pauseBtn.textContent = paused ? "Resume" : "Pause";
}

function momentumLabel(value) {
  if (value > 34) return "Surging";
  if (value > 12) return "Edge";
  if (value < -34) return "Trouble";
  if (value < -12) return "Behind";
  return "Even";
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
  drawDebugOverlay();
  drawParticles();
  drawFloaters();
  drawFightHud();
  drawCanvasStatus();
  drawScreenEffects();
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

  if (fighter.rocked > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "900 22px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
    ctx.fillText("ROCKED", fighter.x + 2, fighter.y - 174);
    ctx.fillStyle = "#fff0a8";
    ctx.fillText("ROCKED", fighter.x, fighter.y - 176);
    ctx.restore();
  }
}

function drawDebugOverlay() {
  if (!debugMode) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 240, 168, 0.65)";
  ctx.lineWidth = 2;
  fighters.forEach((fighter) => {
    ctx.beginPath();
    ctx.arc(fighter.x, fighter.y - 74, (fighter.attack?.range || 90) * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    roundedRect(fighter.x - 78, fighter.y + 18, 156, 54, 6);
    ctx.fill();
    ctx.fillStyle = "#fff7e8";
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`CD ${fighter.attackCooldown.toFixed(2)} | STA ${fighter.stamina.toFixed(0)}/${fighter.staminaCap.toFixed(0)}`, fighter.x, fighter.y + 36);
    ctx.fillText(`AI ${fighter.aiMove || "-"} | Regen ${(10 + fighter.speed * 0.45).toFixed(1)}`, fighter.x, fighter.y + 52);
  });
  ctx.restore();
}

function drawParticles() {
  particles.forEach((p) => {
    const pct = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, pct);
    if (p.spark) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, p.size * pct);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035 * pct, p.y - p.vy * 0.035 * pct);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * pct, 0, Math.PI * 2);
      ctx.fill();
    }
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
  if (staminaPercent(fighter) < 0.25 || blockPercent(fighter) < 0.25) {
    ctx.fillStyle = staminaPercent(fighter) < 0.25 ? "#f26b55" : "#9eb7ff";
    ctx.font = "900 11px Inter, system-ui, sans-serif";
    ctx.fillText(staminaPercent(fighter) < 0.25 ? "LOW STAMINA" : "LOW BLOCK", mirror ? x + width : x, y + 88);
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
  } else if (paused) {
    drawOverlayText("Paused", "Press Esc or Pause to resume");
  } else if (activeMode === "waiting") {
    drawOverlayText("Lobby Ready", network.code ? `Code ${network.code}` : "Waiting for a code");
  } else if (activeMode === "result") {
    drawOverlayText(resultTitle, resultSubtitle);
    if (resultBreakdown) drawBreakdown(resultBreakdown);
  }
  ctx.restore();
}

function drawBreakdown(text) {
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
  roundedRect(210, 204, 540, 54, 8);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 247, 232, 0.82)";
  ctx.font = "700 12px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  wrapCanvasText(text, WORLD.width / 2, 224, 500, 16);
  ctx.restore();
}

function wrapCanvasText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let lineY = y;
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, lineY);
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

function hitSpark(x, y, color, strength) {
  const rays = Math.round(7 + strength * 5);
  for (let i = 0; i < rays; i += 1) {
    const angle = (Math.PI * 2 * i) / rays + (Math.random() - 0.5) * 0.42;
    const speed = (170 + Math.random() * 130) * strength;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.72,
      life: 0.12 + Math.random() * 0.08,
      age: 0,
      color,
      size: 2.2 + strength,
      spark: true,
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
    if (p.spark) {
      const drag = Math.pow(0.025, dt);
      p.vx *= drag;
      p.vy *= drag;
    } else {
      p.vy += 280 * dt;
    }
    if (p.age >= p.life) particles.splice(i, 1);
  }

  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const f = floaters[i];
    f.age += dt;
    f.y -= 44 * dt;
    if (f.age >= f.life) floaters.splice(i, 1);
  }

  screenShake = Math.max(0, screenShake - 38 * dt);
  screenFlash = Math.max(0, screenFlash - 2.8 * dt);
}

function drawScreenEffects() {
  if (screenFlash <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.22, screenFlash);
  ctx.fillStyle = "#fff0a8";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.restore();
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
  if (hitStop > 0) {
    hitStop = Math.max(0, hitStop - dt);
    updateParticles(dt * 0.2);
  } else if (activeMode === "fight" && !paused) {
    updateFight(dt);
  }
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
  const p2MoveMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };
  const p2ActionMap = {
    Digit1: "jab",
    Numpad1: "jab",
    Digit2: "hook",
    Numpad2: "hook",
    Digit3: "body",
    Numpad3: "body",
    Enter: "slip",
    NumpadEnter: "slip",
  };

  document.addEventListener("keydown", (event) => {
    initAudio();
    if (event.key === "Escape") {
      event.preventDefault();
      togglePause();
      return;
    }
    if (event.key === "`") {
      debugMode = !debugMode;
      pushFeed(debugMode ? "Debug overlay on." : "Debug overlay off.");
      return;
    }
    if (playMode === "local" && p2MoveMap[event.key]) {
      event.preventDefault();
      secondInput[p2MoveMap[event.key]] = true;
      return;
    }
    if (playMode === "local" && (event.key === "0" || event.code === "Numpad0")) {
      event.preventDefault();
      secondInput.guard = true;
      return;
    }
    if (playMode === "local" && p2ActionMap[event.code]) {
      if (event.repeat) return;
      event.preventDefault();
      queueAttackFor(1, p2ActionMap[event.code], secondInput);
      return;
    }
    if (event.repeat && ["j", "J", "k", "K", "u", "U", "Shift"].includes(event.key)) return;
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
    if (event.key === "Shift") {
      event.preventDefault();
      queueAttack("slip");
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
    if (playMode === "local" && p2MoveMap[event.key]) {
      event.preventDefault();
      secondInput[p2MoveMap[event.key]] = false;
      return;
    }
    if (playMode === "local" && (event.key === "0" || event.code === "Numpad0")) {
      event.preventDefault();
      secondInput.guard = false;
      return;
    }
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
      initAudio();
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
      initAudio();
      queueAttack(button.dataset.action);
      button.classList.add("is-down");
      window.setTimeout(() => button.classList.remove("is-down"), 120);
    });
  });

  ui.aiBtn.addEventListener("click", startAiMatch);
  ui.localBtn.addEventListener("click", startLocalMatch);
  ui.hostBtn.addEventListener("click", createLobby);
  ui.joinBtn.addEventListener("click", joinLobby);
  ui.leaveBtn.addEventListener("click", leaveLobby);
  ui.copyBtn.addEventListener("click", copyLobbyLink);
  ui.startBtn.addEventListener("click", () => {
    if (playMode === "pvp-host") startHostMatch();
    else if (playMode === "local") startLocalMatch();
    else startAiMatch();
  });
  ui.restartBtn.addEventListener("click", restartMatch);
  ui.pauseBtn.addEventListener("click", togglePause);
  ui.joinCode.addEventListener("input", () => {
    ui.joinCode.value = cleanCode(ui.joinCode.value);
  });
  ui.styleSelect.addEventListener("change", syncLocalStyle);
  ui.difficultySelect.addEventListener("change", () => {
    aiDifficulty = ui.difficultySelect.value;
    updateUi();
  });
  ui.muteToggle.addEventListener("change", () => {
    audioMuted = ui.muteToggle.checked;
  });
  ui.motionToggle.addEventListener("change", () => setReducedMotion(ui.motionToggle.checked));
  ui.toggleHelpBtn.addEventListener("click", () => setTutorialVisible(false));
  ui.showHelpBtn.addEventListener("click", () => setTutorialVisible(!tutorialVisible));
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
setReducedMotion(reducedMotion);
updateStylePreview();
setTutorialVisible(true);
pushFeed("Fight AI, create a lobby, or join with a code. No leveling, just matches.");
updateUi();
requestAnimationFrame(loop);
autoJoinFromUrl();
