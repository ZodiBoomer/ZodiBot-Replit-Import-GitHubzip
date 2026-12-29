const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const L = require(path.resolve(__dirname, "..", "discord-bot", "features", "logic.js"));

test("dates : jour, semaine ISO et mois (Europe/Paris)", () => {
  const monday = new Date("2026-12-21T10:00:00+01:00");
  const sunday = new Date("2026-12-27T22:00:00+01:00");
  assert.equal(L.parisDayKey(monday), "2026-12-21");
  assert.equal(L.parisWeekKey(monday), L.parisWeekKey(sunday));
  assert.match(L.parisWeekKey(monday), /^\d{4}-W\d{2}$/);
  assert.notEqual(L.parisWeekKey(new Date("2026-12-28T10:00:00+01:00")), L.parisWeekKey(monday));
  assert.equal(L.parisMonthKey(monday), "2026-12");
  assert.equal(L.getMsUntilNextParisMidnight(monday) > 0, true);
});

test("dimanche : detection avant/apres 20h (Paris)", () => {
  assert.equal(L.parisParts(new Date("2026-12-20T20:00:00+01:00")).weekday, 6);
  assert.equal(L.isSundayAfter(20, 0, new Date("2026-12-20T20:00:00+01:00")), true);
  assert.equal(L.isSundayAfter(20, 0, new Date("2026-12-20T19:59:00+01:00")), false);
  assert.equal(L.isSundayAfter(20, 0, new Date("2026-12-21T20:30:00+01:00")), false);
  assert.equal(L.isSundayAfter(20, 30, new Date("2026-12-20T20:30:00+01:00")), true);
});

test("recompense quotidienne : 300 puis bonus jusqu'a 900", () => {
  assert.equal(L.dailyReward(1), 300);
  assert.equal(L.dailyReward(2), 400);
  assert.equal(L.dailyReward(4), 600);
  assert.equal(L.dailyReward(7), 900);
  assert.equal(L.dailyReward(30), 900);
});

test("quetes journalieres : 3 quetes deterministes par jour", () => {
  const a = L.getDailyQuests("2026-12-21");
  const b = L.getDailyQuests("2026-12-21");
  const c = L.getDailyQuests("2026-12-22");
  assert.equal(a.length, 3);
  assert.deepEqual(a.map((q) => q.id), b.map((q) => q.id));
  assert.notDeepEqual(a.map((q) => q.id), c.map((q) => q.id));
  assert.deepEqual([...new Set(a.map((q) => q.group))].sort(), ["jeux", "nouveautes", "quotidien"]);
  for (const q of a) {
    assert(q.target >= 1 && q.reward > 0 && q.label && q.track);
  }
});

test("succes : identifiants uniques et regles coherentes", () => {
  const ids = L.ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(L.ACHIEVEMENTS.length, 25);
  const rich = L.getAchievementById("rich_1k");
  const base = { stats: { total: {} }, daily: {} };
  assert.equal(rich.check(base, 999), false);
  assert.equal(rich.check(base, 1000), true);
  const first = L.getAchievementById("daily_1");
  assert.equal(first.check(base, 0), false);
  assert.equal(first.check({ stats: { total: { daily: 1 } }, daily: {} }, 0), true);
});

test("loterie : gagnant pondere par les tickets", () => {
  assert.equal(L.pickLotteryWinner({}), null);
  assert.equal(L.pickLotteryWinner({ a: 0, b: 0 }), null);
  assert.equal(L.pickLotteryWinner({ a: 3 }), "a");
  assert.equal(L.totalTickets({ a: 3, b: 2 }), 5);
  for (let i = 0; i < 30; i++) {
    const w = L.pickLotteryWinner({ a: 1, b: 4 });
    assert(w === "a" || w === "b");
  }
});

test("tournoi : podium trie avec recompenses", () => {
  const podium = L.buildPodium([
    { userId: "a", points: 10 },
    { userId: "b", points: 50 },
    { userId: "c", points: 0 },
    { userId: "d", points: 30 }
  ], L.TOURNAMENT_REWARDS);
  assert.deepEqual(podium.map((p) => [p.userId, p.points, p.reward]), [["b", 50, 1500], ["d", 30, 750], ["a", 10, 350]]);
  assert.deepEqual(L.buildPodium([], L.TOURNAMENT_REWARDS), []);
});

test("raid : degats, critique et recompenses", () => {
  const normal = L.computeRaidDamage({ powerLevel: 2, skillLevel: 1, classType: "guerrier" }, () => 0.99);
  assert.equal(normal.crit, false);
  assert.equal(normal.damage, 40 + 20 + 6 + 6 + Math.floor(0.99 * 21));
  const crit = L.computeRaidDamage({ powerLevel: 0, skillLevel: 0, classType: "mage" }, () => 0);
  assert.equal(crit.crit, true);
  assert.equal(crit.damage, Math.round(40 * 1.5));
  const rewards = L.computeRaidRewards({ a: 100, b: 300, c: 0 }, 400);
  assert.equal(rewards.length, 2);
  const b = rewards.find((r) => r.userId === "b");
  const a = rewards.find((r) => r.userId === "a");
  assert.equal(b.top, true);
  assert.equal(a.top, false);
  assert(b.reward > a.reward);
  assert(a.reward >= L.RAID_PARTICIPATION_REWARD);
});

test("evenements saisonniers : Noel, Halloween, aucun", () => {
  const christmas = L.getSeasonalEvent(new Date("2026-12-21T12:00:00+01:00"));
  assert.equal(christmas.key, "christmas");
  const halloween = L.getSeasonalEvent(new Date("2026-10-28T12:00:00+01:00"));
  assert.equal(halloween.key, "halloween");
  assert.equal(L.getSeasonalEvent(new Date("2026-07-14T12:00:00+02:00")), null);
  const gift1 = L.getSeasonalGift(christmas, "2026-12-21:u1");
  const gift2 = L.getSeasonalGift(christmas, "2026-12-21:u1");
  assert.deepEqual(gift1, gift2);
  assert(gift1.amount > 0 && gift1.coins > 0);
  assert.match(L.describeNextSeasonalEvent(new Date("2026-07-14T12:00:00+02:00")), /Halloween/);
});

test("morpion : victoire, egalite et bot", () => {
  assert.equal(L.tttWinner(["X", "X", "X", null, "O", null, "O", null, null]), "X");
  assert.equal(L.tttWinner(["X", "O", "X", "X", "O", "O", "O", "X", "X"]), "draw");
  assert.equal(L.tttWinner(Array(9).fill(null)), null);
  const toWin = ["O", "O", null, "X", "X", null, null, null, null];
  assert.equal(L.tttBotMove(toWin, "O", "X", () => 0), 2);
  const toBlock = ["X", "X", null, "O", null, null, null, null, null];
  assert.equal(L.tttBotMove(toBlock, "O", "X", () => 0), 2);
  const free = Array(9).fill(null);
  assert.equal(L.tttBotMove(free, "O", "X", () => 0), 4);
});

test("puissance 4 : chute, victoire et bot", () => {
  const board = L.p4NewBoard();
  assert.equal(L.p4Drop(board, 0, "X"), 5);
  assert.equal(L.p4Drop(board, 0, "O"), 4);
  for (let c = 0; c < 4; c++) L.p4Drop(board, c, "X");
  assert.equal(L.p4Winner(board, "X"), "X");
  const col = L.p4NewBoard();
  for (let i = 0; i < 4; i++) assert(L.p4Drop(col, 3, "O") >= 0);
  assert.equal(L.p4Winner(col, "O"), "O");
  const diag = L.p4NewBoard();
  diag[5][0] = "X"; diag[4][1] = "X"; diag[3][2] = "X"; diag[2][3] = "X";
  assert.equal(L.p4Winner(diag, "X"), "X");
  const winBoard = L.p4NewBoard();
  winBoard[5][0] = "O"; winBoard[5][1] = "O"; winBoard[5][2] = "O";
  assert.equal(L.p4BotMove(winBoard, "O", "X", () => 0.99), 3);
  const blockBoard = L.p4NewBoard();
  blockBoard[5][0] = "X"; blockBoard[5][1] = "X"; blockBoard[5][2] = "X";
  assert.equal(L.p4BotMove(blockBoard, "O", "X", () => 0.99), 3);
});

test("blackjack : cartes affichees en emoji pour la table", () => {
  assert.equal(L.bjCardEmoji({ rank: "A", suit: "♠" }), "🂡");
  assert.equal(L.bjCardEmoji({ rank: "10", suit: "♥" }), String.fromCodePoint(0x1f0ba));
  assert.equal(L.bjCardEmoji({ rank: "K", suit: "♣" }), String.fromCodePoint(0x1f0de));
  assert.equal(L.bjCardEmoji({ rank: "Q", suit: "♦" }), String.fromCodePoint(0x1f0cd));
  assert.equal(L.bjCardEmoji(null), L.BJ_CARD_BACK);
  assert.equal(L.bjFormatHandEmoji([{ rank: "A", suit: "♠" }, { rank: "K", suit: "♥" }], true), `🂡 ${L.BJ_CARD_BACK}`);
  assert.equal(L.bjFormatHandEmoji([]), `${L.BJ_CARD_BACK} ${L.BJ_CARD_BACK}`);
});

test("pendu : masque, recompenses et banque de mots valide", () => {
  assert.equal(L.hangmanMask("CHAT", ["C", "A"]), "C ▫️ A ▫️");
  assert.equal(L.hangmanReward(0), 250);
  assert.equal(L.hangmanReward(2), 150);
  assert.equal(L.hangmanReward(5), 100);
  for (const entry of L.HANGMAN_WORDS) {
    assert.match(entry.word, /^[A-Z]{3,}$/);
    assert(entry.cat.length > 0);
  }
});

test("devinettes : reponses acceptees et refusees", () => {
  const q = L.QUIZ_BANK.find((item) => item.answers.includes("paris"));
  assert.equal(L.checkQuizAnswer(q, "Paris"), true);
  assert.equal(L.checkQuizAnswer(q, "  la capitale : PARIS ! "), true);
  assert.equal(L.checkQuizAnswer(q, "Londres"), false);
  const q64 = L.QUIZ_BANK.find((item) => item.answers.includes("64"));
  assert.equal(L.checkQuizAnswer(q64, "64"), true);
  assert.equal(L.checkQuizAnswer(q64, "soixante-quatre"), true);
  assert.equal(L.checkQuizAnswer(q64, "soixante-cinq"), false);
});

test("magasin : recherche d'articles", () => {
  assert.deepEqual(L.searchShopCatalog(""), []);
  const reset = L.searchShopCatalog("reset");
  assert(reset.length >= 4);
  assert(reset.some((r) => r.name.includes("Slotomania")));
  const obs = L.searchShopCatalog("obsidienne");
  assert.equal(obs.length, 1);
  assert.equal(obs[0].cat, "minecraft");
  assert.equal(L.searchShopCatalog("introuvable xyz").length, 0);
});

test("annonces : salon des jeux choisi en priorite", () => {
  const ch = (name) => ({ name });
  assert.equal(L.pickAnnouncementChannel([ch("✦・commandes"), ch("🎮・jeux・zodi・bot"), ch("jeux-autres")]).name, "🎮・jeux・zodi・bot");
  assert.equal(L.pickAnnouncementChannel([ch("commandes"), ch("salon-jeux")]).name, "salon-jeux");
  assert.equal(L.pickAnnouncementChannel([ch("commandes"), ch("général")]), null);
  assert.equal(L.pickAnnouncementChannel([]), null);
  assert.equal(L.pickAnnouncementChannel(null), null);
});

test("barre de progression", () => {
  assert.equal(L.progressBar(0, 10), "▱▱▱▱▱▱▱▱▱▱");
  assert.equal(L.progressBar(10, 10), "▰▰▰▰▰▰▰▰▰▰");
  assert.equal(L.progressBar(5, 10).length, 10);
});
