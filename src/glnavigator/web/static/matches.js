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
const kid = "ST02-001",
  bege = "ST02-004",
  luffy = "ST01-001",
  zoro = "OP01-001";
const basic = (n) => "ST01-" + String(n).padStart(3, "0");
const exercises = [
  () => ({
    title: "OP18 · Leader synergy",
    enemy: [[kid, "5000 · Leader"]],
    field: [["OP18-001", "Karoo · rested"]],
    hand: ["OP18-003", "OP18-006", "OP18-007", "OP18-002"],
    don: 5,
    q: "Which Character can attack for 7000 immediately after you play it, with no attached DON!!?",
    choices: ["Koza", "Sea Cat", "Smoker", "Igaram"],
    answer: 1,
    why: "Sea Cat has both Animal and Alabasta. Karoo gives it Rush and raises its 6000 power to 7000. Just having Alabasta is not enough.",
  }),
  () => ({
    title: "OP18 · Attack thresholds",
    enemy: [
      [kid, "5000 · Leader"],
      [bege, "Active · Blocker"],
    ],
    field: [
      ["OP18-001", "Karoo · rested"],
      ["OP18-004", "Just played"],
    ],
    hand: ["OP18-005", "OP18-002", "OP18-003"],
    don: 3,
    q: "How many DON!! must you attach to Character Karoo at minimum to attack past Bege without being blocked?",
    choices: ["Zero", "One", "Two", "Three"],
    answer: 2,
    why: "Karoo starts at 4000 and gains 1000 from the Leader. One DON!! unlocks Banish at 6000. A second reaches 7000 and unlocks Unblockable.",
  }),
  () => ({
    title: "OP18 · Hand management",
    enemy: [[kid, "5000 · Leader"]],
    field: [["OP18-001", "Karoo · active"]],
    hand: ["OP18-002", "OP18-003", "OP18-005", 11, 14],
    don: 3,
    q: "Play Igaram and trash Sea Cat for his On Play effect. How many cards are left in your hand after it resolves?",
    choices: ["Three", "Four", "Five", "Six"],
    answer: 2,
    why: "Start with five. Playing Igaram leaves four. Trashing Sea Cat, an Alabasta card, leaves three. Draw two to return to five.",
  }),
  () => {
    const boost = randInt(0, 3),
      attack = 5000 + 1000 * boost;
    return {
      title: "Counter step",
      enemy: [[kid, `${attack} attacking · +${boost} DON!!`]],
      field: [[luffy, "5000 · targeted"]],
      hand: [11, 8, 3, 14, 12],
      don: 0,
      q: `Kid attacks your Leader for ${attack}. What is the minimum Counter power you must discard to survive at zero life?`,
      choices: ["1000", "2000", "3000", "4000"],
      answer: boost,
      why: `A tie hits. You need ${attack + 1000} power. Brook gives 2000, Robin and Karoo give 1000 each. Guard Point needs an active DON!!.`,
    };
  },
  () => {
    const don = randInt(0, 1);
    return {
      title: "Defend with the fewest cards",
      enemy: [[kid, "7000 · attacking"]],
      field: [[luffy, "5000 · targeted"]],
      hand: [11, 8, 14, 5],
      don,
      q: "Kid attacks for 7000. Which play stops the hit with the fewest cards from hand?",
      choices: ["Brook alone", "Guard Point", "Brook + Robin"],
      answer: don ? 1 : 2,
      why: `You need +3000 to win the battle. ${don ? "Pay one DON!! for Guard Point and keep both Characters." : "With no active DON!! you cannot pay for Guard Point. Brook and Robin combine for +3000."}`,
    };
  },
  () => ({
    title: "Play around Blocker",
    enemy: [
      [kid, "5000 · 0 life"],
      [bege, "Active · Blocker"],
    ],
    field: [[zoro, "Rested · no DON!!"]],
    hand: [12, 4, 8, 6],
    don: 7,
    q: "Your opponent has no hand. Which play wins this turn through Bege?",
    choices: [
      "Play Robin and attach 4 DON!!",
      "Play Luffy and attach 2 DON!! to him",
      "Play Sanji and attach 5 DON!! to him",
    ],
    answer: 1,
    why: "Luffy has Rush. With two attached DON!! his attack prevents Blocker activation. Bege could redirect Sanji, and Robin cannot attack on her first turn.",
  }),
  () => {
    const n = randInt(1, 4);
    return {
      title: "Power sequencing",
      enemy: [[kid, "5000 · Leader"]],
      field: [
        [zoro, "1 attached DON!!"],
        [basic(13), "Active · 0 DON!!"],
      ],
      hand: [3, 9, 11],
      don: n,
      q: `Attach all ${n} active DON!! to your Character Zoro. How much power does he attack with?`,
      choices: ["7000", "8000", "9000", "10000", "11000"],
      answer: n,
      why: `5000 base + 1000 from your Leader + 1000 from the Character's own DON!! x1 effect + ${n * 1000} attached power.`,
    };
  },
  () => ({
    title: "Rush timing",
    enemy: [[kid, "5000 · Leader"]],
    field: [[zoro, "Rested · no DON!!"]],
    hand: [4, 13, 8, 10],
    don: 4,
    q: "Which Character can you play from hand and immediately attack the enemy Leader with this turn?",
    choices: ["Sanji", "Franky", "Zoro", "Robin"],
    answer: 0,
    why: "Spend two DON!! to play Sanji. Attach the remaining two to activate Rush and reach 6000 power.",
  }),
  () => ({
    title: "Opening turn",
    enemy: [[kid, "5000 · Leader"]],
    field: [[luffy, "Active · first turn"]],
    hand: [7, 8, 12, 14, 11],
    don: 1,
    q: "You are going first. Which card can you legally play in this main phase?",
    choices: ["Guard Point", "Nami", "Brook", "Robin"],
    answer: 1,
    why: "Nami costs one. Guard Point also costs one but is a Counter event. Brook and Robin require more DON!!.",
  }),
  () => ({
    title: "Blocker step",
    enemy: [[kid, "8000 · attacking"]],
    field: [
      [luffy, "5000 · 0 life"],
      [basic(6), "Active · Blocker"],
    ],
    hand: [3, 11, 14],
    don: 0,
    q: "Kid attacks your Leader. How can you survive this battle?",
    choices: [
      "Discard Brook and Karoo",
      "Activate Guard Point",
      "Rest Chopper to block",
    ],
    answer: 2,
    why: "Chopper redirects the attack to himself. The two Character counters only tie at 8000, and Guard Point needs one active DON!!.",
  }),
  () => ({
    title: "Spend rested DON!!",
    enemy: [[kid, "5000 · Leader"]],
    field: [[luffy, "Active · ability unused"]],
    hand: [11, 8, 14],
    don: 2,
    q: "There are no rested DON!! yet. Play Brook, then use his On Play ability. How much power can your Leader attack with?",
    choices: ["5000", "6000", "7000", "8000"],
    answer: 2,
    why: "Paying for Brook rests both DON!! before his On Play effect resolves. He can give both to Luffy. There is no third DON!! for Luffy to move.",
  }),
];
let queue = [];
function matchScenario() {
  if (!queue.length)
    queue = catalog.has("OP18-001") ? [...exercises] : exercises.slice(3);
  const s = queue.splice(randInt(0, queue.length - 1), 1)[0]();
  drill = s;
  drillAnswered = false;
  $("drill-prompt").replaceChildren(
    el("small", "", s.title),
    el("div", "drill-q", s.q),
  );
  const mat = $("mat");
  mat.hidden = false;
  mat.replaceChildren();
  for (const [label, cards] of [
    ["Opponent", s.enemy],
    ["Your field", s.field],
    [
      "Your hand",
      s.hand.map((n) => [typeof n === "number" ? basic(n) : n, ""]),
    ],
  ]) {
    const lane = el("div", "lane"),
      tag = el("b", "", label);
    if (label === "Your field")
      tag.append(el("small", "", `${s.don} active DON!!`));
    lane.append(tag);
    for (const [id, note] of cards) {
      const c = catalog.get(id);
      if (!c) {
        lane.append(el("span", "", id));
        continue;
      }
      const tile = button("", () => inspect(c), "mini");
      const image = pic(c);
      image.loading = "eager";
      tile.append(image, el("span", "", note || c.name));
      lane.append(tile);
    }
    mat.append(lane);
  }
  const answers = $("drill-buckets"),
    feedback = $("drill-feedback");
  answers.replaceChildren();
  feedback.hidden = true;
  $("drill-next").hidden = true;
  s.choices.forEach((text, i) =>
    answers.append(
      button(text, () => {
        if (drillAnswered) return;
        drillAnswered = true;
        const ok = i === s.answer;
        score(ok);
        for (const b of answers.children) b.disabled = true;
        answers.children[i].classList.add("picked");
        answers.children[s.answer].classList.add("truth");
        feedback.hidden = false;
        feedback.className = "drill-feedback " + (ok ? "good" : "bad");
        feedback.replaceChildren(
          el(
            "div",
            "verdict",
            (ok ? "Correct: " : "Best play: ") + s.choices[s.answer],
          ),
          el("div", "", s.why),
        );
        $("drill-next").hidden = false;
      }),
    ),
  );
}
$("mode").onchange = renderDrillScenario;
