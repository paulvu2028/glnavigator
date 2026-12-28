"use strict";
let regionalDecks;
async function initMatches() {
  try {
    const lists = await (await fetch("static/regionals.json?v=f956c2875636")).json();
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
  const pool = remainingCards(s.defender, [
    ...ids(s.enemy),
    ...s.enemyTrash,
    ...known,
  ]);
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

const advancedLines = [
  {
    title: "Board control · Play through protection",
    attacker: "buggy",
    defender: "rocks",
    enemy: rocksBoard,
    life: 1,
    hidden: 4,
    field: [
      ["EB05-021", "7K · active"],
      ["OP09-048", "7K · active"],
      ...rested("OP09-056"),
    ],
    hand: ["OP18-051", "OP18-047", "ST25-005", "OP09-056"],
    don: 7,
    q: "How do you guarantee both blockers leave play this turn and keep Mihawk ready for the return attack?",
    setup:
      "Kyo is rested. Rocks will spend cards to protect Kaido and Gloriosa if possible. You can attack before playing Characters.",
    choices: [
      "Attack with Alvida, negate Kyo, then play Mr.4 & Miss.MerryChristmas and pay five for both blockers.",
      "Use Mr.4 & Miss.MerryChristmas first. Attack with Alvida and negate whichever blocker survives.",
      "Attack with Alvida, negate Kaido, then pay seven total to bottom both blockers.",
    ],
    why: "Resting Kyo does not switch off its replacement effect. Negate Kyo before removal. The two 4-cost blockers fit the 6- and 5-cost limits, even if one rested to block Alvida. Negating Kaido alone leaves Kyo free to protect it.",
  },
  {
    title: "Sequencing · Refill before attacking",
    attacker: "enel",
    defender: "rocks",
    life: 1,
    enemy: [rocksBoard[0], rocksBoard[1], ...rested("OP17-052")],
    field: [
      ["OP15-118", "10K · active"],
      ["ST10-010", "Active blocker"],
      ...rested("OP15-061"),
    ],
    hand: ["OP15-067", "OP15-075", "OP15-074", "OP15-076"],
    don: 1,
    q: "Which line removes Gloriosa and gives you 10K, 7K and 6K attacks while keeping Law active?",
    setup:
      "Enel’s Leader ability is available. Use Shura and El Thor only. Ignore the card you draw. Compare attack powers before blocks.",
    choices: [
      "Play Shura and return a rested DON!!. Refill with Leader, give Shura four, then use El Thor on Shura and attach one to Leader.",
      "Refill first, giving four to Enel. Play Shura, then use El Thor on Shura and attach one to Leader.",
      "Play Shura, refill and give it four. Use El Thor and the last active DON!! on Leader.",
    ],
    why: "Paying for Shura leaves six rested DON!!. Return one to open a slot, then refill it active and give four rested DON!! to Shura. Return the last rested one for El Thor: Shura reaches 7K and Gloriosa is K.O.’d. Attach the active DON!! to Leader for 6K. Doubling up on Leader leaves Shura at 6K.",
  },
  {
    title: "Find lethal · Break the defensive engine",
    attacker: "buggy",
    defender: "rocks",
    life: 0,
    hidden: 2,
    enemy: [rocksBoard[0], rocksBoard[1], ...rested("OP17-040", "OP17-052")],
    field: [
      ["EB05-021", "7K · active"],
      ["OP09-048", "7K · active"],
      ...rested("OP09-056"),
    ],
    hand: ["OP18-047", "OP18-051", "ST25-002", "OP09-056"],
    don: 6,
    q: "Can you force lethal while leaving Mihawk active, even if Rocks has the best possible two-card hand?",
    setup:
      "Newgate’s once-per-turn effect is unused. Both blockers are active. Each hand card is worth at most +2K Counter. All attacks target Leader.",
    choices: [
      "Lead with Alvida, negate Newgate, then play Mr.1 and put four DON!! on Buggy.",
      "Play Mr.1 and attack with Buggy for 9K first. Then use Alvida to negate a blocker.",
      "Lead with Alvida, negate Kaido, then play Mr.1 and put four DON!! on Buggy.",
      "No. Keep Mr.1 as a 2K Counter and attack with Buggy for 11K.",
    ],
    why: "Alvida negates Newgate before Rocks can use its defensive effect. Mr.1 bypasses both blockers. A 9K swing needs +5K to stop, but two cards supply at most +4K. With Newgate active, Rocks can discard one for +3K and pitch the other for +2K. A blockable 11K is less threatening here.",
  },
  {
    title: "Sequencing · Pressure without giving up a block",
    attacker: "franky",
    defender: "enel",
    enemy: enelBoard,
    life: 1,
    field: [
      ["OP18-034", "7K · rested"],
      ["OP18-027", "6K · active"],
      ...rested("EB02-017"),
      ["OP18-075", "Active Stage"],
    ],
    hand: ["OP18-034", "OP18-072", "OP18-031", "OP18-076"],
    don: 9,
    q: "How do you present three 7K attacks, leave only one opposing blocker ready and keep a blocker of your own?",
    setup:
      "Your rested Franky has already attacked. Use only the cards shown. Neither player interrupts your setup.",
    choices: [
      "Play Franky into The Franky Family. Keep Sunny, rest Law, then use Sunny on the older Franky. Split the last three DON!! 2/1 on Leader and Zoro & Sogeking.",
      "Play Franky into The Franky Family. Use Sunny on the older Franky, then give all three remaining DON!! to Leader.",
      "Play Franky into Robin, rest Law, then ready the older Franky with Sunny and split DON!! 2/1.",
    ],
    why: "The Stage lets the new Franky rest Law. The Franky Family stays active to block. Return two rested DON!! for Sunny to reuse the older 7K Franky. The 5K Leader needs two and Zoro & Sogeking needs one. Robin protects against removal but cannot block.",
  },
];

function boardPuzzle(index, random, bank = tactics) {
  const s = {
    title: "Board decision",
    leader: "5K · active",
    ...bank[index],
  };
  if (typeof s.hand === "function") s.hand = s.hand(random);
  deal(s, random);
  s.setup ??=
    "Use the visible board. The opponent’s hand and Life are unknown.";
  s.choices = take([...s.choices], s.choices.length, random);
  s.answer = s.choices.indexOf(bank[index].choices[0]);
  return s;
}

function percentageChoices(p, random, alternatives = []) {
  const value = Number((p * 100).toFixed(1));
  const options = new Set([value]);
  for (const alternative of alternatives) {
    const n = Number((alternative * 100).toFixed(1));
    if (
      options.size < 4 &&
      [...options].every((other) => Math.abs(n - other) >= 1)
    )
      options.add(n);
  }
  while (options.size < 4) {
    const n = Math.floor(random() * 1001) / 10;
    if ([...options].every((other) => Math.abs(other - n) >= 5)) options.add(n);
  }
  const choices = [...options]
    .sort((a, b) => a - b)
    .map((n) => n.toFixed(1) + "%");
  return { choices, answer: choices.indexOf(value.toFixed(1) + "%") };
}

function oddsPuzzle(random, compare = false) {
  const franky = random() < 0.5;
  const [life, blockers] = take(
    compare
      ? [
          [1, 1],
          [1, 2],
          [2, 1],
        ]
      : [
          [1, 1],
          [1, 2],
          [2, 1],
          [0, 2],
        ],
    1,
    random,
  )[0];
  const powers = take(
    compare
      ? [
          [7, 8, 9, 9],
          [7, 9, 8, 8],
          [6, 9, 9, 9],
          [6, 8, 9, 9],
        ]
      : [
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
    .map((note, i) => [
      ["OP16-056", "OP09-048", "ST25-003"][i],
      note,
      attachments[i + 1],
    ]);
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
  if (compare) {
    const late = [...powers.slice(1), powers[0]];
    const delayed = lethalChance(mix, s.hidden, life, blockers, late);
    const order = (line) => line.map((n) => n + "K").join(" → ");
    s.title = "Lethal · Price of sequencing";
    s.q = `What are your lethal odds in the numbered order versus moving attack #1 to the end?`;
    s.setup = `A: ${order(powers)}. B: ${order(late)}. Assume optimal defense using only the listed Counter values, with no extra draws. ${s.setup}`;
    s.why = `A: ${pct1(p)}. B: ${pct1(delayed)}. The ${powers[0]}K swing needs +${powers[0] - 4}K to stop. Leading with it tests only the starting hand. Delaying it lets ${franky ? "Franky" : "Rocks"} use ${life} Life too. With ${blockers} ${blockers === 1 ? "blocker" : "blockers"}, stopping just one battle with Counter prevents lethal.`;
    const pair = (a, b) => `A: ${pct1(a)} · B: ${pct1(b)}`;
    const correct = pair(p, delayed);
    const extra = lethalChance(mix, s.hidden + 1, life, blockers, powers);
    const extraLate = lethalChance(mix, s.hidden + 1, life, blockers, late);
    const options = new Set([
      correct,
      pair(delayed, p),
      pair(extra, extraLate),
      pair(delayed, delayed),
    ]);
    for (let i = 1; options.size < 4; i++) options.add(pair(i / 10, delayed));
    s.choices = take([...options], 4, random);
    s.answer = s.choices.indexOf(correct);
    return s;
  }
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

// Condition on the card Don Marlon retrieved. The other slots must supply
// one more 2K or two 1Ks. Count the complementary, disjoint failure cases.
function counterRead(random) {
  const s = {
    title: "Hand read · Known recovery",
    attacker: "buggy",
    defender: "rocks",
    life: 0,
    hidden: take([3, 4, 5], 1, random)[0],
    knownCounter: "OP17-056",
    field: [["OP09-048", "Active blocker"], ...rested("OP16-056", "OP09-056")],
    enemy: rocksBoard,
    hand: ["OP18-047"],
    don: 5,
    q: "Play Mr.1 and send Buggy at 8K. What are the odds Rocks can stop the unblockable hit?",
  };
  const { pool } = deal(s, random);
  pool.splice(pool.indexOf(s.knownCounter), 1);
  const n = s.hidden - 1,
    counts = [0, 0, 0];
  for (const id of pool) counts[defenseValue("rocks", catalog.get(id))]++;
  const [blank, one, two] = counts;
  const p =
    1 -
    (choose(blank, n) + one * choose(blank, n - 1)) / choose(pool.length, n);
  s.setup = `Don Marlon recovered Rocks Pirates (+2K). It is one of their ${s.hidden} hand cards. Excluding it, the random pool has ${blank} blanks, ${one} × 1K and ${two} × 2K. No other effects.`;
  s.why = `A tie loses, so Rocks needs +4K. The known event covers half. Among ${n} random hand slots, one 2K or two 1Ks cover the rest. Subtract all blanks and exactly one 1K with only blanks from 100%: ${pct1(p)}.`;
  return Object.assign(
    s,
    percentageChoices(p, random, [
      searchChance(pool.length, two, n),
      searchChance(pool.length, two + one, n),
      searchChance(pool.length, two, n + 1),
      searchChance(pool.length, two, n - 1),
    ]),
  );
}

function defendTurn(random, spareStage) {
  const powers = spareStage ? [10, 8, 7, 5] : [9, 8, 7, 6];
  const order = take([0, 1, 2, 3], 4, random);
  const attacks = order.map((i) => powers[i]);
  const s = {
    title: "Defensive pivot · Protect next turn",
    attacker: "franky",
    defender: "rocks",
    ownLife: 0,
    don: 0,
    enemy: rocksBoard,
    field: [
      ["OP18-072", "Active blocker"],
      ...rested("OP18-034", "OP18-027"),
      ["OP18-076", "Active Stage"],
    ],
    hand: ["OP18-075", "OP18-078", "OP18-029", "OP18-031"],
    q: `You pass at zero Life. Which defensive plan keeps ${spareStage ? "Mini-Merry" : "Chopper"} for your next turn?`,
    setup: `Rocks will refresh and attack Leader for ${attacks.map((n) => n + "K").join(" → ")}. No removal, extra attacks or draws. Use Shark Submerge 3 on the first attack. Choose your response in attack order.`,
    why: spareStage
      ? "Shark raises Franky to 6K, so 5K misses. Block 10K, use Sunny for +3K on 8K, then combine Chopper and Robin for +2K on 7K. Spending either 1K alone on 7K would only tie. Mini-Merry stays available for the next turn."
      : "Shark makes Franky 6K for the turn. Against 9K, 8K, 7K and 6K you need +4K, +3K, +2K and +1K respectively. Block 9K, pitch one Stage each against 8K and 7K, and use Robin on 6K. Even a tie costs you the game. Chopper stays in hand for the counterattack.",
  };
  deal(s, random);
  const lines = spareStage
    ? [
        ["Block", "Sunny", "Chopper + Robin", "Pass"],
        ["Block", "Chopper + Robin", "Sunny", "Pass"],
        ["Sunny + Robin", "Block", "Chopper", "Pass"],
        ["Block", "Sunny", "Robin", "Chopper"],
      ]
    : [
        ["Block", "Sunny", "Mini-Merry", "Robin"],
        ["Sunny", "Block", "Mini-Merry", "Robin"],
        ["Block", "Sunny", "Robin", "Mini-Merry"],
        ["Sunny", "Mini-Merry", "Block", "Robin"],
      ];
  const options = lines.map((line) => order.map((i) => line[i]).join(" → "));
  s.choices = take([...options], options.length, random);
  s.answer = s.choices.indexOf(options[0]);
  return s;
}

function pairedSearch(random) {
  const s = {
    title: "Search odds · Two different outs",
    attacker: "franky",
    defender: "rocks",
    field: [
      ["OP18-072", "Active blocker"],
      ...rested("EB02-017", "OP18-072"),
      ["OP18-075", "Active Stage"],
    ],
    enemy: rocksBoard,
    don: 2,
    hand: ["OP18-061"],
    searcher: "OP18-061",
    focus: "OP18-061",
  };
  const stage = (id) => catalog.get(id).card_type === "Stage";
  const { own } = deal(s, random);
  const bottom = take(own, take([3, 4], 1, random)[0], random);
  const targets = ["OP18-031", "OP18-034", "OP18-027"].filter((id) =>
    own.includes(id),
  );
  const target = targets.length ? take(targets, 1, random)[0] : "OP18-034";
  const name = catalog.get(target).name;
  const pool = own.length,
    stages = own.filter(stage).length,
    copies = own.filter((id) => id === target).length;
  s.q = `What are the odds Iceburg can take both a Stage and ${name} from the same top five?`;
  s.reveal = take(own, 5, random).map((id) => [id, stage(id) || id === target]);
  const p = pairedChance(pool, stages, copies, 5);
  const buried = bottom.filter((id) => id === target).length;
  s.setup = `Deck plus Life: ${stages + bottom.filter(stage).length} Stages and ${copies + buried} × ${name}. Included in those totals, the bottom ${bottom.length} contain ${bottom.filter(stage).length} Stage cards and ${buried} × ${name}. Life is unknown. Assume random order elsewhere.`;
  s.why = `Iceburg can take two cards, but two of the same group miss this goal. Among ${pool} unknowns there are ${stages} Stages and ${copies} copies of ${name}. Subtract the probabilities of missing each group, then add back missing both to avoid counting those misses twice: ${pct1(p)}.`;
  const groupA = searchChance(pool, stages, 5),
    groupB = searchChance(pool, copies, 5);
  return Object.assign(
    s,
    percentageChoices(p, random, [
      groupA * groupB,
      groupB,
      searchChance(pool, stages + copies, 5, 2),
    ]),
  );
}

function chainSearch(random) {
  const s = {
    title: "Search odds · Second look",
    attacker: "buggy",
    defender: "rocks",
    enemy: rocksBoard,
    field: [["OP09-048", "Active blocker"], ...rested("OP16-056", "OP09-056")],
    hand: ["OP09-057", "OP09-056"],
    don: 2,
    searcher: "OP09-057",
    q: "If Cross Guild misses, you play Mr.3. Before either search, what are the odds you find at least one 2K Counter?",
  };
  const { own } = deal(s, random);
  const hit = (id) =>
    catalog.get(id).counter === 2000 &&
    catalog.get(id).sub_types.includes("Cross Guild");
  const total = own.filter(hit).length;
  const bottom = take(own, 3, random);
  const hits = own.filter(hit).length;
  const pool = own.length;
  const p = searchChance(pool, hits, 8),
    first = searchChance(pool, hits, 4);
  s.setup = `Both effects look at four. Deck plus unknown Life contain ${total} eligible 2Ks, including ${bottom.filter(hit).length} in the bottom three. No shuffle or other draws.`;
  s.why = `The first four go out of reach. A miss leaves all ${hits} targets among ${pool - 4} unknowns. The second search then hits ${pct1(searchChance(pool - 4, hits, 4))} of the time. Overall, miss twice only if eight distinct cards from ${pool} contain no target: ${pct1(p)} to hit.`;
  return Object.assign(
    s,
    percentageChoices(p, random, [
      first,
      1 - (1 - first) ** 2,
      searchChance(pool, hits, 7),
    ]),
  );
}
