const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.join(__dirname, "../src/glnavigator/web/static");
const decks = require(path.join(root, "regionals.json"));

// Run the same scripts the page loads. Only the card metadata needed by
// the generation code is stubbed; deck IDs and quantities are real.
function setup() {
  const catalog = new Map();
  for (const list of Object.values(decks)) {
    for (const id of Object.keys(list.cards)) {
      catalog.set(id, {
        id,
        name: id,
        cost: 1,
        card_type: "Character",
        counter: 1000,
        sub_types: "",
        effect_text: "",
        trigger: id === "OP18-038",
      });
    }
  }
  const context = vm.createContext({
    catalog,
    decks,
    pct1: (n) => String(n),
    $: () => ({}),
    window: { addEventListener() {} },
    renderDrillScenario() {},
    setInterval() {},
    localStorage: {
      getItem() {
        return this.saved;
      },
    },
  });
  for (const file of ["lethal", "search-odds", "matches", "daily"])
    vm.runInContext(
      fs.readFileSync(path.join(root, file + ".js"), "utf8"),
      context,
    );
  vm.runInContext("regionalDecks = decks", context);
  return context;
}

test("daily five is date-specific and every visible card comes from the list", () => {
  const { dailySet } = setup();
  for (let day = 20600; day < 20700; day++) {
    const set = dailySet(day);
    assert.equal(set.length, 5);
    assert.deepEqual(set, dailySet(day));
    assert.notEqual(set[0].q, dailySet(day + 1)[0].q);
    assert.equal(new Set(set.map((s) => s.q)).size, 5);
    const lethal = set[4];
    let attached = lethal.leaderDon;
    assert.equal(lethal.leader, `#1 · ${5 + attached}K`);
    for (const [id, note, don] of lethal.field) {
      if (!note.startsWith("#")) continue;
      const base = id === "OP16-056" ? 5 : 7;
      assert.ok(note.endsWith(`· ${base + don}K`));
      attached += don;
    }
    assert.equal(attached + lethal.rested + lethal.don, 10);
    for (const s of set) {
      assert.ok(s.choices[s.answer]);
      assert.equal(new Set(s.choices).size, s.choices.length);
      assert.equal(s.enemyHand, undefined);
      assert.ok(s.hidden >= 2 && s.rested >= 0);
      for (const [key, field, trash, hand, unknown] of [
        [s.attacker, s.field, s.ownTrash, s.hand, s.ownDeck + s.ownLife],
        [
          s.defender,
          s.enemy,
          s.enemyTrash,
          [],
          s.enemyDeck + s.life + s.hidden,
        ],
      ]) {
        assert.ok(field.length >= 3);
        const counts = { ...decks[key].cards };
        for (const id of [...field.map(([id]) => id), ...trash, ...hand])
          assert.ok(counts[id]-- > 0, `${key}: ${id}`);
        assert.equal(
          Object.values(counts).reduce((a, b) => a + b, 0),
          unknown,
        );
      }
    }
  }
});

test("the unblockable play names the event in both the answer and explanation", () => {
  const question = setup().boardPuzzle(6, Math.random);
  for (const text of [question.choices[question.answer], question.why]) {
    assert.match(text, /There's No Authority in the World That Lasts Forever!!!/);
    assert.doesNotMatch(text, /OP17-055/);
  }
});

test("Franky can pivot to a blocker and keep exactly 5K Counter", () => {
  const { dailySet, dayNumber } = setup();
  const today = dayNumber(new Date(2026, 11, 27));
  for (let week = 0; week < 52; week++) {
    const [s] = dailySet(today + 7 * week);
    assert.equal(s.life, 1);
    assert.equal(s.ownLife, 1);
    assert.equal(s.don, 9);
    assert.deepEqual([...s.hand.slice(0, 2)], ["OP18-029", "OP18-072"]);
    assert.ok(["OP18-031", "EB02-017", "OP18-061"].includes(s.hand[2]));
    assert.ok(["OP18-076", "OP18-077", "OP18-078"].includes(s.hand[3]));
    assert.ok(s.enemyTrash.filter(id => id === "OP17-056").length < 4);
    assert.match(s.choices[s.answer], /Play The Franky Family/);
  }
});

test("local midnight resets answers; only completed consecutive days extend a streak", () => {
  const { loadDaily, dayNumber, localStorage } = setup();
  const day = dayNumber(new Date(2026, 2, 8, 23, 59));
  assert.equal(dayNumber(new Date(2026, 2, 9)), day + 1);
  localStorage.saved = JSON.stringify({ day, previous: 3, picks: [0, 1] });
  assert.equal(loadDaily(day).picks.length, 2);
  assert.equal(loadDaily(day + 1).previous, 0);
  localStorage.saved = JSON.stringify({
    day,
    previous: 3,
    picks: [0, 1, 2, 1, 0],
  });
  assert.equal(loadDaily(day + 1).previous, 4);
  assert.equal(loadDaily(day + 1).picks.length, 0);
  assert.equal(loadDaily(day + 2).previous, 0);
});
