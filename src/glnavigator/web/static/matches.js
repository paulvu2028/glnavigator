"use strict";
let regionalDecks;
async function initMatches() {
  try {
    const lists = await (await fetch("/static/regionals.json")).json();
    for (const deck of Object.values(lists)) validateList(deck, catalog);
    regionalDecks = lists;
    $("mode").disabled = false;
    renderDrillScenario();
  } catch (e) {
    $("drill-prompt").textContent =
      `${e.message}. Refresh the official catalog and reload to use Standard drills.`;
    $("mode").disabled = true;
  }
}

function sourceLinks(...keys) {
  const box = $("sources");
  box.replaceChildren(el("small", "", "OP18 · Dec 2026 · Egman lists"));
  for (const key of new Set(keys)) {
    const d = regionalDecks[key];
    const a = el(
      "a",
      "",
      `${catalog.get(d.leader).name} · ${d.player} · ${d.placement === 1 ? "1st" : d.placement === 2 ? "2nd" : "Top 4"} ${d.event} (${d.players})`,
    );
    const cards = Object.entries({ [d.leader]: 1, ...d.cards }).map(
      ([id, n]) => `${id}:${n}`,
    );
    a.href = `https://deckbuilder.egmanevents.com/?deck=${cards.join(",")}&type=optcg`;
    a.target = "_blank";
    a.rel = "noopener";
    box.append(a);
  }
}

// Deal from actual lists. The opponent's hand, Life and deck stay one
// undifferentiated pool. Only the field and trash remove specific copies.
function remainingCards(key, exposed) {
  const counts = { ...regionalDecks[key].cards };
  for (const id of exposed) {
    if (!(counts[id] > 0)) throw Error(`Missing ${id} in ${key}`);
    counts[id]--;
  }
  return Object.entries(counts).flatMap(([id, n]) => Array(n).fill(id));
}

function take(pool, n, random) {
  const cards = [];
  while (cards.length < n) {
    if (!pool.length) throw Error("Empty card pool");
    cards.push(...pool.splice(Math.floor(random() * pool.length), 1));
  }
  return cards;
}
const ids = (field) => field.map(([id]) => id);
const donLimit = (key) => (key === "enel" ? 6 : 10);
const rested = (...cards) => cards.map((id) => [id, "Rested"]);
const rocksBoard = [
  ["OP17-046", "Active blocker"],
  ["OP17-042", "Active blocker"],
  ...rested("OP17-045", "OP17-052"),
];
const enelBoard = [
  ["ST10-010", "Active blocker"],
  ["OP09-072", "Active blocker"],
  ...rested("OP15-118", "OP15-067"),
];
const buggyBoard = [
  ["ST25-002", "Active blocker"],
  ["ST25-005", "Active blocker"],
  ...rested("OP09-048", "ST25-003"),
];

function deal(s, random) {
  const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  s.hidden ??= int(3, 6);
  s.life ??= int(1, 3);
  s.enemyDon ??= 0;
  s.enemyRested ??= donLimit(s.defender) - s.enemyDon;
  s.enemyTrash = [...(s.enemyTrash || [])];
  // A previously revealed hand card cannot also be dealt into the trash.
  const known = s.knownCounter ? [s.knownCounter] : [];
  const pool = remainingCards(s.defender, [...ids(s.enemy), ...s.enemyTrash, ...known]);
  s.enemyTrash.push(...take(pool, int(6, 10), random));
  pool.push(...known);
  s.enemyDeck = pool.length - s.hidden - s.life;
  s.hand = [...(s.hand || [])];
  s.ownLife ??= int(1, 3);
  s.rested ??= donLimit(s.attacker) - s.don;
  const own = remainingCards(s.attacker, [...ids(s.field), ...s.hand]);
  s.hand.push(...take(own, 4 - s.hand.length, random));
  s.ownTrash = take(own, int(6, 10), random);
  s.ownDeck = own.length - s.ownLife;
  return { own, pool };
}

// Ask about the cost of defending or a legal play, never the actual contents
// of a hidden zone. Additional rested units have already acted this turn.
const tactics = [
  {
    attacker: "buggy",
    defender: "rocks",
    enemy: rocksBoard,
    life: 0,
    field: [
      ["OP09-048", "7K · active"],
      ...rested("OP16-056", "ST25-003", "OP09-056"),
    ],
    hand: ["OP18-047", "OP18-051", "OP09-056"],
    don: 4,
    q: "At zero Life, which line makes Rocks spend Counter or lose, even with both blockers ready?",
    choices: [
      "Play Mr.1, attach 2 DON!! to Buggy and attack for 7K",
      "Attach all 4 to Mihawk and swing with both attackers",
      "Play Mr.4 & Miss.MerryChristmas, then attack twice",
    ],
    why: "Mr.1 gives Buggy Unblockable. A 7K attack needs at least +3K to defend a 5K Leader. Two ordinary attacks can both be blocked. You can’t know whether they can pay the Counter.",
  },
  {
    attacker: "buggy",
    defender: "franky",
    life: 1,
    enemy: [
      ["OP18-072", "Active blocker"],
      ...rested("OP18-027", "OP18-034", "EB02-017"),
      ["OP18-075", "Rested Stage"],
    ],
    field: [
      ["OP16-056", "5K · active"],
      ["OP09-048", "7K · active"],
      ...rested("ST25-003", "OP09-056"),
    ],
    don: 9,
    q: "Which attack order makes every swing after the first Life hit cost at least +5K to counter?",
    setup:
      "All three swings target Franky. Consider each battle separately, before any Trigger effects.",
    choices: ["8K → 9K → 9K", "9K → 8K → 9K", "9K → 9K → 8K"],
    why: "If Franky takes the opener, the Life card can help defend the next attack. Put the 8K first so both later attacks need +5K. Saving the blocker for one still leaves another 9K.",
  },
  {
    attacker: "enel",
    defender: "rocks",
    enemy: [rocksBoard[0], rocksBoard[1], ...rested("OP17-052", "OP17-048")],
    field: [
      ["OP15-118", "10K · active"],
      ["ST10-010", "5K · active"],
      ...rested("OP15-061", "OP15-067"),
    ],
    hand: ["OP15-075", "OP15-077", "OP15-074"],
    don: 1,
    q: "How can you remove Gloriosa and still swing for at least 6K with all three ready attackers?",
    setup:
      "Enel’s Leader ability is spent. Use El Thor and your remaining DON!! only.",
    choices: [
      "Return a rested DON!! for El Thor, boost Law, attach 1 to Leader",
      "Boost Law with El Thor and attach 1 to the Enel Character",
      "Boost the Enel Character with El Thor and attach 1 to Leader",
    ],
    why: "El Thor can K.O. the 1K Gloriosa. Law and your Leader each need +1K, while the 10K Enel already clears the threshold. Returning rested DON!! keeps the last active one available.",
  },
  {
    attacker: "franky",
    defender: "rocks",
    enemy: rocksBoard,
    life: 1,
    field: [
      ...rested("OP18-034", "EB02-017", "OP18-027"),
      ["OP18-075", "Active Stage"],
    ],
    ownLife: 1,
    knownCounter: "OP17-056",
    // Keep a Stage and a second 1K alongside Chopper. These two rolls replace
    // the random Life and fourth card so later daily questions stay stable.
    hand(random) {
      return [
        "OP18-029",
        "OP18-072",
        take(["OP18-031", "EB02-017", "OP18-061"], 1, random)[0],
        take(["OP18-076", "OP18-077", "OP18-078"], 1, random)[0],
      ];
    },
    don: 9,
    q: "Push for lethal or pivot? Which line pressures Rocks and survives the swing back if they defend?",
    setup:
      "Don Marlon returned Rocks Pirates (+2K Counter) to their hand. All your attacks go at Leader. Next turn expect 9K, 8K, 7K and 6K at your Leader, with no removal or extra attacks. Your last Life gives no defense.",
    choices: [
      "Play The Franky Family. Use Sunny to ready Franky, then swing 7K with the Character and 9K with Leader.",
      "Play Chopper. Swing three times at 6K using Sunny, then send the boosted Leader at 8K.",
      "Attach all 9 DON!! to Leader and swing 14K. Then use Sunny to ready Franky and swing 7K.",
    ],
    why: "Rocks can block twice, spend +2K on a 6K Chopper swing and take the other hit. Even 14K can be blocked. Pivot instead: pay 5 for The Franky Family, return 2 rested DON!! for Sunny and attach the remaining 4 active DON!! to Leader. On defense, block 9K, take 8K, pitch the Stage for +3K against 7K, then use Chopper and your other +1K against 6K. Without a blocker you need at least +9K across three battles.",
  },
  {
    attacker: "buggy",
    defender: "enel",
    enemy: enelBoard,
    life: 1,
    field: [
      ["EB05-021", "7K · active"],
      ["OP09-048", "7K · active"],
      ...rested("OP09-056", "OP16-056"),
    ],
    don: 2,
    q: "How do you deny Law the first block and present three 7K attacks?",
    setup: "Use only your ready attackers and the last two DON!!.",
    choices: [
      "Give both to Buggy. Attack with Alvida first and negate Law",
      "Give both to Alvida. Attack with her first and negate Law",
      "Give both to Buggy. Lead with Mihawk, then negate Law with Alvida",
    ],
    why: "Alvida negates a Character before the Blocker step. Both Characters are already 7K, so the two DON!! bring Buggy up to 7K too. Franky can still block once.",
  },
  {
    attacker: "franky",
    defender: "enel",
    enemy: enelBoard,
    field: [
      ["OP18-034", "7K · active"],
      ["EB02-035", "7K · active"],
      ...rested("EB02-017"),
      ["OP18-077", "Rested Stage"],
    ],
    hand: ["OP18-034", "OP18-061"],
    don: 8,
    q: "Which line leaves one active blocker and three attacks of 7K or more into Enel?",
    setup: "Keep your Stage. Skip Franky’s optional extra play.",
    choices: [
      "Play Franky, rest Law, attach 2 to Leader",
      "Play Franky, rest Law, attach 2 to the new Franky",
      "Attach 2 to Leader, leave 6 DON!! active and attack",
    ],
    why: "Your 5-cost Stage enables Franky’s On Play effect to rest Law. The new Franky cannot attack the Leader this turn. Boost your 5K Leader so all three ready attackers reach 7K.",
  },
  {
    attacker: "rocks",
    defender: "buggy",
    enemy: buggyBoard,
    life: 0,
    field: [
      ["OP17-118", "12K · active"],
      ...rested("OP17-052", "OP17-042", "OP17-045"),
    ],
    hand: ["OP17-055", "OP17-056"],
    don: 1,
    q: "Which attack forces Buggy to find +8K Counter without using either blocker?",
    setup: "Cabaji and Mohji both have Blocker. You have one active DON!!.",
    choices: [
      "Play “There's No Authority in the World That Lasts Forever!!!” on the 12K Xebec Character and attack Leader",
      "Give the Xebec Leader Unblockable and swing for 5K",
      "Attach the last DON!! to the 12K Character and attack",
    ],
    why: "The two rested high-cost Characters enable both blockers. “There's No Authority in the World That Lasts Forever!!!” makes the 12K Xebec unblockable. A 5K Leader needs +8K to beat 12K. A 13K attack without that effect can be blocked.",
  },
];

function boardPuzzle(index, random) {
  const s = {
    title: "Board decision",
    leader: "5K · active",
    ...tactics[index],
  };
  if (typeof s.hand === "function") s.hand = s.hand(random);
  deal(s, random);
  s.setup ??=
    "Use the visible board. The opponent’s hand and Life are unknown.";
  s.choices = take([...s.choices], s.choices.length, random);
  s.answer = s.choices.indexOf(tactics[index].choices[0]);
  return s;
}

function percentageChoices(p, random) {
  const value = Number((p * 100).toFixed(1));
  const options = new Set([value]);
  while (options.size < 4) {
    const n = Math.floor(random() * 1001) / 10;
    if ([...options].every((other) => Math.abs(other - n) >= 5)) options.add(n);
  }
  const choices = [...options]
    .sort((a, b) => a - b)
    .map((n) => n.toFixed(1) + "%");
  return { choices, answer: choices.indexOf(value.toFixed(1) + "%") };
}

function oddsPuzzle(random) {
  const franky = random() < 0.5;
  const [life, blockers] = take(
    [
      [1, 1],
      [1, 2],
      [2, 1],
      [0, 2],
    ],
    1,
    random,
  )[0];
  const powers = take(
    [
      [7, 8, 9, 9],
      [8, 8, 8, 8],
      [9, 8, 7, 9],
      [7, 9, 8, 8],
      [8, 9, 9, 8],
    ],
    1,
    random,
  )[0].slice(0, life + blockers + 1);
  const labels = powers.map((power, i) => `#${i + 1} · ${power}K`);
  const attachments = powers.map((power, i) => power - (i < 2 ? 5 : 7));
  const field = labels
    .slice(1)
    .map((note, i) => [["OP16-056", "OP09-048", "ST25-003"][i], note, attachments[i + 1]]);
  const s = {
    title: "Lethal odds · Open deck list",
    attacker: "buggy",
    defender: franky ? "franky" : "rocks",
    life,
    hidden: 2 + Math.floor(random() * 3),
    enemyRested: 8,
    enemy: franky
      ? [
          ...Array(blockers).fill(["OP18-072", "Active blocker"]),
          ...rested("OP18-034", "OP18-027"),
        ]
      : [...rocksBoard.slice(0, blockers), ...rested("OP17-045", "OP17-052")],
    enemyTrash: franky ? ["OP18-038", "OP18-038"] : [],
    field: [...field, ...rested("OP09-056")],
    leader: labels[0],
    leaderDon: attachments[0],
    don: 0,
    rested: 10 - attachments.reduce((sum, n) => sum + n, 0),
    q: `What are the odds of lethal with ${powers.map((n) => n + "K").join(" → ")} into Leader?`,
  };
  const { pool } = deal(s, random);
  const mix = [0, 0, 0, 0];
  for (const id of pool) {
    const c = catalog.get(id);
    if (c.trigger) throw Error("Unexpected trigger in lethal pool");
    mix[defenseValue(s.defender, c)]++;
  }
  const p = lethalChance(mix, s.hidden, life, blockers, powers);
  s.setup = `Powers include DON!!. ${franky ? "Both Flag triggers are in trash. Stages give 3K." : "All their Characters lack printed Counter. Xebec and both free events give 2K."} Assume random hand and Life from ${pool.length} unseen cards: ${mix.map((n, i) => `${n} × ${i}K`).join(" · ")}.`;
  s.why = `After ${blockers} block(s) and ${life} Life they need to counter one attack. Taking Life first gives the most options. Counter needed in order: ${powers.map((n) => `+${n - 4}K`).join(", ")}. Drawing without replacement gives ${pct1(1 - p)} survival and ${pct1(p)} lethal.`;
  return Object.assign(s, percentageChoices(p, random));
}

// A depleted hand is public information. Derive all remaining outs from the
// list after removing the actual cards in play and in the inspected trash.
function triggerPuzzle(random) {
  const s = {
    title: "Lethal odds · Last Life trigger",
    attacker: "franky",
    defender: "buggy",
    hidden: 0,
    life: 1,
    enemy: [
      ["OP09-048", "Active blocker"],
      ...rested("ST25-003", "OP09-056", "OP16-056"),
    ],
    leader: "6K",
    leaderDon: 1,
    field: [
      ["OP18-027", "6K · active"],
      ["OP18-072", "6K · active"],
      ...rested("EB02-017"),
    ],
    don: 0,
    rested: 9,
    q: "What is the chance three 6K swings finish Buggy through Mihawk and the last Life?",
  };
  const { pool } = deal(s, random);
  const counters = pool.filter((id) => catalog.get(id).counter === 2000).length;
  const triggers = pool.filter((id) => id === "OP09-057").length;
  const p = crossGuildLethal(pool.length, counters, triggers);
  s.setup = `Empty hand. ${pool.length} unseen cards including Life: ${counters} Cross Guild 2Ks and ${triggers} Cross Guild search events. A Trigger can search the top four for a 2K. Assume random order.`;
  s.why = `One block and one Life leave one attack to counter. A 2K in Life saves them directly. A Cross Guild Trigger also saves them if the next four contain a 2K. A 1K only ties, and the 3K event requires another card to trash. Survival: ${pct1(1 - p)}.`;
  return Object.assign(s, percentageChoices(p, random));
}

function searchPuzzle(rule, random) {
  const searcher = catalog.get(rule.id);
  const boards = {
    buggy: [["OP09-048", "Active blocker"], ...rested("OP16-056", "OP09-056")],
    enel: [["ST10-010", "Active blocker"], ...rested("OP15-061", "OP15-067")],
    franky: [
      ["OP18-072", "Active blocker"],
      ...rested("OP18-027", "EB02-017"),
      ["OP18-075", "Active Stage"],
    ],
  };
  const s = {
    title: `Card odds · Top ${rule.look} search`,
    attacker: rule.key,
    defender: "rocks",
    field: boards[rule.key],
    enemy: rocksBoard,
    hand: [rule.id],
    searcher: rule.id,
    don: searcher.cost,
    focus: rule.id,
    q: `Play ${searcher.name.replace(/\.$/, "")}. What are the odds the top ${rule.look} contain ${rule.target}?`,
  };
  const { own } = deal(s, random);
  const count = (cards) =>
    cards.filter((id) => rule.hit(catalog.get(id))).length;
  const total = count(remainingCards(rule.key, [])),
    out = total - count(own);
  const bottom = take([0, 0, 3, 4], 1, random)[0],
    buried = count(take(own, bottom, random));
  const hits = count(own),
    pool = own.length;
  const p = searchChance(pool, hits, rule.look, rule.minimum);
  s.reveal = take(own, rule.look, random).map((id) => [
    id,
    rule.hit(catalog.get(id)),
  ]);
  s.setup = `${total} hits in your list. ${out} visible in hand, on board or in trash.${bottom ? ` The bottom ${bottom} contain ${buried} hits.` : ""} Life is unknown. Assume random order.`;
  s.why = `${hits} live hits (${total} − ${out} − ${buried}) among ${pool} unknowns (${s.ownDeck} deck + ${s.ownLife} Life − ${bottom} known bottom cards). Subtract the chance of ${rule.minimum === 2 ? "zero or one hit" : "no hits"} from 100% to get ${pct1(p)}.`;
  return Object.assign(s, percentageChoices(p, random));
}

function readPuzzle(random) {
  const defender = take(Object.keys(regionalDecks), 1, random)[0];
  const enemy = {
    rocks: rocksBoard,
    buggy: buggyBoard,
    enel: enelBoard,
    franky: [
      ["OP18-072", "Active blocker"],
      ...rested("OP18-027", "OP18-034"),
      ["OP18-075", "Active Stage"],
    ],
  }[defender];
  const s = {
    title: "Card odds · Opponent read",
    defender,
    enemy,
    enemyDon: 1,
    attacker: defender === "buggy" ? "rocks" : "buggy",
    field: defender === "buggy" ? rocksBoard : buggyBoard,
    don: 3,
  };
  deal(s, random);
  const list = regionalDecks[defender].cards;
  const targets = [...new Set(s.enemyTrash)].filter((id) => list[id] >= 2);
  const id = take(targets, 1, random)[0];
  const seen = [...s.enemyTrash, ...ids(enemy)].filter(
    (card) => card === id,
  ).length;
  const pool = s.enemyDeck + s.hidden + s.life;
  const [zone, n] = take(
    [
      ["in their hand", s.hidden],
      ["in Life", s.life],
      ["in their next two draws", 2],
    ],
    1,
    random,
  )[0];
  const p = searchChance(pool, list[id] - seen, n);
  s.focus = id;
  s.q = `What are the odds at least one ${catalog.get(id).name} is ${zone}?`;
  s.setup = `Their list runs ${list[id]} copies. Check their board and tap Trash to count exposed copies. Assume the rest are randomly distributed.`;
  s.why = `${seen} exposed, ${list[id] - seen} left among ${pool} unknowns (${s.enemyDeck} deck + ${s.hidden} hand + ${s.life} Life). Sampling ${n} without replacement gives ${pct1(p)}.`;
  return Object.assign(s, percentageChoices(p, random));
}
