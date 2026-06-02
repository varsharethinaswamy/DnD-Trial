// ===== D&D Game — Frontend Logic (hosted / Gemini edition) =====

const STAT_NAMES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];

const CLASS_HP = { Fighter: 10, Barbarian: 12, Ranger: 10, Paladin: 10, Rogue: 8, Bard: 8, Cleric: 8, Wizard: 6 };
const CLASS_AC = { Fighter: 16, Paladin: 16, Barbarian: 13, Cleric: 14, Rogue: 12, Ranger: 12, Bard: 12, Wizard: 10 };
const CLASS_ITEMS = {
  Fighter: ["Longsword", "Shield", "Chain Mail", "Adventurer's Pack"],
  Barbarian: ["Greataxe", "Two Handaxes", "Explorer's Pack"],
  Ranger: ["Longbow (20 arrows)", "Shortsword", "Leather Armor", "Explorer's Pack"],
  Paladin: ["Longsword", "Shield", "Chain Mail", "Holy Symbol"],
  Rogue: ["Shortsword", "Dagger x2", "Leather Armor", "Thieves' Tools"],
  Bard: ["Rapier", "Lute", "Leather Armor", "Diplomat's Pack"],
  Cleric: ["Mace", "Shield", "Scale Mail", "Holy Symbol", "Healer's Kit"],
  Wizard: ["Quarterstaff", "Spellbook", "Arcane Focus", "Scholar's Pack"],
};

// ===== Game State =====
const state = {
  numPlayers: 1,
  currentTab: 1,
  activePlayer: 0, // index into players[]
  players: [],     // built at game start
  drafts: [defaultDraft(), defaultDraft()], // creation forms (0-indexed)
  history: [],     // conversation messages for the API
  loading: false,
};

function defaultDraft() {
  return { name: "", charClass: "Fighter", race: "Human", background: "Soldier", stats: defaultStats() };
}
function defaultStats() {
  return { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 };
}
function mod(v) { return Math.floor((v - 10) / 2); }
function modStr(v) { const m = mod(v); return (m >= 0 ? "+" : "") + m; }

// ===== DOM helpers =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function showScreen(id) {
  $$(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

// ===== TITLE SCREEN =====
$$("#title-screen .choice-card").forEach((card) => {
  card.addEventListener("click", () => {
    state.numPlayers = Number(card.dataset.players);
    $$("#title-screen .choice-card").forEach((c) => c.classList.remove("selected"));
    card.classList.add("selected");
  });
});

$("#to-char-btn").addEventListener("click", () => {
  showScreen("#char-screen");
  $(".ptab[data-tab='2']").classList.toggle("hidden", state.numPlayers === 1);
  state.currentTab = 1;
  loadDraftIntoForm(1);
  updateTabs();
});

// ===== CHARACTER CREATION =====
$$(".ptab").forEach((tab) => {
  tab.addEventListener("click", () => {
    saveFormToDraft();
    state.currentTab = Number(tab.dataset.tab);
    loadDraftIntoForm(state.currentTab);
    updateTabs();
  });
});

function updateTabs() {
  $$(".ptab").forEach((t) => t.classList.toggle("active", Number(t.dataset.tab) === state.currentTab));
  $("#char-next-btn").textContent =
    state.numPlayers === 2 && state.currentTab === 1 ? "Next →" : "Begin Adventure ⚔";
}

function loadDraftIntoForm(tab) {
  const d = state.drafts[tab - 1];
  $("#char-name").value = d.name;
  $("#char-class").value = d.charClass;
  $("#char-race").value = d.race;
  $("#char-bg").value = d.background;
  renderStatGrid(d.stats);
}

function saveFormToDraft() {
  const d = state.drafts[state.currentTab - 1];
  d.name = $("#char-name").value.trim();
  d.charClass = $("#char-class").value;
  d.race = $("#char-race").value;
  d.background = $("#char-bg").value;
  STAT_NAMES.forEach((s) => {
    const el = $(`#sv-${s}`);
    if (el) d.stats[s] = parseInt(el.textContent, 10) || 10;
  });
}

function renderStatGrid(stats) {
  $("#stat-grid").innerHTML = STAT_NAMES.map(
    (s) => `
    <div class="stat-box">
      <span class="stat-name">${s}</span>
      <span class="stat-val" id="sv-${s}">${stats[s]}</span>
      <span class="stat-mod">${modStr(stats[s])}</span>
    </div>`
  ).join("");
}

$("#roll-stats-btn").addEventListener("click", () => {
  const stats = {};
  STAT_NAMES.forEach((s) => {
    const rolls = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => a - b);
    stats[s] = rolls.slice(1).reduce((a, b) => a + b, 0); // drop lowest
  });
  state.drafts[state.currentTab - 1].stats = stats;
  renderStatGrid(stats);
});

$("#char-back-btn").addEventListener("click", () => showScreen("#title-screen"));

$("#char-next-btn").addEventListener("click", () => {
  saveFormToDraft();
  if (state.numPlayers === 2 && state.currentTab === 1) {
    state.currentTab = 2;
    loadDraftIntoForm(2);
    updateTabs();
    return;
  }
  buildPlayersAndStart();
});

function buildPlayersAndStart() {
  state.players = [];
  for (let i = 0; i < state.numPlayers; i++) {
    const d = state.drafts[i];
    const name = d.name || `Hero ${i + 1}`;
    const maxHP = (CLASS_HP[d.charClass] || 8) + mod(d.stats.CON);
    state.players.push({
      name,
      race: d.race,
      charClass: d.charClass,
      background: d.background,
      stats: { ...d.stats },
      maxHP: Math.max(1, maxHP),
      hp: Math.max(1, maxHP),
      ac: CLASS_AC[d.charClass] || 12,
      inventory: [...(CLASS_ITEMS[d.charClass] || ["Dagger", "Backpack"])],
    });
  }
  state.activePlayer = 0;
  startGame();
}

// ===== GAME SCREEN =====
function startGame() {
  showScreen("#game-screen");
  renderSidebar();
  updateBadge();
  addMessage("system", "— The adventure begins —");
  state.history = [
    { role: "user", content: "Begin the adventure. Set the scene at a tavern and present a quest hook. Address the players by name." },
  ];
  requestDM();
}

function renderSidebar() {
  let html = "";
  state.players.forEach((p, i) => {
    const pct = Math.max(0, Math.round((p.hp / p.maxHP) * 100));
    html += `
      <div class="char-card">
        <div class="char-card-name">${escapeHtml(p.name)}</div>
        <div class="char-card-sub">${p.race} ${p.charClass}</div>
        <div class="hp-label"><span>HP</span><span id="hp-text-${i}">${p.hp}/${p.maxHP}</span></div>
        <div class="hp-bar"><div class="hp-fill" id="hp-fill-${i}" style="width:${pct}%"></div></div>
        <div class="mini-stats">
          <div class="mini-stat"><span class="mini-stat-n">AC</span><span class="mini-stat-v">${p.ac}</span></div>
          <div class="mini-stat"><span class="mini-stat-n">STR</span><span class="mini-stat-v">${p.stats.STR}</span></div>
          <div class="mini-stat"><span class="mini-stat-n">DEX</span><span class="mini-stat-v">${p.stats.DEX}</span></div>
        </div>
      </div>`;
  });
  state.players.forEach((p, i) => {
    html += `
      <div>
        <div class="sec-title">${escapeHtml(p.name.split(" ")[0])}'s Gear</div>
        <ul class="inv-list" id="inv-${i}">${p.inventory.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</ul>
      </div>`;
  });
  $("#sidebar").innerHTML = html;
}

function updateBadge() {
  const p = state.players[state.activePlayer];
  $("#active-badge").innerHTML =
    state.numPlayers === 1
      ? `<span>${escapeHtml(p.name)}</span> — what do you do?`
      : `<span>${escapeHtml(p.name)}</span>'s turn`;
}

// ===== Input handling =====
const actionInput = $("#action-input");
actionInput.addEventListener("input", () => {
  actionInput.style.height = "auto";
  actionInput.style.height = Math.min(actionInput.scrollHeight, 90) + "px";
});
actionInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submitAction();
  }
});
$("#send-btn").addEventListener("click", submitAction);
$$(".qa").forEach((b) =>
  b.addEventListener("click", () => {
    actionInput.value = b.dataset.action;
    submitAction();
  })
);

function submitAction() {
  if (state.loading) return;
  const text = actionInput.value.trim();
  if (!text) return;
  actionInput.value = "";
  actionInput.style.height = "auto";

  const p = state.players[state.activePlayer];
  addMessage("player", text, p.name);

  state.history.push({
    role: "user",
    content: `[${p.name}, the ${p.race} ${p.charClass} — HP ${p.hp}/${p.maxHP}]: ${text}`,
  });

  requestDM().then(() => {
    if (state.numPlayers === 2) {
      state.activePlayer = state.activePlayer === 0 ? 1 : 0;
      updateBadge();
    }
  });
}

// ===== Talk to the server (which talks to Claude) =====
async function requestDM() {
  state.loading = true;
  $("#send-btn").disabled = true;
  const loadingEl = addLoading();

  try {
    const res = await fetch("/api/dm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: state.history,
        party: state.players,
        numPlayers: state.numPlayers,
      }),
    });

    const data = await res.json();
    loadingEl.remove();

    if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);

    const reply = data.reply || "";
    if (!reply) throw new Error("The DM returned an empty response.");

    state.history.push({ role: "assistant", content: reply });
    applyStateTags(reply);
    displayDM(reply);
  } catch (err) {
    loadingEl.remove();
    const hint = err.message.includes("Failed to fetch")
      ? "Couldn't reach the server. Check your connection and try again."
      : err.message;
    addMessage("error", `The DM falters: ${escapeHtml(hint)}`);
    console.error(err);
  } finally {
    state.loading = false;
    $("#send-btn").disabled = false;
  }
}

// ===== Parse the DM's machine-readable state tags =====
function applyStateTags(text) {
  // HP: <hp name="Val" delta="-4"/>
  const hpRe = /<hp\s+name="([^"]+)"\s+delta="([+-]?\d+)"\s*\/?>/gi;
  let m;
  while ((m = hpRe.exec(text)) !== null) {
    const p = findPlayer(m[1]);
    if (p) {
      p.hp = Math.max(0, Math.min(p.maxHP, p.hp + parseInt(m[2], 10)));
      updateHP(p);
    }
  }

  // Items: <item name="Val" add="Silver Key"/> or remove="..."
  const itemRe = /<item\s+name="([^"]+)"\s+(add|remove)="([^"]+)"\s*\/?>/gi;
  while ((m = itemRe.exec(text)) !== null) {
    const p = findPlayer(m[1]);
    if (!p) continue;
    if (m[2].toLowerCase() === "add") p.inventory.push(m[3]);
    else p.inventory = p.inventory.filter((x) => x.toLowerCase() !== m[3].toLowerCase());
    updateInventory(p);
  }

  // Rolls: <roll label="Persuasion" sides="20" bonus="2"/>
  const rollRe = /<roll\s+label="([^"]+)"\s+sides="(\d+)"(?:\s+bonus="([+-]?\d+)")?\s*\/?>/gi;
  while ((m = rollRe.exec(text)) !== null) {
    const label = m[1];
    const sides = parseInt(m[2], 10);
    const bonus = parseInt(m[3] || "0", 10);
    const raw = 1 + Math.floor(Math.random() * sides);
    const total = raw + bonus;
    const bonusTxt = bonus !== 0 ? (bonus > 0 ? `+${bonus}` : `${bonus}`) : "";
    addMessage(
      "roll-r",
      `🎲 <strong>${escapeHtml(label)}</strong> — d${sides}${bonusTxt} → <span class="rnum">${total}</span> <span style="color:var(--stone);font-size:12px">(rolled ${raw}${bonusTxt ? " " + bonusTxt : ""})</span>`
    );
  }
}

function findPlayer(name) {
  const lower = name.toLowerCase();
  return (
    state.players.find((p) => p.name.toLowerCase() === lower) ||
    state.players.find((p) => p.name.toLowerCase().startsWith(lower)) ||
    state.players.find((p) => p.name.toLowerCase().split(" ")[0] === lower)
  );
}

function updateHP(p) {
  const i = state.players.indexOf(p);
  const pct = Math.max(0, Math.round((p.hp / p.maxHP) * 100));
  const fill = $(`#hp-fill-${i}`);
  const txt = $(`#hp-text-${i}`);
  if (fill) fill.style.width = pct + "%";
  if (txt) txt.textContent = `${p.hp}/${p.maxHP}`;
}

function updateInventory(p) {
  const i = state.players.indexOf(p);
  const el = $(`#inv-${i}`);
  if (el) el.innerHTML = p.inventory.map((it) => `<li>${escapeHtml(it)}</li>`).join("");
}

// ===== Rendering messages =====
function addMessage(type, html, playerName) {
  const story = $("#story");
  const div = document.createElement("div");
  div.className = "msg " + type;
  if (type === "player" && playerName) {
    div.innerHTML = `<span class="pname">${escapeHtml(playerName)}</span>${escapeHtml(html)}`;
  } else {
    div.innerHTML = html;
  }
  story.appendChild(div);
  story.scrollTop = story.scrollHeight;
  return div;
}

function addLoading() {
  const story = $("#story");
  const div = document.createElement("div");
  div.className = "msg dm";
  div.innerHTML = '<div class="dots"><span></span><span></span><span></span></div>';
  story.appendChild(div);
  story.scrollTop = story.scrollHeight;
  return div;
}

function displayDM(text) {
  // Strip all machine tags before showing to the player
  let clean = text
    .replace(/<hp[^>]*\/?>/gi, "")
    .replace(/<item[^>]*\/?>/gi, "")
    .replace(/<roll[^>]*\/?>/gi, "")
    .trim();

  clean = escapeHtml(clean)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  const paragraphs = clean.split(/\n\n+/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
  addMessage("dm", paragraphs);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// init the stat grid on first load
renderStatGrid(defaultStats());
