const test = require("node:test");
const assert = require("node:assert/strict");
const {
  decodeShare,
  importCurve,
  drawLine,
  idealCurve,
} = require("../src/glnavigator/web/static/curve.js");
const meta = require("../src/glnavigator/web/static/oplay.json");
const url =
  "https://oplaytcg.com/deck-builder?d=2imAEgICDeAKKSAcK_FvjBRj48ACAcICIv4CQXMLyGVDvChATCmAjghgW&s=copy";
test("OPlay decodes the shared Crocodile list and checks damaged links", () => {
  const text = decodeShare(url);
  assert.equal(
    text,
    "1xST38-001\n4xEB01-027\n2xOP05-082\n4xOP14-087\n4xOP14-091\n3xOP14-096\n4xOP14-099\n1xOP14-120\n2xOP16-056\n4xOP17-095\n2xOP18-046\n1xOP18-047\n3xOP18-050\n4xOP18-059\n4xST33-004\n4xST38-008\n4xST38-016",
  );
  assert.throws(() => decodeShare(url.replace("2im", "2in")));
  const db = new Map(
    text
      .split("\n")
      .map((x, i) => [
        x.slice(2),
        { color: "Blue", card_type: i ? "Character" : "Leader" },
      ]),
  );
  assert.deepEqual(importCurve(text, db), importCurve(url, db));
  assert.throws(() => importCurve(text + "\n1xOP14-091", db));
  assert.throws(() => importCurve(text.slice(0, -11), db));
});
test("combination odds account for duplicate and distinct cards", () => {
  assert.equal(drawLine({ a: 2 }, ["a", "a"], 2), 1 / 1225);
  assert.equal(drawLine({ a: 2, b: 3 }, ["a", "b"], 2), 6 / 1225);
  assert.equal(drawLine({ a: 1 }, ["a"], 5), 0.1);
});
test("Buggy pays five, no first turn attacks, prior bodies swing and copies run out", () => {
  const db = new Map(
    [
      ["OP09-042", { power: 5000 }],
      ["EB05-021", { cost: 9 }],
      ["ST25-003", { cost: 8 }],
    ].map(([id, c]) => [
      id,
      { id, card_type: "Character", power: 7000, effect_text: "", ...c },
    ]),
  );
  const list = { leader: "OP09-042", cards: { "EB05-021": 1, "ST25-003": 1 } };
  const rows = idealCurve(list, true, db);
  assert.deepEqual(
    rows.map((r) => r.don),
    [1, 3, 5, 7, 9, 10, 10],
  );
  assert.deepEqual(rows[0].swings, []);
  assert.equal(rows[2].best.cost, 5);
  assert.deepEqual(rows[2].swings, [5000]);
  assert.deepEqual(rows[3].swings, [7000, 7000, 7000]);
  assert.deepEqual(rows[3].best.ids, []);
  assert.equal(idealCurve(list, false, db)[0].don, 2);
});
test("ranked snapshot lists are complete and matchup denominators agree", () => {
  for (const d of Object.values(meta.leaders)) {
    assert.equal(
      Object.values(d.cards).reduce((a, b) => a + b),
      50,
    );
    for (const [g, w, gf, wf] of Object.values(d.matchups))
      assert.ok(wf <= gf && w - wf <= g - gf && w >= wf);
  }
  assert.deepEqual(
    meta.leaders["OP09-042"].matchups["OP13-001"],
    [1696, 853, 993, 517],
  );
});
