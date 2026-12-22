// Parcours complet du module features (interactions simulées, sans Discord).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "zodi-feat-test-"));
const dataPath = path.join(tmpDir, "data.json");
fs.writeFileSync(dataPath, JSON.stringify({ users: {} }));

const ADMIN = "999999999999999999";
const A = "111111111111111111";
const B = "222222222222222222";
const users = new Map();
const announcements = [];
const ownerMap = new Map();

function ensure(id) {
  if (!users.has(id)) users.set(id, { inventory: 0, bank: 0, minecraft: {}, pokemon: {}, donjon: {}, zombie: {}, horoscope: {} });
  return users.get(id);
}

const ctx = {
  getBalance: (id) => ensure(id),
  getTotalMemocoin: (id) => (ensure(id).inventory || 0) + (ensure(id).bank || 0),
  addMemocoin: (id, amount) => { ensure(id).inventory += amount; ctx.saveData(); },
  spendMemocoinInventoryThenBank: (id, amount) => {
    const u = ensure(id);
    if ((u.inventory || 0) + (u.bank || 0) < amount) return 0;
    let remaining = amount;
    const fromInv = Math.min(u.inventory || 0, remaining); u.inventory -= fromInv; remaining -= fromInv;
    if (remaining > 0) u.bank -= remaining;
    ctx.saveData();
    return amount;
  },
  getMinecraft: (id) => ensure(id).minecraft,
  getPokemon: (id) => ensure(id).pokemon,
  getDonjon: (id) => ensure(id).donjon,
  getZombie: (id) => ensure(id).zombie,
  getUserIds: () => Array.from(users.keys()),
  saveData: () => fs.writeFileSync(dataPath, JSON.stringify({ users: Object.fromEntries(users) }, null, 2)),
  isAdminUser: (id) => id === ADMIN,
  ADMIN_ONLY_USER_ID: ADMIN,
  buildMainMenuView: () => ({ embed: { title: "menu" }, components: [] }),
  buildAdminMenuView: () => ({ embed: { title: "admin" }, components: [] }),
  buildJeuxMenuView: (userId) => ({ embed: { title: "jeux" }, components: [] }),
  buildShopHubView: (userId) => ({ embed: { title: "shop" }, components: [] }),
  ownerMap,
  sendAnnouncement: async (text) => { announcements.push(text); return true; },
  getDataFilePath: () => dataPath
};

const { EmbedBuilder } = require("discord.js");
const createFeatures = require(path.resolve(__dirname, "..", "discord-bot", "features", "index.js"));
const L = require(path.resolve(__dirname, "..", "discord-bot", "features", "logic.js"));
const features = createFeatures(ctx);

let lastLabel = "";
function validateView(options, label) {
  if (!options || (!options.embeds && !options.components)) return;
  const embeds = options.embeds || [];
  if (embeds.length) {
    const ej = embeds[0]?.toJSON ? embeds[0].toJSON() : embeds[0];
    if (ej.title) assert(ej.title.length <= 256, `${label}: titre trop long`);
    if (ej.description) assert(ej.description.length <= 4096, `${label}: description trop longue (${ej.description.length})`);
    for (const f of ej.fields || []) {
      assert(f.name.length <= 256, `${label}: nom de champ trop long`);
      assert(f.value.length <= 1024, `${label}: champ "${f.name}" trop long (${f.value.length})`);
    }
    const total = (ej.title?.length || 0) + (ej.description?.length || 0) + (ej.footer?.text?.length || 0) + (ej.fields || []).reduce((s, f) => s + f.name.length + f.value.length, 0);
    assert(total <= 6000, `${label}: embed total trop long (${total})`);
  }
  const rows = options.components || [];
  assert(rows.length <= 5, `${label}: ${rows.length} lignes de composants (max 5)`);
  for (const row of rows) {
    const rj = row?.toJSON ? row.toJSON() : row;
    assert((rj.components || []).length <= 5, `${label}: trop de boutons dans une ligne`);
    for (const c of rj.components || []) {
      if (c.custom_id) assert(c.custom_id.length <= 100, `${label}: customId trop long ${c.custom_id}`);
      if (c.label) assert(c.label.length <= 80, `${label}: label trop long ${c.label}`);
    }
  }
}

function viewText(it) {
  const o = it.lastUpdate;
  if (!o?.embeds?.[0]) return "";
  const ej = o.embeds[0].toJSON ? o.embeds[0].toJSON() : o.embeds[0];
  return `${ej.title || ""}\n${ej.description || ""}\n${(ej.fields || []).map((f) => `${f.name}: ${f.value}`).join("\n")}`;
}

function buttonsOf(it) {
  const out = [];
  for (const row of it.lastUpdate?.components || []) {
    const rj = row.toJSON ? row.toJSON() : row;
    for (const c of rj.components || []) out.push(c);
  }
  return out;
}

function makeInteraction(customId, userId, messageId = "msg1", opts = {}) {
  const it = {
    customId,
    user: { id: userId },
    values: [],
    deferred: opts.deferred !== false,
    replied: false,
    lastUpdate: null,
    lastFollowUp: null,
    lastReply: null,
    lastModal: null,
    message: { id: messageId, embeds: [], components: [], edit: async (o) => { validateView(o, `${lastLabel} (edit)`); it.lastEdit = o; return {}; } },
    channel: { send: async () => ({}) },
    update: async (o) => { validateView(o, lastLabel); it.replied = true; it.lastUpdate = o; return {}; },
    reply: async (o) => { it.replied = true; it.lastReply = o; return {}; },
    followUp: async (o) => { it.lastFollowUp = o; return {}; },
    showModal: async (m) => { it.lastModal = m; return {}; }
  };
  return it;
}

async function run(customId, userId, label, messageId = "msg1") {
  lastLabel = label || customId;
  const it = makeInteraction(customId, userId, messageId);
  const handled = await features.handleComponent(it);
  return { it, handled };
}

async function runModal(modalCustomId, userId, values, label) {
  lastLabel = label || modalCustomId;
  const it = {
    customId: modalCustomId,
    user: { id: userId },
    fields: { getTextInputValue: (id) => values[id] ?? "" },
    deferred: false,
    replied: false,
    lastFollowUp: null,
    lastReply: null,
    lastEdit: null,
    message: { id: "msg1", edit: async (o) => { validateView(o, `${lastLabel} (modal edit)`); it.lastEdit = o; return {}; } },
    reply: async (o) => { it.replied = true; it.lastReply = o; return {}; },
    followUp: async (o) => { it.replied = true; it.lastReply = o; return {}; }
  };
  await features.handleModal(it);
  return it;
}

function titleOf(it) {
  const ej = it.lastUpdate?.embeds?.[0]?.toJSON ? it.lastUpdate.embeds[0].toJSON() : it.lastUpdate?.embeds?.[0];
  return ej?.title || "";
}

async function main() {
  // Pas de start() ici : les timers (tâches planifiées) ne doivent pas interférer avec le test.

  // --- Accueil / navigation ---
  let { it } = await run("feat_open_hub", A);
  assert.equal(titleOf(it), "🌟 Activités");
  for (const [id, label] of [["feat_open_main", "menu"], ["feat_open_games", "jeux"], ["feat_open_shop", "shop"]]) {
    const r = await run(id, A, id);
    assert.equal(titleOf(r.it), label, `${id} doit ouvrir ${label}`);
  }
  {
    const rAdmin = await run("feat_open_admin", ADMIN, "feat_open_admin", "msg-admin");
    assert.equal(titleOf(rAdmin.it), "admin", "feat_open_admin doit ouvrir le menu admin pour l admin");
    const rRefused = await run("feat_open_admin", A, "feat_open_admin refused");
    assert.match(rRefused.it.lastFollowUp?.content || "", /Accès réservé/);
  }
  for (const id of ["feat_open_daily", "feat_open_quests", "feat_open_achievements", "feat_open_lb", "feat_open_lb_minecraft", "feat_open_lb_donjon", "feat_open_lb_pokemon", "feat_open_lb_month", "feat_open_lottery", "feat_open_raid", "feat_open_tournament", "feat_open_pk_tournament", "feat_open_event", "feat_open_summary", "feat_open_help", "feat_help_games", "feat_help_activity", "feat_help_shop", "feat_help_admin"]) {
    const r = await run(id, A, id);
    assert(r.it.lastUpdate, `${id} doit répondre par une vue`);
    if (id.startsWith("feat_open_") && !["feat_open_main", "feat_open_games", "feat_open_shop", "feat_open_admin", "feat_open_hub"].includes(id)) assert(titleOf(r.it).length > 0, `${id} sans titre`);
  }

  // --- Récompense quotidienne ---
  ({ it } = await run("feat_daily_claim", A, "daily claim"));
  assert.equal(ensure(A).inventory, 500, "récompense jour 1 = 300 + succès daily_1 = 200");
  assert.match(viewText(it), /\+300 Memocoins/);
  ({ it } = await run("feat_open_daily", A, "daily open"));
  assert.match(viewText(it), /déjà réclamé/i);
  ({ it } = await run("feat_daily_claim", A, "daily claim bis"));
  assert.match(it.lastFollowUp?.content || "", /déjà réclamé/i);
  // Série de 7 jours simulée
  const fA = ensure(A).features;
  fA.daily.streak = 7; fA.daily.bestStreak = 7;
  const unlocked = features._test.checkAchievements(A);
  assert(unlocked.some((u) => u.id === "daily_7"), "succès daily_7 débloqué");

  // --- Suivi des parties existantes (dés) ---
  const diceIt = makeInteraction("dice_roll", A, "msg-dice");
  const handledDice = await features.handleComponent(diceIt);
  assert.equal(handledDice, false, "un id existant n'est pas consommé par le module");
  await diceIt.update({ embeds: [new EmbedBuilder().setTitle("Dés")], components: [] });
  assert.equal(ensure(A).features.week.points, 20, "10 points (quête réclamée) + 10 points (action suivie)");
  assert.equal(ensure(A).features.stats.total.dice, 1);
  assert.equal(ensure(A).features.stats.total.game, 1);
  // Quête terminée -> réclamation
  const todayQuests = L.getDailyQuests(L.parisDayKey(new Date()));
  ensure(A).features.quests.progress = Object.fromEntries(todayQuests.map((q) => [q.id, q.target]));
  const beforeQuest = ensure(A).inventory;
  ({ it } = await run("feat_quests_claim", A, "quests claim"));
  assert(ensure(A).inventory > beforeQuest, "les récompenses de quêtes sont versées");
  assert.match(viewText(it), /quête\(s\) réclamée/);
  ({ it } = await run("feat_open_achievements", A, "achievements open"));
  assert(ensure(A).features.ach.daily_1, "succès daily_1 enregistré");

  // --- Magasin : recherche ---
  ({ it } = await run("feat_modal_shop_search", A, "shop search open"));
  assert.equal(it.lastModal?.toJSON?.().custom_id || it.lastModal?.data?.custom_id, "feat_shop_search_modal");
  let modal = await runModal("feat_shop_search_modal", A, { query: "reset" }, "shop search submit");
  assert(modal.lastEdit, "la recherche modifie le message");
  assert.match(viewText({ lastUpdate: modal.lastEdit }), /Reset attente Slotomania/);
  modal = await runModal("feat_shop_search_modal", A, { query: "xyzintrouvable" }, "shop search none");
  assert.match(viewText({ lastUpdate: modal.lastEdit }), /Aucun article trouvé/);

  // --- Loterie ---
  ctx.addMemocoin(A, 5000);
  ({ it } = await run("feat_lottery_buy_1", A, "lottery buy 1"));
  assert.equal(ensure(A).features.stats.total.lottery, 1);
  assert.equal(features._test.getState().lottery.tickets[A], 1);
  ({ it } = await run("feat_lottery_buy_5", A, "lottery buy 5"));
  assert.equal(features._test.getState().lottery.tickets[A], 6);
  assert.equal(features._test.getState().lottery.pot, 1500);
  // Tirage: on force l'ancienne semaine pour déclencher le rollover
  const state = features._test.getState();
  state.lottery.weekKey = "2000-W01";
  announcements.length = 0;
  features._test.rolloverWeekly(new Date());
  assert.equal(state.lottery.drawn, false, "nouvelle semaine -> nouvelles ventes");
  assert.equal(ensure(A).features.stats.total.lottery_win, 1, "A gagne son propre tirage (seul ticket)");
  assert.equal(ensure(A).inventory >= 0, true);
  assert(announcements.some((t) => t.includes("Loterie hebdomadaire")), "annonce de loterie envoyée");

  // --- Tournoi & tournoi Pokémon ---
  ensure(B).features = { week: { key: "2000-W01", points: 250, pokemon: 4 }, stats: { total: {} } };
  ensure(A).features.week = { key: "2000-W01", points: 100, pokemon: 1 };
  state.tournament.weekKey = "2000-W01"; state.tournament.settled = false;
  state.pokemonTournament.weekKey = "2000-W01"; state.pokemonTournament.settled = false;
  announcements.length = 0;
  features._test.rolloverWeekly(new Date());
  assert.equal(state.tournament.last.podium[0].userId, B);
  assert.equal(state.tournament.last.podium[0].reward, 1500);
  assert.equal(state.pokemonTournament.last.podium[0].userId, B);
  assert.equal(ensure(B).features.stats.total.podium >= 2, true);
  assert(announcements.some((t) => t.includes("Tournoi")));

  // --- Raid ---
  ({ it } = await run("feat_open_raid", A, "raid open"));
  assert.equal(state.raid.hp, state.raid.maxHp, "raid neuf");
  ({ it } = await run("feat_raid_attack", A, "raid attack"));
  assert(state.raid.hp < state.raid.maxHp, "attaque inflige des dégâts");
  const hpAfter = state.raid.hp;
  ({ it } = await run("feat_raid_attack", A, "raid cooldown"));
  assert.equal(state.raid.hp, hpAfter, "cooldown bloque la 2e attaque");
  assert.match(it.lastFollowUp?.content || "", /recharge/i);
  state.raid.hp = 1;
  ensure(B).donjon = { powerLevel: 3, skillLevel: 2, classType: "guerrier" };
  ({ it } = await run("feat_raid_attack", B, "raid kill"));
  assert.equal(state.raid.defeated, true, "boss vaincu");
  assert(ensure(A).features.stats.total.raid_win === 1 && ensure(B).features.stats.total.raid_win === 1, "succès raid compté");
  assert(announcements.some((t) => t.includes("Raid de boss")));

  // --- Événement saisonnier (décembre 2026 -> Noël) ---
  const ev = L.getSeasonalEvent(new Date());
  ({ it } = await run("feat_open_event", A, "event open"));
  if (ev) {
    const beforeDiamonds = ensure(A).minecraft.diamonds || 0;
    ({ it } = await run("feat_event_claim", A, "event claim"));
    assert.match(viewText(it), /Cadeau ouvert/);
    assert((ensure(A).minecraft.diamonds || 0) >= beforeDiamonds);
    ({ it } = await run("feat_event_claim", A, "event claim bis"));
    assert.match(it.lastFollowUp?.content || "", /déjà ouvert/i);
  }

  // --- Morpion contre Zodi ---
  ({ it } = await run("feat_ttt", A, "ttt menu"));
  assert.match(titleOf(it), /Morpion/);
  ({ it } = await run("feat_ttt_bot", A, "ttt bot start"));
  let session = features._test.sessions.get("msg1");
  assert(session && session.mode === "bot" && session.status === "playing");
  let guard = 0;
  while (session.status === "playing" && guard++ < 12) {
    const cells = buttonsOf(it).filter((b) => b.custom_id.startsWith("feat_ttt_cell_") && !b.disabled);
    assert(cells.length > 0, "cases disponibles");
    ({ it } = await run(cells[0].custom_id, A, "ttt move"));
  }
  assert.equal(session.status, "finished", "morpion terminé");
  assert.match(viewText(it), /Égalité|gagne la partie/);
  // Rejouer
  ({ it } = await run("feat_ttt_again", A, "ttt again"));
  session = features._test.sessions.get("msg1");
  assert.equal(session.status, "playing");

  // --- Morpion duel à deux ---
  ({ it } = await run("feat_ttt_duel", A, "ttt duel start", "msg-duel"));
  session = features._test.sessions.get("msg-duel");
  assert.equal(session.status, "lobby");
  ownerMap.set("msg-duel", A); ownerMap.set("msg1", A);
  ({ it } = await run("feat_ttt_join", B, "ttt duel join", "msg-duel"));
  assert.equal(session.guestId, B);
  assert.equal(session.status, "playing");
  // C n'est pas joueur
  const { it: outsider } = await run("feat_ttt_cell_0", "333333333333333333", "ttt outsider", "msg-duel");
  assert.match(outsider.lastFollowUp?.content || "", /ne te concerne pas/);
  // B commence alors que c'est à A
  const { it: badTurn } = await run("feat_ttt_cell_0", B, "ttt bad turn", "msg-duel");
  assert.match(badTurn.lastFollowUp?.content || "", /tour de ton adversaire/);
  guard = 0;
  let current = A;
  ({ it } = await run("feat_ttt_cell_0", A, "ttt duel move", "msg-duel"));
  current = B;
  while (session.status === "playing" && guard++ < 12) {
    const cells = buttonsOf({ lastUpdate: session.lastView || null }).length ? [] : [];
    // On lit l'état réel depuis la session pour choisir une case libre.
    const free = session.board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const moveUserId = session.turn === "X" ? session.hostId : session.guestId;
    const r = await run(`feat_ttt_cell_${free[0]}`, moveUserId, "ttt duel move", "msg-duel");
    it = r.it;
    if (session.status === "finished") session.lastView = it.lastUpdate;
  }
  assert.equal(session.status, "finished", "duel terminé");
  if (session.winner !== "draw") {
    const winnerId = session.winner === "X" ? A : B;
    assert(ensure(winnerId).features.stats.total.board_win >= 1, "victoire de plateau comptée");
  }
  const { it: relaunchByB } = await run("feat_ttt_again", B, "ttt again B", "msg-duel");
  assert.match(relaunchByB.lastFollowUp?.content || "", /Seul le créateur/);

  // --- Puissance 4 contre Zodi ---
  ({ it } = await run("feat_p4", A, "p4 menu"));
  assert.match(titleOf(it), /Puissance 4/);
  ({ it } = await run("feat_p4_bot", A, "p4 bot start", "msg-p4"));
  const p4 = features._test.sessions.get("msg-p4");
  assert.equal(p4.status, "playing");
  guard = 0;
  while (p4.status === "playing" && guard++ < 60) {
    const cols = buttonsOf(it).filter((b) => b.custom_id.startsWith("feat_p4_col_") && !b.disabled);
    assert(cols.length > 0, "colonnes disponibles");
    ({ it } = await run(cols[guard % cols.length].custom_id, A, "p4 move", "msg-p4"));
  }
  assert.equal(p4.status, "finished", "puissance 4 terminé");
  // Duel P4 : lobby + join
  ({ it } = await run("feat_p4_duel", A, "p4 duel start", "msg-p4duel"));
  ({ it } = await run("feat_p4_join", B, "p4 join", "msg-p4duel"));
  assert.equal(features._test.sessions.get("msg-p4duel").guestId, B);

  // --- Règles du blackjack : paiements et options de mise ---
  assert.equal(L.BJ_MIN_BET, 10);
  assert.equal(L.BJ_MAX_BET, 100);
  assert.equal(L.bjProfit(100, "win"), 100);
  assert.equal(L.bjProfit(100, "natural"), 150);
  assert.equal(L.bjProfit(100, "push"), 0);
  assert.equal(L.bjProfit(100, "loss"), -100);
  assert.equal(L.bjProfit(100, "surrender"), -50);
  assert.equal(L.bjPayout(100, "surrender"), 50);
  assert.equal(L.bjInsuranceAmount(100), 50);
  assert.match(L.bjBetError(9, 5000), /minimum/);
  assert.match(L.bjBetError(101, 5000), /maximum/);
  assert.equal(L.bjBetError(100, 5000), null);
  const twoCards21 = [{ rank: "A", suit: "♠" }, { rank: "K", suit: "♥" }];
  const dealer17 = [{ rank: "10", suit: "♦" }, { rank: "7", suit: "♣" }];
  assert.equal(L.bjOutcome(twoCards21, dealer17, { playerNatural: true }), "natural");
  assert.equal(L.bjOutcome(twoCards21, dealer17, { playerNatural: false }), "win");
  assert.equal(L.bjCanSplit([{ rank: "8", suit: "♠" }, { rank: "8", suit: "♥" }]), true);
  assert.equal(L.bjCanSplit([{ rank: "10", suit: "♠" }, { rank: "K", suit: "♥" }]), true);
  assert.equal(L.bjCanSplit([{ rank: "8", suit: "♠" }, { rank: "9", suit: "♥" }]), false);

  async function bjResolveInsurance(session, messageId) {
    let g = 0;
    while (session.status === "insurance" && g++ < 10) {
      for (const uid of session.insurancePending.slice()) {
        await run("feat_bj_noinsure", uid, "bj no insurance", messageId);
      }
    }
  }
  async function bjFinishByStanding(session, messageId) {
    let g = 0;
    let lastIt = null;
    while (g++ < 40) {
      await bjResolveInsurance(session, messageId);
      if (session.status !== "playing") break;
      ({ it: lastIt } = await run("feat_bj_stand", session.currentPlayerId, "bj stand", messageId));
    }
    return lastIt;
  }
  function bjSetSoloHand(session, userId, bet, cards) {
    const player = session.players.find((p) => p.userId === userId);
    Object.assign(player, { bet, handIndex: 0, insurance: 0, insurancePayout: 0, staked: bet, returned: 0, net: 0 });
    player.hands = [{ bet, cards, natural: false, fromSplit: false, status: "playing", result: null, payout: 0, net: 0 }];
    return player;
  }

  // --- Blackjack contre Zodi (mise en Memocoins + plusieurs manches) ---
  ensure(A).inventory = 5000;
  ({ it } = await run("feat_blackjack", A, "bj menu"));
  assert.match(titleOf(it), /Blackjack/);
  ({ it } = await run("feat_bj_solo", A, "bj solo start", "msg-bj"));
  let bj = features._test.blackjackSessions.get("msg-bj");
  assert(bj && bj.mode === "solo" && bj.status === "betting");
  assert.match(viewText(it), /Croupier Zodi/);
  assert.match(viewText(it), /🔴/);
  // Interface de table : dos de cartes et boutons de mise rapide.
  assert.match(viewText(it), /🂠/, "dos de cartes affiché sur la table");
  const bjBetButtons = buttonsOf(it).map((b) => b.custom_id);
  for (const amount of [10, 25, 50, 100]) assert(bjBetButtons.includes(`feat_bj_bet_${amount}`), `bouton de mise rapide ${amount}`);
  assert(bjBetButtons.includes("feat_bj_bet"), "bouton Autre mise");
  const { it: bjIntruder } = await run("feat_bj_hit", B, "bj solo intruder", "msg-bj");
  assert.match(bjIntruder.lastFollowUp?.content || "", /ne te concerne pas/);
  // Mise invalide : refusée, rien n'est prélevé.
  const bjBadBet = await runModal("feat_modal_bj_bet_msg-bj", A, { bet: "5" }, "bj bet too small");
  assert.match(bjBadBet.lastReply?.content || "", /minimum/);
  const bjTooBig = await runModal("feat_modal_bj_bet_msg-bj", A, { bet: "101" }, "bj bet too big");
  assert.match(bjTooBig.lastReply?.content || "", /maximum/);
  assert.equal(bj.status, "betting");
  assert.equal(ensure(A).inventory, 5000, "aucune mise prélevée si invalide");
  // Mise valide : prélevée sur les Memocoins et cartes distribuées.
  const bjOpenBet = await run("feat_bj_bet", A, "bj bet open", "msg-bj");
  assert.match(bjOpenBet.it.lastModal?.toJSON?.().custom_id || bjOpenBet.it.lastModal?.data?.custom_id || "", /^feat_modal_bj_bet_msg-bj$/);
  const bjBet = await runModal("feat_modal_bj_bet_msg-bj", A, { bet: "100" }, "bj bet solo");
  assert.match(bjBet.lastReply?.content || "", /100 Memocoins/);
  assert.equal(ensure(A).inventory, 4900, "mise prélevée sur les Memocoins");
  assert(["playing", "insurance", "finished"].includes(bj.status), "manche lancée après la mise");
  assert.equal(bj.round, 1);
  assert.equal(bj.players[0].bet, 100);
  const bjEnd1 = await bjFinishByStanding(bj, "msg-bj");
  assert.equal(bj.status, "betting", "retour automatique aux mises, sans bouton Continuer");
  const bjEnd1View = bjEnd1 ? viewText(bjEnd1) : viewText({ lastUpdate: bjBet.lastEdit });
  assert.match(bjEnd1View, /Manche 1 terminée/, "résultat de la manche affiché sur la table");
  assert.match(bjEnd1View, /[\u{1F0A1}-\u{1F0DE}]/u, "cartes affichées en emoji");
  assert.match(bjEnd1View, /Gagné|Perdu|Égalité|Dépasse 21|Abandon|Blackjack naturel/, "résultat de la main affiché");
  assert.match(bj.lastSummary, /Manche 1 terminée/, "résultat de la manche affiché");
  const bjP = bj.players[0];
  const bjHand1 = bjP.hands[0];
  assert.equal(bjHand1.result, L.bjOutcome(bjHand1.cards, bj.dealerHand, { playerNatural: bjHand1.natural }));
  assert.equal(bjHand1.payout, L.bjPayout(100, bjHand1.result));
  assert.equal(bjP.staked, 100);
  assert.equal(bjP.net, bjHand1.payout - 100);
  assert(ensure(A).inventory >= 4900 + bjHand1.payout, "paiement crédité (mise comprise)");
  assert.equal(bjP.totalGain, bjP.net);
  assert.equal(bjP.rounds, 1);
  // Enchaînement direct : mise remise à zéro automatiquement, la manche suivante part dès la mise validée.
  assert.equal(bj.status, "betting", "retour automatique à la phase de mises");
  assert.equal(bj.players[0].bet, 0, "mise réinitialisée automatiquement");
  const totalBefore = bj.players[0].totalGain;
  const bjBetOpen2 = await run("feat_bj_bet", A, "bj bet open round 2", "msg-bj");
  const bjModal2 = bjBetOpen2.it.lastModal?.toJSON?.() || bjBetOpen2.it.lastModal?.data || {};
  const bjModal2Value = bjModal2.components?.[0]?.components?.[0]?.value || "";
  assert.equal(bjModal2Value, "100", "la dernière mise est proposée par défaut");
  await runModal("feat_modal_bj_bet_msg-bj", A, { bet: "50" }, "bj bet solo round 2");
  assert.equal(bj.round, 2, "deuxième manche sans clic sur Continuer");
  await bjFinishByStanding(bj, "msg-bj");
  assert.equal(bj.status, "betting", "encore une manche enchaînée");
  assert.equal(bj.players[0].rounds, 2, "deux manches jouées");
  assert.equal(bj.players[0].totalGain, totalBefore + bj.players[0].net, "gains cumulés sur 2 manches");
  // Mise rapide en un clic (bouton Miser 50) : la manche 3 part sans fenêtre.
  ({ it } = await run("feat_bj_bet_50", A, "bj quick bet 50", "msg-bj"));
  assert.equal(bj.round, 3, "mise rapide en un clic lance la manche");
  assert.equal(bj.players[0].hands[0].bet, 50);
  const bjQuickView = viewText(it);
  assert.match(bjQuickView, /Blackjack — Manche 3/);
  assert.match(bjQuickView, /[\u{1F0A1}-\u{1F0DE}]/u, "cartes du croupier ou du joueur en emoji");
  await bjFinishByStanding(bj, "msg-bj");
  assert.equal(bj.status, "betting");

  // --- Options de mise : abandon, doubler, séparer, assurance ---
  const bjS = features._test.blackjackSessions.get("msg-bj");
  // Abandon : la moitié de la mise est rendue.
  ensure(A).inventory = 5000;
  Object.assign(bjS, { round: 5, status: "playing", turnIndex: 0, currentPlayerId: A, dealerHand: dealer17.map((c) => ({ ...c })), deck: [{ rank: "2", suit: "♠" }], insurancePending: [] });
  bjSetSoloHand(bjS, A, 100, [{ rank: "10", suit: "♠" }, { rank: "6", suit: "♥" }]);
  ({ it } = await run("feat_bj_surrender", A, "bj surrender", "msg-bj"));
  assert.equal(bjS.status, "betting", "retour automatique aux mises après abandon");
  assert.equal(bjS.players[0].hands[0].result, "surrender");
  assert.equal(bjS.players[0].hands[0].payout, 50, "moitié de la mise rendue");
  assert.equal(bjS.players[0].net, -50, "abandon = perte de la moitié de la mise");
  assert(ensure(A).inventory >= 5050, "50 Memocoins rendus");
  // Doubler : mise doublée, une seule carte, puis la main est finie.
  ensure(A).inventory = 5000;
  Object.assign(bjS, { round: 6, status: "playing", turnIndex: 0, currentPlayerId: A, dealerHand: dealer17.map((c) => ({ ...c })), deck: [{ rank: "9", suit: "♠" }], insurancePending: [] });
  bjSetSoloHand(bjS, A, 100, [{ rank: "5", suit: "♠" }, { rank: "6", suit: "♥" }]);
  ({ it } = await run("feat_bj_double", A, "bj double", "msg-bj"));
  assert.equal(bjS.players[0].hands[0].bet, 200, "mise doublée");
  assert.equal(bjS.players[0].hands[0].cards.length, 3, "une seule carte en plus");
  assert.equal(bjS.status, "betting", "retour automatique aux mises après avoir doublé");
  assert.equal(bjS.players[0].hands[0].result, "win", "20 contre 17");
  assert.equal(bjS.players[0].hands[0].payout, 400, "mise 200 + gain 200");
  assert.equal(bjS.players[0].net, 200);
  assert.equal(bjS.players[0].staked, 200);
  assert(ensure(A).inventory >= 5300, "100 Memocoins débités pour doubler puis 400 rendus");
  // Séparer : 2 mains de mise égale, règlement séparé.
  ensure(A).inventory = 5000;
  Object.assign(bjS, { round: 7, status: "playing", turnIndex: 0, currentPlayerId: A, dealerHand: dealer17.map((c) => ({ ...c })), deck: [{ rank: "9", suit: "♣" }, { rank: "2", suit: "♦" }], insurancePending: [] });
  bjSetSoloHand(bjS, A, 100, [{ rank: "8", suit: "♠" }, { rank: "8", suit: "♥" }]);
  ({ it } = await run("feat_bj_split", A, "bj split", "msg-bj"));
  assert.equal(bjS.players[0].hands.length, 2, "deux mains");
  assert.equal(bjS.players[0].staked, 200, "mise égale ajoutée pour la 2e main");
  assert.equal(bjS.status, "playing");
  const bjSplitView = viewText(it);
  assert.match(bjSplitView, /Main 1 :/, "deux mains affichées sur la table");
  assert.match(bjSplitView, /Main 2 :/);
  assert.match(bjSplitView, /👈/, "main en cours mise en avant");
  assert.match(bjSplitView, /[\u{1F0A1}-\u{1F0DE}]/u, "cartes affichées en emoji");
  ({ it } = await run("feat_bj_stand", A, "bj split stand 1", "msg-bj"));
  assert.equal(bjS.status, "playing", "la 2e main reste à jouer");
  assert.equal(bjS.currentPlayerId, A);
  ({ it } = await run("feat_bj_stand", A, "bj split stand 2", "msg-bj"));
  assert.equal(bjS.status, "betting", "retour automatique aux mises après la 2e main");
  assert.equal(bjS.players[0].hands[0].result, "loss", "10 contre 17");
  assert.equal(bjS.players[0].hands[1].result, "push", "17 contre 17");
  assert.equal(bjS.players[0].hands[0].payout, 0);
  assert.equal(bjS.players[0].hands[1].payout, 100, "mise remboursée sur l'égalité");
  assert.equal(bjS.players[0].net, -100);
  assert(ensure(A).inventory >= 5000, "100 débités pour séparer, 100 rendus sur l'égalité");
  // Assurance gagnée : le croupier a un blackjack.
  ensure(A).inventory = 5000;
  Object.assign(bjS, { round: 8, status: "insurance", turnIndex: 0, currentPlayerId: null, dealerHand: [{ rank: "A", suit: "♦" }, { rank: "K", suit: "♣" }], deck: [], insurancePending: [A] });
  bjSetSoloHand(bjS, A, 100, [{ rank: "10", suit: "♠" }, { rank: "9", suit: "♥" }]);
  ({ it } = await run("feat_bj_insure", A, "bj insure", "msg-bj"));
  assert.equal(bjS.players[0].insurance, 50, "assurance = moitié de la mise");
  assert.equal(bjS.players[0].staked, 150);
  assert.equal(bjS.players[0].insurancePayout, 150, "assurance payée 2 contre 1");
  assert.equal(bjS.status, "betting", "retour automatique aux mises après l'assurance");
  assert.equal(bjS.players[0].hands[0].result, "loss", "le croupier a blackjack");
  assert.equal(bjS.players[0].net, 0, "perte de la main (-100) compensée par l'assurance (+100)");
  assert(ensure(A).inventory >= 5100, "50 débités, 150 rendus par l'assurance");
  // Assurance perdue : le croupier n'a pas de blackjack, la manche continue.
  ensure(A).inventory = 5000;
  Object.assign(bjS, { round: 9, status: "insurance", turnIndex: 0, currentPlayerId: null, dealerHand: [{ rank: "A", suit: "♦" }, { rank: "8", suit: "♣" }], deck: [{ rank: "2", suit: "♣" }], insurancePending: [A] });
  bjSetSoloHand(bjS, A, 100, [{ rank: "10", suit: "♠" }, { rank: "9", suit: "♥" }]);
  ({ it } = await run("feat_bj_insure", A, "bj insure lost", "msg-bj"));
  assert.equal(bjS.status, "playing", "la manche continue");
  assert.equal(bjS.players[0].insurance, 50);
  assert.equal(bjS.players[0].insurancePayout, 0);
  assert.equal(bjS.currentPlayerId, A);
  await bjFinishByStanding(bjS, "msg-bj");
  assert.equal(bjS.status, "betting", "retour automatique aux mises après l'assurance perdue");
  assert.equal(bjS.players[0].hands[0].result, "push", "19 contre 19 : égalité");
  assert.equal(bjS.players[0].hands[0].payout, 100, "mise remboursée sur l'égalité");
  assert.equal(bjS.players[0].net, -50, "l'assurance perdue coûte 50 Memocoins");

  // --- Blackjack multijoueur (jusqu'à 5 joueurs) ---
  ensure(A).inventory = 5000;
  ensure(B).inventory = 5000;
  ({ it } = await run("feat_bj_multi", A, "bj multi start", "msg-bjm"));
  bj = features._test.blackjackSessions.get("msg-bjm");
  assert.equal(bj.status, "lobby");
  ownerMap.set("msg-bjm", A);
  ({ it } = await run("feat_bj_join", B, "bj multi join", "msg-bjm"));
  assert.equal(bj.players.length, 2);
  assert.match(viewText(it), /🔴/);
  assert.match(viewText(it), /🔵/);
  const { it: bjLaunchByB } = await run("feat_bj_start", B, "bj multi start B", "msg-bjm");
  assert.match(bjLaunchByB.lastFollowUp?.content || "", /Seul le créateur/);
  ({ it } = await run("feat_bj_start", A, "bj multi launch", "msg-bjm"));
  assert.equal(bj.status, "betting", "la table passe aux mises");
  // A mise, B pas encore : les cartes ne sont pas distribuées et A peut encore changer sa mise.
  await runModal("feat_modal_bj_bet_msg-bjm", A, { bet: "100" }, "bj bet multi A");
  assert.equal(bj.players.find((p) => p.userId === A).bet, 100);
  assert.equal(ensure(A).inventory, 4900);
  assert.equal(bj.status, "betting", "en attente de la mise de B");
  await runModal("feat_modal_bj_bet_msg-bjm", A, { bet: "50" }, "bj bet multi A change");
  assert.equal(bj.players.find((p) => p.userId === A).bet, 50);
  assert.equal(ensure(A).inventory, 4950, "différence de mise remboursée");
  assert.equal(bj.round, 0, "cartes pas encore distribuées");
  // Dès que tout le monde a misé, les cartes sont distribuées sans clic sur Distribuer.
  await runModal("feat_modal_bj_bet_msg-bjm", B, { bet: "100" }, "bj bet multi B");
  assert.equal(ensure(B).inventory, 4900);
  assert.equal(bj.round, 1, "manche distribuée automatiquement");
  if (bj.status === "playing") {
    const notCurrent = bj.currentPlayerId === A ? B : A;
    const { it: bjBadTurn } = await run("feat_bj_stand", notCurrent, "bj multi bad turn", "msg-bjm");
    assert.match(bjBadTurn.lastFollowUp?.content || "", /pas ton tour/);
  }
  await bjFinishByStanding(bj, "msg-bjm");
  assert.equal(bj.status, "betting", "retour automatique aux mises en multijoueur");
  assert.equal(bj.players.length, 2);
  assert(bj.players.every((p) => p.rounds === 1), "chaque joueur a joué la manche");
  assert(bj.players.every((p) => p.hands.every((h) => h.payout === L.bjPayout(h.bet, h.result))), "paiements selon la mise");
  assert(bj.players.every((p) => p.bet === 0), "mises remises à zéro automatiquement");
  // Manche suivante en multijoueur : pas de bouton Continuer, il suffit de remiser.
  await runModal("feat_modal_bj_bet_msg-bjm", A, { bet: "100" }, "bj multi bet round 2 A");
  assert.equal(bj.round, 1, "la manche 2 attend la mise de B");
  await runModal("feat_modal_bj_bet_msg-bjm", B, { bet: "100" }, "bj multi bet round 2 B");
  assert.equal(bj.round, 2, "deuxième manche lancée automatiquement");
  await bjFinishByStanding(bj, "msg-bjm");
  assert.equal(bj.status, "betting");
  assert.equal(bj.round, 2, "deuxième manche en multijoueur");
  assert(bj.players.every((p) => p.rounds === 2), "deux manches jouées par joueur");
  // Mise rapide en multijoueur : un joueur autre que le créateur peut cliquer aussi.
  ({ it } = await run("feat_bj_bet_25", A, "bj multi quick A", "msg-bjm"));
  assert.equal(bj.round, 2, "la manche 3 attend la mise de B");
  ({ it } = await run("feat_bj_bet_25", B, "bj multi quick B", "msg-bjm"));
  assert.equal(bj.round, 3, "mise rapide des deux joueurs : la manche 3 démarre");
  assert(bj.players.every((p) => p.hands[0].bet === 25), "mise rapide appliquée à chacun");
  await bjFinishByStanding(bj, "msg-bjm");
  assert.equal(bj.status, "betting");
  assert(bj.players.every((p) => p.rounds === 3), "troisième manche jouée par joueur");
  // Table complète à 5 joueurs
  await run("feat_bj_multi", A, "bj max start", "msg-bjmax");
  const bjMax = features._test.blackjackSessions.get("msg-bjmax");
  for (const uid of [B, "444444444444444444", "555555555555555555", "666666666666666666"]) {
    await run("feat_bj_join", uid, "bj max join", "msg-bjmax");
  }
  assert.equal(bjMax.players.length, 5);
  const { it: bjFull } = await run("feat_bj_join", "777777777777777777", "bj max full", "msg-bjmax");
  assert.match(bjFull.lastFollowUp?.content || "", /complète/);

  // --- Pendu ---
  ({ it } = await run("feat_hangman", A, "hangman menu"));
  ({ it } = await run("feat_hangman_new", A, "hangman start", "msg-hang"));
  let game = features._test.hangmanGames.get("msg-hang");
  assert(game && game.status === "playing");
  ({ it } = await run("feat_modal_hangman_letter", A, "hangman letter open", "msg-hang"));
  assert.match(it.lastModal?.toJSON?.().custom_id || it.lastModal?.data?.custom_id, /^feat_hangman_modal_msg-hang$/);
  // Écrire le mot au complet
  const letters = [...new Set(game.word.split(""))];
  let lastModal = null;
  for (const letter of letters) {
    lastModal = await runModal(`feat_hangman_modal_msg-hang`, A, { letter }, "hangman letter " + letter);
  }
  assert.equal(game.status, "won", "pendu gagné");
  assert.equal(ensure(A).features.stats.total.pendu_win, 1);
  assert.match(lastModal.lastReply?.content || "", /Memocoins/);
  // Pendu perdu
  ({ it } = await run("feat_hangman_new", A, "hangman restart", "msg-hang"));
  game = features._test.hangmanGames.get("msg-hang");
  for (let i = 0; i < 6; i++) {
    const wrong = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !game.word.includes(l) && !game.guessed.includes(l));
    await runModal(`feat_hangman_modal_msg-hang`, A, { letter: wrong }, "hangman wrong " + wrong);
  }
  assert.equal(game.status, "lost", "pendu perdu après 6 erreurs");

  // --- Devinettes de Zodi ---
  ({ it } = await run("feat_quiz", A, "quiz open"));
  assert.match(titleOf(it), /Devinette/);
  const quizIdx = ensure(A).features.quiz.current;
  ({ it } = await run("feat_quiz_hint", A, "quiz hint"));
  assert.match(viewText(it), /Indice/);
  ({ it } = await run(`feat_modal_quiz_answer_${quizIdx}`, A, "quiz answer open"));
  assert.match(it.lastModal?.toJSON?.().custom_id || it.lastModal?.data?.custom_id, new RegExp(`^feat_quiz_modal_${quizIdx}_`));
  const question = L.QUIZ_BANK[quizIdx];
  const good = await runModal(`feat_quiz_modal_${quizIdx}_msg1`, A, { answer: question.answers[0] }, "quiz good");
  assert.equal(ensure(A).features.stats.total.quiz_win, 1, "bonne réponse comptée");
  assert(ensure(A).features.quiz.current !== quizIdx, "question suivante");
  assert.match(good.lastReply?.content || "", /Bonne réponse/);
  const nextIdx = ensure(A).features.quiz.current;
  const bad = await runModal(`feat_quiz_modal_${nextIdx}_msg1`, A, { answer: "réponse totalement fausse" }, "quiz bad");
  assert.match(bad.lastReply?.content || "", /ce n'est pas la bonne réponse/i);
  ({ it } = await run("feat_quiz_new", A, "quiz new"));
  assert(it.lastUpdate);

  // --- Admin : tableau de bord, jeux on/off, jeux désactivés ---
  ({ it } = await run("feat_admin_dashboard", A, "admin refused"));
  assert.match(it.lastFollowUp?.content || "", /Accès réservé/);
  ({ it } = await run("feat_admin_dashboard", ADMIN, "admin dashboard", "msg-admin"));
  assert.match(titleOf(it), /Tableau de bord/);
  ({ it } = await run("feat_admin_toggles", ADMIN, "admin toggles", "msg-admin"));
  assert.match(titleOf(it), /Jeux on\/off/);
  ({ it } = await run("feat_toggle_minecraft", ADMIN, "toggle minecraft", "msg-admin"));
  assert.equal(features._test.getState().toggles.minecraft, true);
  const blocked = makeInteraction("jeu_minecraft", A, "msg-x");
  assert.equal(await features.handleComponent(blocked), true, "jeu désactivé bloqué");
  assert.match(blocked.lastFollowUp?.content || "", /désactivé/);
  const adminAllowed = makeInteraction("jeu_minecraft", ADMIN, "msg-x");
  assert.equal(await features.handleComponent(adminAllowed), false, "l'admin garde l'accès");
  ({ it } = await run("feat_toggle_minecraft", ADMIN, "toggle minecraft off", "msg-admin"));
  assert.equal(features._test.getState().toggles.minecraft, false);
  // Jeu désactivé (nouveau jeu)
  await run("feat_toggle_pendu", ADMIN, "toggle pendu", "msg-admin");
  ({ it } = await run("feat_hangman_new", A, "pendu disabled", "msg-hang"));
  assert.match(it.lastFollowUp?.content || "", /désactivé/);
  await run("feat_toggle_pendu", ADMIN, "toggle pendu off", "msg-admin");

  // --- Sauvegarde automatique ---
  assert.equal(features._test.runBackupIfDue(true), true, "sauvegarde créée");
  const backupsDir = path.join(tmpDir, "backups");
  const files = fs.readdirSync(backupsDir).filter((n) => /^data-\d{8}-\d{4}\.json$/.test(n));
  assert.equal(files.length, 1, "un fichier de sauvegarde");
  const copy = JSON.parse(fs.readFileSync(path.join(backupsDir, files[0]), "utf8"));
  assert(copy.users && Object.keys(copy.users).length >= 1, "la sauvegarde contient les données");
  features._test.runBackupIfDue(true);
  assert(fs.readdirSync(backupsDir).length <= 12, "rotation des sauvegardes");

  // --- Limite de propriétaire sur les écrans de nouveautés ---
  ownerMap.set("msg-owner", A);
  const stranger = makeInteraction("feat_open_daily", B, "msg-owner");
  await features.handleComponent(stranger);
  assert.match(stranger.lastFollowUp?.content || "", /Seul l'utilisateur/);

  assert(announcements.length >= 3, "des annonces ont été envoyées");
  assert(users.size >= 2, "des joueurs ont été enregistrés");
}

test("parcours complet des nouveautés (module features)", async () => {
  await main();
});
