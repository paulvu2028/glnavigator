"use strict";
// OPlay v2: six-bit symbols, set-relative entries and a trailing checksum.
function decodeShare(url) {
  const u = new URL(url),
    code = u.searchParams.get("d") || "";
  if (
    !["oplaytcg.com", "www.oplaytcg.com"].includes(u.hostname) ||
    !u.pathname.match(/\/deck-builder\/?$/) ||
    !/^2[\w-]{2,2000}$/.test(code)
  )
    throw Error("Paste a current OPlay deck-builder link or a text list.");
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let bits = "",
    hash = 7;
  for (const char of code.slice(1, -1)) {
    hash = (hash * 31 + char.charCodeAt(0)) % 4093;
    bits += alphabet.indexOf(char).toString(2).padStart(6, "0");
  }
  if (alphabet[hash % 64] !== code.at(-1))
    throw Error("Incomplete or damaged OPlay link.");
  let pos = 0,
    set;
  function read(n) {
    pos += n;
    if (pos > bits.length) throw Error("Truncated deck.");
    return parseInt(bits.slice(pos - n, pos), 2);
  }
  function chars(n, width, offset) {
    return Array.from({ length: n }, () =>
      String.fromCharCode(offset + read(width)),
    ).join("");
  }
  function entry(main) {
    if (!main || !read(1)) {
      const family = read(4);
      if (family === 15) {
        set = null;
        const id = chars(read(5) + 1, 7, 0);
        return `${main ? read(7) : 1}x${id}`;
      }
      const prefix =
        family === 14
          ? chars(read(2) + 1, 5, 65)
          : ["OP", "ST", "EB", "PRB", "P"][family];
      const number = read(7);
      set = prefix + (number ? String(number).padStart(2, "0") : "");
    }
    const id = set + "-" + String(read(10)).padStart(3, "0");
    return `${main ? read(2) + 1 : 1}x${id}`;
  }
  const lines = read(1) ? [entry(false)] : [];
  const count = read(7);
  for (let i = 0; i < count; i++) lines.push(entry(true));
  return lines.join("\n");
}
function importCurve(text, db) {
  text = text.trim();
  if (/^https?:/i.test(text)) text = decodeShare(text);
  const cards = {};
  let leader;
  for (const line of text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const m = line.match(/^(?:(\d+)\s*[x×]?\s*)?([A-Z]+\d*-\d+)(?:_\w+)?$/i);
    const id = m?.[2].toUpperCase(),
      c = db.get(id),
      n = Number(m?.[1] ?? 1);
    if (!c) throw Error(`Unknown entry: ${line}`);
    if (c.card_type === "Leader") {
      if (leader || n !== 1) throw Error("Include exactly one Leader.");
      leader = id;
    } else {
      cards[id] = (cards[id] || 0) + n;
      if (!n || cards[id] > 4) throw Error(`Check the quantity of ${id}.`);
    }
  }
  if (!leader) throw Error("Include your Leader.");
  const total = Object.values(cards).reduce((a, b) => a + b, 0);
  if (total !== 50) throw Error(`Expected 50 main deck cards, found ${total}.`);
  for (const id in cards)
    if (
      !db
        .get(id)
        .color.split(" ")
        .every((color) => db.get(leader).color.includes(color))
    )
      throw Error(`${id} does not match the Leader colors.`);
  return { leader, cards };
}
// Exact probability of seeing all required copies in the first n cards.
function drawLine(counts, ids, n) {
  function combos(a, b) {
    if (b > a) return 0;
    let w = 1;
    for (let i = 1; i <= b; i++) w = (w * (a - i + 1)) / i;
    return w;
  }
  const needs = [...new Set(ids)];
  function ways(i, left, pool) {
    if (i === needs.length) return combos(pool, left);
    const id = needs[i],
      copies = counts[id];
    let sum = 0;
    for (
      let k = ids.filter((x) => x === id).length;
      k <= Math.min(left, copies);
      k++
    )
      sum += combos(copies, k) * ways(i + 1, left - k, pool - copies);
    return sum;
  }
  return ways(0, n, 50) / combos(50, n);
}
function idealCurve(list, first, db, opponent = { cards: {} }, choices = []) {
  const threat = Object.keys(opponent.cards)
    .map((id) => db.get(id))
    .filter((c) => c.card_type === "Character")
    .sort((a, b) => b.power - a.power);
  const left = { ...list.cards },
    leader = db.get(list.leader),
    board = [],
    rows = [];
  let stage;
  for (let turn = 1; turn <= 7; turn++) {
    const don = Math.min(10, turn * 2 - Number(first)),
      lines = [];
    function offer(score, cost, ids, note) {
      if (
        cost > don ||
        ids.some((id) => !(left[id] >= ids.filter((x) => x === id).length))
      )
        return;
      lines.push({ score, cost, ids, note });
    }
    const available = Object.keys(left).filter((id) => left[id]);
    const searchers = available.filter((id) => {
      const c = db.get(id);
      return (
        c.cost === 1 &&
        /look at \d+ cards from the top/i.test(c.effect_text) &&
        (!stage || c.card_type !== "Stage")
      );
    });
    if (don <= 3 && leader.id === "OP13-001" && !stage)
      offer(
        40,
        1,
        ["ST31-005"],
        "Search, then attach one rested DON!! to Luffy for defense.",
      );
    if (don <= 3) {
      for (const a of searchers) {
        offer(30, 1, [a], "Search for the next curve piece.");
        for (const b of searchers)
          if (db.get(b).card_type !== "Stage")
            offer(a === b ? 34 : 35, 2, [a, b], "Resolve searches separately.");
      }
    }
    if (leader.id === "OP09-042") {
      for (const id of ["ST25-003", "OP09-048"])
        if (left[id])
          offer(
            id === "ST25-003" ? 90 : 85,
            5,
            ["EB05-021", id],
            `Buggy: trash one, play Alvida, then ${db.get(id).name}. ${id === "ST25-003" ? "Keep a discard for removal protection." : "Keep Mihawk active to block."} Alvida stops further Character plays.`,
          );
      offer(
        78,
        5,
        ["ST25-003"],
        "Trash one via Leader. Follow with a Cross Guild Character costing 4 or less if available.",
      );
      offer(
        72,
        5,
        ["OP09-048"],
        "Trash one via Leader for a blocker and hand filtering.",
      );
      offer(
        don === 7 ? 84 : 74,
        7,
        ["OP18-051"],
        "Pay 2 + 5 to bottom a 6-cost and a 5-cost or smaller. Check protection first.",
      );
      if (don >= 9)
        offer(
          95,
          7,
          ["OP18-047", "EB05-021", "OP09-048"],
          "Play Mr.1 before Alvida locks Character plays. Attack with the unblockable Leader.",
        );
      if (board.filter((c) => c.cost >= 5).length >= 4)
        offer(
          105,
          5,
          ["OP09-051"],
          "Trash one via Leader. Keep four other large Characters so Buggy stays.",
        );
    }
    if (leader.id === "ST38-001") {
      offer(
        38,
        4,
        ["OP14-091"],
        "Use Leader to K.O. Mr.2, draw and replace him with a Baroque Works Character costing up to 5. The attack projection assumes you keep Mr.2.",
      );
      offer(
        45,
        5,
        ["OP18-050"],
        "Stop a 7-cost or smaller attacker and hold the blocker.",
      );
      offer(
        55,
        7,
        ["ST38-008"],
        "K.O. a 5-cost or smaller Character or recover a body from trash.",
      );
      offer(
        60,
        8,
        ["OP14-120"],
        "Stop a 9-cost or smaller attacker. Save a discard for the K.O. effect.",
      );
      offer(
        68,
        9,
        ["OP18-046"],
        "Play before attacking to distribute rested DON!!; keep a discard for defense. Swings below exclude this bonus.",
      );
    }
    if (leader.id === "OP13-001") {
      offer(
        44,
        4,
        ["OP18-031"],
        "Ready Robin at end of turn to protect a Character.",
      );
      offer(
        73,
        6,
        ["OP18-034", "OP18-031"],
        "Franky plays Robin for protection.",
      );
      offer(
        72,
        6,
        ["OP18-034", "OP13-027"],
        "Franky plays Sanji. Ready up to two DON!! now and one at end of turn.",
      );
      offer(
        don === 7 || don === 8 ? 80 : 65,
        7,
        ["EB04-007"],
        "Leader gains 2K through their turn. Rush targets Characters only and needs an opposing 8K+.",
      );
      offer(
        100,
        10,
        ["OP17-022"],
        "Rest their Characters before attacks. Shanks has Rush.",
      );
      offer(
        91,
        9,
        ["OP18-118"],
        "Lock an opposing active attacker and ready up to three DON!!.",
      );
    }
    for (const id of available) {
      const c = db.get(id);
      if (c.card_type === "Character" && id !== "OP09-051")
        offer(
          c.cost * 3 + (c.power || 0) / 1000,
          c.cost,
          [id],
          c.effect_text.includes("[Blocker]")
            ? "Hold active if defense matters."
            : "Develop a body for the next turn.",
        );
      if (c.card_type === "Stage" && !stage)
        offer(12, c.cost, [id], "Set up the Stage.");
    }
    offer(
      turn === 2 && don <= 3 ? 31 : 0,
      0,
      [],
      turn === 1 ? "Pass." : "Pressure with Leader.",
    );
    lines.sort((a, b) => b.score - a.score || b.cost - a.cost);
    const options = lines.filter(
      (line, index) =>
        lines.findIndex((other) => other.ids.join() === line.ids.join()) ===
        index,
    );
    const best =
        options.find((l) => l.ids.join() === choices[turn - 1]) ?? options[0],
      alt = lines.find((l) => l.ids.join() !== best.ids.join());
    const warnings = [];
    if (best.ids.includes("EB05-021"))
      warnings.push("If Alvida is removed, drop one 7K attack next turn.");
    if (best.ids.includes("OP18-034") && opponent.cards["OP18-051"])
      warnings.push(
        "Mr.4 & Miss.MerryChristmas can target Franky and a 5-cost or smaller ally. Keep Robin active.",
      );
    if (
      [best, alt].some((l) => l?.ids.includes("OP18-051")) &&
      opponent.cards["OP18-031"]
    )
      warnings.push(
        "An active Robin can replace removal. Force her to rest or use Alvida to negate her first.",
      );
    if (
      best.ids.includes("OP09-051") ||
      best.ids.includes("OP14-120") ||
      best.ids.includes("OP18-050") ||
      best.ids.includes("ST38-008")
    ) {
      const cap =
        { "OP14-120": 9, "OP18-050": 7, "ST38-008": 5 }[best.ids[0]] ??
        Infinity;
      const t = threat.find((c) => c.cost <= cap);
      if (t)
        warnings.push(`Watch for ${t.name} (${t.cost} DON!!) as a target.`);
    }
    const swings =
      turn === 1
        ? []
        : [
            leader.power,
            ...board.filter((c) => c.power >= 5000).map((c) => c.power),
          ];
    let spare = don - best.cost;
    if (
      leader.id === "OP13-001" &&
      (stage === "ST31-005" || best.ids.includes("ST31-005")) &&
      best.cost &&
      swings.length
    )
      spare++;
    if (swings.length) {
      const attached = Math.min(2, spare);
      swings[0] += 1000 * attached;
      spare -= attached;
    }
    for (const id of best.ids) {
      left[id]--;
      const c = db.get(id);
      if (c.card_type === "Stage") stage = id;
      if (c.card_type !== "Character") continue;
      if (board.length === 5) {
        board.sort((a, b) => a.power - b.power);
        board.shift();
      }
      board.push(c);
      if (turn > 1 && c.effect_text.startsWith("[Rush]")) swings.push(c.power);
    }
    rows.push({
      don,
      best,
      options,
      alt,
      swings,
      spare,
      warnings,
      odds: drawLine(list.cards, best.ids, 5 + turn - Number(first)),
    });
  }
  return rows;
}
if (typeof module !== "undefined")
  module.exports = { decodeShare, importCurve, drawLine, idealCurve };
