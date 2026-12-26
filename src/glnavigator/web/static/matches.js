"use strict";
function score(correct) {
  drillStats.answered++;
  if (correct) {
    drillStats.correct++;
    drillStats.streak++;
    drillStats.best = Math.max(drillStats.best, drillStats.streak);
  } else drillStats.streak = 0;
  saveDrillStats();
  renderDrillStats();
}
let regionalDecks;
async function initMatches() {
  try {
    const lists = await (await fetch("/static/regionals.json")).json();
    for (const deck of Object.values(lists)) validateList(deck, catalog);
    regionalDecks = lists;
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
const attacks = ["OP09-042", "OP16-056", "OP09-048", "ST25-003"];
function percentageChoices(p) {
  const value = Number((p * 100).toFixed(1));
  const options = new Set([value]);
  while (options.size < 4) {
    const n = randInt(0, 1000) / 10;
    if ([...options].every((other) => Math.abs(other - n) >= 5)) options.add(n);
  }
  const choices = [...options]
    .sort((a, b) => a - b)
    .map((n) => n.toFixed(1) + "%");
  return { choices, answer: choices.indexOf(value.toFixed(1) + "%") };
}

function triggerPuzzle() {
  const cards = regionalDecks.buggy.cards;
  const total = Object.entries(cards).reduce((n, [id, count]) => {
    const c = catalog.get(id);
    return (
      n +
      (c.counter === 2000 && c.sub_types.includes("Cross Guild") ? count : 0)
    );
  }, 0);
  const size = randInt(19, 32),
    counters = randInt(3, total - 2),
    triggers = randInt(1, cards["OP09-057"]);
  const p = crossGuildLethal(size, counters, triggers);
  return {
    title: "Lethal odds · Last Life trigger",
    attacker: "franky",
    defender: "buggy",
    life: 1,
    enemyHand: [],
    enemyDeck: size - 1,
    enemy: [["OP09-048", "Active blocker"]],
    leader: "6K · +1 DON!!",
    field: [
      ["OP18-027", "6K · active"],
      ["OP18-072", "6K · active"],
    ],
    hand: [],
    don: 0,
    q: "What is the chance three 6K swings finish Buggy through Mihawk and the last Life?",
    setup: `Empty hand. ${size} unknown cards including Life: ${counters} Cross Guild 2Ks, ${triggers} Cross Guild search events, no other outs. The Trigger can search the top four for a 2K. Assume random order.`,
    ...percentageChoices(p),
    why: `One block and one Life leave one attack to counter. A direct 2K saves them (${counters}/${size}). A search trigger (${triggers}/${size}) also saves them if the next four contain a 2K from the remaining ${size - 1} cards. A 1K only ties, and the 3K event needs a second card to trash. Combined survival: ${pct1(1 - p)}.`,
  };
}
function oddsPuzzle() {
  const defender = pick(["franky", "rocks"]),
    franky = defender === "franky";
  const [life, blockers] = pick([
    [1, 1],
    [1, 2],
    [2, 1],
    [0, 2],
  ]);
  const enemy = (franky ? ["OP18-072", "OP18-072"] : ["OP17-042", "OP17-046"])
    .slice(0, blockers)
    .map((id) => [id, "Active blocker"]);
  if (!franky) enemy.push(["OP17-045", "Rested"]);
  // Account for every exposed card. Both Flag triggers are known to be out.
  const remaining = { ...regionalDecks[defender].cards };
  for (const [id] of enemy) remaining[id]--;
  if (franky) remaining["OP18-038"] = 0;
  const unseen = Object.entries(remaining).flatMap(([id, n]) =>
    Array(n).fill(id),
  );
  const pool = [0, 0, 0, 0],
    size = randInt(23, 33);
  for (let i = 0; i < size; i++) {
    const [id] = unseen.splice(randInt(0, unseen.length - 1), 1);
    const c = catalog.get(id);
    if (c.trigger) throw Error("Unexpected trigger in lethal pool");
    pool[defenseValue(defender, c)]++;
  }
  const powers = pick([
    [7, 8, 9, 9],
    [8, 8, 8, 8],
    [9, 8, 7, 9],
    [7, 9, 8, 8],
    [8, 9, 9, 8],
  ]).slice(0, life + blockers + 1);
  const hand = randInt(1, franky ? 3 : 4);
  const p = lethalChance(pool, hand, life, blockers, powers);
  const labels = powers.map((power, i) => `#${i + 1} · ${power}K`);
  const mix = pool.map((n, i) => `${n} × ${i}K`).join(" · ");
  const rules = franky
    ? "Stages count as 3K. Both Flag triggers are gone. Mamaragan gives 1K without a draw."
    : "Only non-Counter Characters are in play. Xebec and both free Counter events give 2K each.";
  const checks = powers
    .map(
      (power, i) =>
        `${power - 4}K against swing ${i + 1} after ${Math.min(i, life)} Life`,
    )
    .join("; ");
  return {
    title: "Lethal odds · Open deck list",
    attacker: "buggy",
    defender,
    life,
    hidden: hand,
    enemyDeck: size - hand - life,
    enemyDon: 0,
    enemyRested: 8,
    enemy,
    leader: labels[0],
    field: labels.slice(1).map((note, i) => [attacks[i + 1], note]),
    don: 0,
    hand: [],
    q: `What is your chance of lethal with ${powers.map((n) => n + "K").join(" → ")} into Leader?`,
    setup: `Powers include attached DON!!. They have 8 rested DON!! and no active DON!!. ${rules} Random hand and Life from ${size} unseen cards, no triggers. Counter totals per card: ${mix}.`,
    ...percentageChoices(p),
    why: `${blockers} block(s) and ${life} Life leave exactly one hit to stop. Taking Life first gives the most Counter options. They survive if they reach any threshold: ${checks}. Sampling without replacement, ${pct1(1 - p)} survive and ${pct1(p)} lose. A tie hits.`,
  };
}
const tactics = [
  () => ({
    title: "Find lethal · Bypass both blockers",
    attacker: "buggy",
    defender: "rocks",
    life: 0,
    enemyDon: 0,
    enemyHand: ["OP17-056", "OP17-052"],
    enemy: [
      ["OP17-046", "Active blocker"],
      ["OP17-042", "Active blocker"],
    ],
    leader: "5K · active",
    field: [["OP09-048", "7K · active"]],
    don: 4,
    hand: ["OP18-047", "OP18-051", "OP09-056"],
    q: "Which line forces lethal through two blockers and a free Counter?",
    setup:
      "No active DON!! across the table. Assume searches miss. You can only use the cards shown.",
    choices: [
      "Play Mr.1, attach 2 to Buggy, swing 7K",
      "Play Mr.4 & Miss.MerryChristmas, attack twice",
      "Attach 4 to Mihawk, attack with both",
    ],
    answer: 0,
    why: "Mr.1 costs 2 and makes the Leader unblockable. The free Rocks Pirates event raises 5K to 7K, which still takes the hit. Two ordinary swings can both be blocked. Mr.4 needs five additional active DON!! for removal.",
  }),
  () => ({
    title: "Find lethal · Attack order",
    attacker: "buggy",
    defender: "franky",
    life: 1,
    enemyDon: 0,
    enemyHand: ["OP18-075"],
    enemy: [["OP18-072", "Active blocker"]],
    leader: "5K · active",
    field: [
      ["OP16-056", "5K · active"],
      ["OP09-048", "7K · active"],
    ],
    hand: [],
    don: 9,
    q: "Which attack order guarantees lethal if their last Life is a 1K Counter?",
    setup:
      "All attacks target Franky. The Stage in hand gives 3K. No active DON!! or triggers. The three attackers shown are ready.",
    choices: ["9K → 9K → 8K", "8K → 9K → 9K", "9K → 8K → 9K"],
    answer: 1,
    why: "Lead with 8K. A Stage only ties it. If they take Life they reach 4K Counter, still short against 9K. If they block first they still face two 9K attacks. Leading 9K lets them take Life, counter the 8K and block the other 9K.",
  }),
  () => ({
    title: "Find lethal · Break the board",
    attacker: "enel",
    defender: "rocks",
    life: 1,
    enemyHand: ["OP17-052"],
    enemy: [
      ["OP17-046", "1K · blocker"],
      ["OP17-042", "6K · blocker"],
    ],
    leader: "5K · active",
    field: [
      ["OP15-118", "10K · active"],
      ["ST10-010", "5K · active"],
    ],
    hand: ["OP15-075", "OP15-077", "OP15-074"],
    don: 1,
    rested: 5,
    q: "What forces lethal through Kaido, Gloriosa and a last Life worth 1K?",
    setup:
      "Enel’s Leader ability is spent. Five other DON!! are rested. Their only hand card has no Counter. No triggers or further draws.",
    choices: [
      "El Thor on Gloriosa, boost Law, attach 1 to Enel Character, swing 11K → 6K → 5K",
      "El Thor on Gloriosa, boost Law, attach 1 to Leader, swing 6K → 6K → 10K",
      "Lightning Dragon on Kaido, swing three times",
    ],
    answer: 1,
    why: "El Thor removes Gloriosa. Return a rested DON!! and use the active one on Leader. The last Life is Buckin. Even after taking it, their +1K only ties 6K. Leaving your Leader at 5K lets them take the big hit, block Law and counter Leader. Lightning Dragon does not remove an active blocker.",
  }),
  () => ({
    title: "Find lethal · Re-stand window",
    attacker: "franky",
    defender: "rocks",
    life: 1,
    enemyHand: [],
    enemy: [
      ["OP17-046", "Active blocker"],
      ["OP17-042", "Active blocker"],
    ],
    leader: "5K · active",
    field: [["OP18-075", "Active Stage"]],
    hand: ["OP18-029", "OP18-072", "OP18-031"],
    don: 9,
    q: "Which sequence produces the four attacks needed to win?",
    setup:
      "Their final Life is a blank Kyo. Use only the shown hand. Your Stage is already on the field.",
    choices: [
      "Play Chopper, attack twice with it, use Sunny, attack again, then Leader",
      "Play Chopper, attack once, use Sunny immediately after the re-stand, attack again, then Leader",
      "Play Robin and The Franky Family, then activate Sunny",
    ],
    answer: 0,
    why: "Chopper has Rush and re-stands on its first attack. Wait until it rests on attack two before using Sunny to ready the 6K Straw Hat again. Three Chopper swings and Leader beat two blocks plus one Life. Activating Sunny on an already active card wastes the extra attack.",
  }),
  () => ({
    title: "Find lethal · Negate before blocking",
    attacker: "buggy",
    defender: "enel",
    life: 1,
    enemyDon: 0,
    enemyHand: ["OP15-075"],
    enemy: [
      ["ST10-010", "Active blocker"],
      ["OP09-072", "Active blocker"],
    ],
    leader: "5K · active",
    field: [
      ["EB05-021", "7K · active"],
      ["OP09-048", "7K · active"],
    ],
    hand: [],
    don: 2,
    q: "Which line forces lethal through two blockers and El Thor?",
    setup:
      "Their last Life is Lightning Dragon, with no Counter. They have no active DON!!. All attacks go at Enel.",
    choices: [
      "Attach both to Alvida, lead with her, negate Law",
      "Attach both to Buggy, lead with Alvida, negate Law",
      "Split DON!! between Mihawk and Buggy, lead with Mihawk",
    ],
    answer: 1,
    why: "Alvida shuts off Law before the Blocker step. All three attacks are 7K. El Thor only ties 7K, so one block leaves two hits. Any attack at 6K or less can be stopped with El Thor.",
  }),
  () => ({
    title: "Find lethal · Stage timing",
    attacker: "franky",
    defender: "enel",
    life: 1,
    enemyHand: ["OP15-074"],
    enemy: [
      ["OP09-072", "Active blocker"],
      ["ST10-010", "Active blocker"],
    ],
    leader: "5K · active",
    field: [
      ["OP18-034", "7K · active"],
      ["EB02-035", "7K · active"],
      ["OP18-077", "5-cost Stage · rested"],
    ],
    hand: ["OP18-034", "OP18-061"],
    don: 8,
    q: "How do you force lethal without giving the defender a cheap Counter window?",
    setup:
      "Their last Life is a blank Lightning Dragon. They have no other defense. No other draws or attacks.",
    choices: [
      "Attach 2 to Leader and attack with all three, keeping 6 DON!!",
      "Play Franky to rest Law, attach 2 to the new Franky",
      "Play Franky to rest Law, attach 2 to Leader, attack for 7K three times",
    ],
    answer: 2,
    why: "With a 5-cost Stage, the 6-cost Franky can rest Law. Give the remaining DON!! to Leader. Three 7Ks beat one block, one Life and Varie’s +2K. The new Franky cannot attack this turn.",
  }),
  () => ({
    title: "Find lethal · Conditional blockers",
    attacker: "rocks",
    defender: "buggy",
    life: 0,
    enemyHand: ["OP18-059", "OP09-057"],
    enemy: [
      ["ST25-002", "Cabaji · active"],
      ["ST25-005", "Mohji · active"],
      ["OP09-048", "6-cost · rested"],
      ["ST25-003", "8-cost · rested"],
    ],
    leader: "5K · active",
    field: [["OP17-118", "12K · active"]],
    hand: ["OP17-055", "OP17-056"],
    don: 1,
    q: "Which play forces lethal despite two conditional blockers and a 3K Counter?",
    setup:
      "Both large Characters are already rested. You have no further draws and cannot pay five DON!! to bounce a Character.",
    choices: [
      "Give Leader Unblockable and attack for 5K",
      "Give 12K Rocks.D.Xebec Unblockable and attack Leader",
      "Attach 1 to Leader and send both attacks",
    ],
    answer: 1,
    why: "Cabaji and Mohji both have Blocker because two large Characters are present. OP17-055 can target either Xebec. The 12K Character beats 5K plus the 3K event, while an unblockable 5K would be countered.",
  }),
];
let searchIndex = 0,
  cardRound = 0;
function searchPuzzle() {
  const rule = searches[searchIndex++ % searches.length];
  const list = regionalDecks[rule.key],
    searcher = catalog.get(rule.id);
  const cards = Object.entries(list.cards).flatMap(([id, n]) =>
    Array(n).fill(id),
  );
  const total = cards.filter((id) => rule.hit(catalog.get(id))).length;
  cards.splice(cards.indexOf(rule.id), 1);
  const hand = [rule.id];
  for (let i = 0; i < 3; i++)
    hand.push(...cards.splice(randInt(0, cards.length - 1), 1));
  const life = randInt(1, 3),
    deck = randInt(23, 33),
    bottom = pick([0, 0, 3, 4]);
  // Deal known zones first. Face-down Life remains exchangeable with the random
  // part of the deck. Cards previously placed on the bottom cannot be searched.
  const pool = deck + life - bottom;
  const draw = (n) =>
    Array.from(
      { length: n },
      () => cards.splice(randInt(0, cards.length - 1), 1)[0],
    );
  const count = (ids) => ids.filter((id) => rule.hit(catalog.get(id))).length;
  const exposed = draw(cards.length - deck - life);
  const out = count([...hand, ...exposed]),
    buried = count(draw(bottom));
  const field = exposed
    .filter((id) => catalog.get(id).card_type === "Character")
    .slice(0, 2)
    .map((id, i) => [id, i ? "Rested" : "Active"]);
  const stage = exposed.find((id) => catalog.get(id).card_type === "Stage");
  if (stage) field.push([stage, "Stage"]);
  const reveal = draw(rule.look).map((id) => [id, rule.hit(catalog.get(id))]);
  const hits = total - out - buried;
  const p = searchChance(pool, hits, rule.look, rule.minimum);
  const bottomNote = bottom
    ? ` The bottom ${bottom} cards include ${buried} ${buried === 1 ? "hit" : "hits"}.`
    : "";
  const formula =
    rule.minimum === 2
      ? "Subtract the chances of zero hits and exactly one hit from 100%."
      : "Subtract the chance of missing every card from 100%.";
  const attacker = rule.key,
    defender = "rocks";
  return {
    title: `Card odds · Top ${rule.look} search`,
    attacker,
    defender,
    field,
    enemy: [
      ["OP17-046", "Active blocker"],
      ["OP17-045", "Rested"],
    ],
    hand,
    ownTrash: exposed.length - field.length,
    reveal,
    searcher: rule.id,
    ownDeck: deck,
    ownLife: life,
    don: searcher.cost,
    focus: rule.id,
    q: `Play ${searcher.name.replace(/\.$/, "")}. What are the odds the top ${rule.look} contain ${rule.target}?`,
    setup: `${total} hits in the list. ${out} already accounted for outside deck and Life, including your hand.${bottomNote} Life is unknown. Assume the rest is random.`,
    ...percentageChoices(p),
    why: `${hits} live ${hits === 1 ? "hit" : "hits"} (${total} − ${out} − ${buried}) among ${pool} unknowns: ${deck} in deck + ${life} Life − ${bottom} known bottom cards. ${formula} Sampling ${rule.look} without replacement gives ${pct1(p)}.`,
  };
}
function cardOdds() {
  if (cardRound++ % 3 !== 2) return searchPuzzle();
  const defender = pick(Object.keys(regionalDecks)),
    d = regionalDecks[defender];
  const id = pick(Object.keys(d.cards).filter((id) => d.cards[id] >= 2));
  const c = catalog.get(id),
    total = d.cards[id],
    seen = randInt(1, total - 1),
    remaining = total - seen;
  const hand = randInt(2, 6),
    life = randInt(1, 3),
    deck = randInt(16, 32),
    pool = deck + hand + life;
  const [zone, sample] = pick([
    ["in their hand", hand],
    ["in Life", life],
    ["in the next two draws", 2],
  ]);
  const p = searchChance(pool, remaining, sample);
  return {
    title: "Card odds · Opponent read",
    q: `What are the odds at least one ${c.name} is ${zone}?`,
    setup: `${total} in the list · ${seen} accounted for. Assume the remaining cards are randomly distributed.`,
    focus: id,
    attacker: defender === "buggy" ? "franky" : "buggy",
    defender,
    life,
    hidden: hand,
    enemyDeck: deck,
    enemyTrash: 50 - pool - 2,
    enemy: Object.keys(d.cards)
      .filter((key) => key !== id && catalog.get(key).card_type === "Character")
      .slice(0, 2)
      .map((key) => [key, "Rested"]),
    field: [],
    ...percentageChoices(p),
    why: `${remaining} remaining copies among ${pool} unknowns (${deck} deck + ${hand} hand + ${life} Life). Sampling ${sample} without replacement gives ${pct1(p)} for at least one copy.`,
  };
}
let queue = [],
  oddsRound = 0,
  nextOdds = false;
function matchScenario(mode) {
  if (!queue.length) queue = [...tactics];
  const odds = mode === "lethal" || (mode === "mixed" && nextOdds);
  if (mode === "mixed") nextOdds = !nextOdds;
  const s =
    mode === "odds"
      ? cardOdds()
      : odds
        ? ++oddsRound % 3 === 0
          ? triggerPuzzle()
          : oddsPuzzle()
        : queue.splice(randInt(0, queue.length - 1), 1)[0]();
  drill = s;
  drillAnswered = false;
  showPosition(s);
  const answers = $("drill-buckets"),
    feedback = $("drill-feedback");
  answers.replaceChildren();
  feedback.hidden = true;
  $("drill-next").hidden = true;
  const order = s.choices.map((_, i) => i);
  if (!odds && mode !== "odds")
    for (let i = order.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
  for (const i of order) {
    const choice = button(s.choices[i], () => {
      if (drillAnswered) return;
      drillAnswered = true;
      const ok = i === s.answer;
      score(ok);
      for (const b of answers.children) b.disabled = true;
      choice.classList.add("picked");
      answers.children[order.indexOf(s.answer)].classList.add("truth");
      feedback.hidden = false;
      feedback.className = "drill-feedback " + (ok ? "good" : "bad");
      feedback.replaceChildren(
        el(
          "div",
          "verdict",
          (ok ? "Correct: " : "Answer: ") + s.choices[s.answer],
        ),
        el("div", "", s.why),
      );
      if (s.reveal) {
        const cards = el("div", "reveal");
        for (const [id, hit] of s.reveal) {
          const tile = face(id);
          tile.append(el("small", "", hit ? "Target" : "Other"));
          tile.classList.toggle("hit", hit);
          cards.append(tile);
        }
        feedback.append(
          el("p", "", "Example search · tap a card to inspect"),
          cards,
        );
      }
      $("drill-next").hidden = false;
      $("drill-next").scrollIntoView({ block: "nearest" });
    });
    answers.append(choice);
  }
}
$("mode").onchange = renderDrillScenario;
