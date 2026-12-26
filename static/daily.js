"use strict";

// Local calendar days, including the two clock changes in a DST year.
function dayNumber(date = new Date()) {
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
}
function dailySet(day) {
  let seed = Math.imul(day, 2654435761);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return [
    boardPuzzle(day % advancedLines.length, random, advancedLines),
    counterRead(random),
    defendTurn(random, day % 2 === 1),
    day % 3 === 1 ? chainSearch(random) : pairedSearch(random),
    oddsPuzzle(random, true),
  ];
}

const dailyKey = "gln-daily-v1";
const edition = 2;
let daily, questions;
function loadDaily(day) {
  questions = dailySet(day);
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(dailyKey));
  } catch {}
  if (
    saved?.day === day &&
    saved.edition === edition &&
    Array.isArray(saved.picks) &&
    saved.picks.length <= questions.length &&
    saved.picks.every((p, i) => Number.isInteger(p) && questions[i].choices[p])
  ) {
    return saved;
  }
  // A new edition invalidates answer indices, but never erases a completed day.
  const completed = saved?.picks?.length === 5 || saved?.credited;
  const sameDay = saved?.day === day;
  const previous = sameDay
    ? saved.previous
    : saved?.day === day - 1 && completed
      ? saved.previous + 1
      : 0;
  return {
    edition,
    day,
    picks: [],
    previous,
    credited: !!(sameDay && completed),
  };
}

function progress(index) {
  const { day, picks, previous } = daily;
  const done = picks.length === questions.length;
  const results = picks.map((p, i) => p === questions[i].answer);
  const right = results.filter(Boolean).length;
  const date = new Date(day * 86400000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const stats = $("drill-stats");
  const tiles = el("div", "daily-tiles");
  questions.forEach((_, i) => {
    const state =
      i < picks.length
        ? results[i]
          ? "right"
          : "wrong"
        : i === picks.length
          ? "current"
          : "";
    const tile = button(
      i < picks.length ? (results[i] ? "✓" : "×") : String(i + 1),
      () => navigate(i),
      `btn ${state}`,
    );
    tile.disabled = i > picks.length;
    if (i === index) tile.setAttribute("aria-current", "step");
    tile.title = `Question ${i + 1}`;
    tile.setAttribute(
      "aria-label",
      `Question ${i + 1}: ${state || "upcoming"}`,
    );
    tiles.append(tile);
  });
  stats.replaceChildren(
    el("b", "", date),
    tiles,
    el("span", "", `${right}/5 correct`),
  );
  if (!done) return;
  const result = $("daily-result");
  const text = `Grand Line Navigator · ${date} · ${right}/5\n${results.map((ok) => (ok ? "🟩" : "🟥")).join("")}`;
  const share = button(
    "Copy result",
    async () => {
      try {
        await navigator.clipboard.writeText(text);
        share.textContent = "Copied";
      } catch {
        share.replaceWith(el("span", "", text));
      }
    },
    "btn btn-ghost",
  );
  result.replaceChildren(
    el("h2", "", `Daily five complete · ${right}/5`),
    el(
      "span",
      "",
      `${previous + 1}-day streak. New questions at local midnight.`,
    ),
    share,
  );
  result.hidden = false;
}

let position = 0;
function showDaily(index) {
  const day = dayNumber();
  if (daily?.day !== day) {
    daily = loadDaily(day);
    index = undefined;
  }
  position = Math.min(
    index ?? daily.picks.length,
    daily.picks.length,
    questions.length - 1,
  );
  progress(position);
  showQuestion(questions[position], position);
}

const practiceHistory = new Map();
function navigate(index) {
  const mode = $("mode").value;
  if (mode === "daily") showDaily(index);
  else matchScenario(mode, index);
  window.scrollTo(0, 0);
}
$("drill-prev").onclick = () => navigate(position - 1);
$("drill-next").onclick = () => navigate(position + 1);

let practiceQueue = [],
  practiceRound = 0;
function matchScenario(mode, index) {
  if (!practiceHistory.has(mode)) practiceHistory.set(mode, []);
  const history = practiceHistory.get(mode);
  position = index ?? Math.max(0, history.length - 1);
  if (!history[position]) history.push(newScenario(mode));
  showQuestion(history[position]);
}
function newScenario(mode) {
  if (!practiceQueue.length) practiceQueue = tactics.map((_, i) => i);
  const random = Math.random;
  if (mode === "mixed")
    mode = ["board", "odds", "board", "lethal"][practiceRound++ % 4];
  const s =
    mode === "board"
      ? boardPuzzle(take(practiceQueue, 1, random)[0], random)
      : mode === "lethal"
        ? random() < 0.25
          ? triggerPuzzle(random)
          : oddsPuzzle(random)
        : random() < 0.33
          ? readPuzzle(random)
          : searchPuzzle(take([...searches], 1, random)[0], random);
  return s;
}

function showQuestion(s, index) {
  const timed = index !== undefined;
  drill = s;
  drillAnswered = false;
  showPosition(s);
  const answers = $("drill-buckets"),
    feedback = $("drill-feedback"),
    next = $("drill-next");
  answers.replaceChildren();
  answers.classList.toggle("long-choices", s.choices.some((text) => text.length > 24));
  $("drill-prev").hidden = position === 0;
  feedback.hidden = next.hidden = true;
  next.textContent = timed ? "Next question" : "Next scenario";
  function answer(i, restore = false) {
    if (drillAnswered) return;
    if (timed && dayNumber() !== daily.day) return renderDrillScenario();
    drillAnswered = true;
    const ok = i === s.answer;
    if (timed) {
      if (!restore) {
        daily.picks.push(i);
        try {
          localStorage.setItem(dailyKey, JSON.stringify(daily));
        } catch {}
        progress(index);
      }
    } else if (!restore) {
      s.pick = i;
      drillStats.answered++;
      if (ok) drillStats.correct++;
      drillStats.streak = ok ? drillStats.streak + 1 : 0;
      drillStats.best = Math.max(drillStats.best, drillStats.streak);
      saveDrillStats();
      renderDrillStats();
    }
    for (const b of answers.children) b.disabled = true;
    answers.children[i].classList.add("picked");
    answers.children[s.answer].classList.add("truth");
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
    feedback.hidden = false;
    next.hidden = timed && index === questions.length - 1;
    if (!restore) {
      if (next.hidden) window.scrollTo(0, 0);
      else next.scrollIntoView({ block: "nearest" });
    }
  }
  s.choices.forEach((label, i) =>
    answers.append(button(label, () => answer(i))),
  );
  const saved = timed ? daily.picks[index] : s.pick;
  if (saved !== undefined) answer(saved, true);
}

$("mode").onchange = renderDrillScenario;
function refreshDay() {
  if (daily && $("mode").value === "daily" && dayNumber() !== daily.day)
    renderDrillScenario();
}
setInterval(refreshDay, 30000);
window.addEventListener("focus", refreshDay);
window.addEventListener("storage", (e) => {
  if (e.key !== dailyKey) return;
  daily = undefined;
  if ($("mode").value === "daily") renderDrillScenario();
});
