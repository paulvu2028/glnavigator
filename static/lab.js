"use strict";
/* Sim Lab: graphs for simulated games, and a form to start a new run. */
(() => {
const root = document.getElementById("lab-view");
const LEADERS = {"OP09-042": "Buggy", "OP18-021": "Franky", "OP13-001": "RG Luffy", "OP17-039": "Rocks", "ST10-002": "ST10 Luffy", "OP14-001": "Law", "OP18-079": "Spandam", "ST38-001": "Crocodile", "OP13-004": "Sabo", "OP15-058": "Enel", "OP18-060": "Saint Gunko", "EB05-010": "Nico Robin"};
// What each RG Luffy card is for, from its printed text. The measured part is added next to it.
const WHY = {
  "EB04-002": "Digs 4 cards deep for any Straw Hat card, and unlike the other searchers it can find both a 1-cost Nami and the 4-cost Blocker Nami.",
  "OP01-016": "Digs 5 cards deep on turn 1 for the Character you need next. Can't find another Nami.",
  "EB02-017": "The green copy of the 1-cost Nami search. Can't find another Nami.",
  "ST31-005": "Digs 5 deep for any Straw Hat card, then keeps giving Luffy a rested DON!!, which switches your Leader's defence on.",
  "OP18-026": "Trades itself for a bigger Character when Buggy or Rocks tries to remove it, and is a 2000 Counter in hand the rest of the time.",
  "ST21-003": "A 2000 Counter that can also stop Blockers on the winning turn.",
  "OP14-034": "Gives your green 4-cost and bigger Characters +1000, so Franky and Sanji swing for 8000. Does little on an empty board.",
  "OP14-031": "Blocker. Rests 2 Characters, then gives back 5 DON!! at the end of the turn, which is your Leader's defence for the next turn.",
  "OP18-031": "Rests to save a Character from removal, then readies itself and 1 DON!! at the end of your turn, so it protects you every turn.",
  "OP13-027": "7000 power that really costs 2: it gives back 2 DON!! at once and 1 more at the end of the turn.",
  "OP18-027": "Gives back 2 DON!!, stops a Character of cost 6 or less from attacking or blocking, and with 3 DON!! makes your active Leader 7000 on their turn.",
  "OP15-032": "Rests one card for a turn, or trashes itself to let a big Character attack twice.",
  "OP18-034": "Two Characters for one card's DON!!: 7000 power plus a free card of cost 5 or less, such as Robin or Sanji.",
  "EB04-007": "Leader +2000 through their next turn, and a 9000 body that can attack Characters at once if they have one with 8000 power.",
  "OP18-118": "10000 power that gives back 3 DON!! and stops any Character, whatever its cost, from attacking or blocking for a turn.",
  "OP05-038": "+4000 on defence, and can give back 3 DON!! that your Leader can rest for +2000 each.",
  "OP08-036": "Keeps every rested Character of cost 7 or less down for a turn. Best right after the 4-cost Nami rests two.",
  "OP14-022": "5000 power that gives back 2 DON!! at the end of every turn, so your Leader always has DON!! to defend with.",
  "PRB02-005": "5000 power for 4 that costs them a DON!! next turn while they have 7 or fewer. It's also a Luffy that Thousand Sunny can give DON!! to.",
  "OP17-022": "12000 power that attacks at once and rests every Character they have, so nothing can block.",
  "OP04-016": "+3000 for no DON!!, at the price of another card from your hand.",
  "OP13-040": "Keeps 2 rested Characters of cost 7 or less down for a turn, or gives your Leader +3000 for 1 DON!!.",
  "ST31-004": "9000 power that weakens their Characters by 1000 for each Straw Hat card you have, and attacks at once with 3 given DON!!.",
  "ST37-007": "9000 power that attacks the turn it lands, and can trash a card to switch off a Blocker or another Character of 10000 power or less for the turn.",
  "OP15-009": "Saves any Character of 7000 power or less from removal, for 2000 of your Leader's power that turn.",
  "OP01-055": "Draws 2 cards for 1 DON!! by resting 2 Characters that weren't going to attack.",
  "OP13-007": "A 2000 Counter that can also weaken a Character by 3000.",
  "OP18-038": "Digs 5 cards deep for any Straw Hat card, with a free draw if it's your Life card.",
  "OP12-037": "+3000 for your Leader for 1 DON!!, or rests 2 cards for 4.",
};
let setup, cards = {}, result, matchup = 0, sort = {key: "delta", dir: 1}, side = "cards", game = 0, timer, opened = false;
let canRun = false;   // the public site only shows saved results

const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const rate = r => r[0] ? r[1] / r[0] : NaN;
const margin = r => r[0] ? 1.96 * Math.sqrt(rate(r) * (1 - rate(r)) / r[0]) : 0;
const pct = (v, d = 1) => isNaN(v) ? "-" : (100 * v).toFixed(d) + "%";
const pts = v => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(100 * v).toFixed(1);
const name = id => LEADERS[id] || cards[id]?.name || id;
// Several cards share a name, so the cost goes in front: "9c Monkey.D.Luffy".
const label = id => cards[id]?.cost != null ? `${cards[id].cost}c ${name(id)}` : name(id);
const art = id => { let url = cards[id]?.image_url || "";  return url; };
const cardCell = id => `<div class="lab-name"><img loading="lazy" alt="" src="${art(id)}"><span>${esc(label(id))}<small>${id}</small></span></div>`;
const key = (...k) => `<div class="lab-key">${k.map(([c, t]) => `<span><i class="${c}"></i>${esc(t)}</span>`).join("")}</div>`;
const both = () => key(["lab-mine", result.name], ["lab-std", "Standard list"]);
const tip = t => `data-tip="${esc(t)}"`;

/* ---------- charts ---------- */

// Win rates as bars from 0, with the 95% range as a thin line.
function winChart(rows) {
  const W = 620, L = 150, R = 50, h = 15, x = v => L + (W - L - R) * v / .8; let y = 6, s = "";
  for (const v of [0, .2, .4, .6, .8]) s += `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${rows.length * 54}" stroke="${v === 0 ? "var(--faint)" : "var(--grid)"}"/><text x="${x(v)}" y="${rows.length * 54 + 16}" text-anchor="middle">${v * 100}%</text>`;
  s += `<line x1="${x(.5)}" x2="${x(.5)}" y1="0" y2="${rows.length * 54}" stroke="var(--muted)" stroke-dasharray="3 4"/>`;
  for (const r of rows) {
    s += `<text class="value" x="${L - 10}" y="${y + 20}" text-anchor="end">${esc(r.label)}</text>`;
    [["mine", "--mine", result.name], ["std", "--std", "Standard list"]].forEach(([k, c, n], i) => {
      const v = rate(r[k]), e = margin(r[k]), yy = y + i * (h + 2), w = Math.max(0, x(v) - x(0));
      s += `<path d="M${x(0)} ${yy}h${Math.max(0, w - 4)}q4 0 4 4v${h - 8}q0 4 -4 4h${-Math.max(0, w - 4)}z" fill="var(${c})"/><line x1="${x(Math.max(0, v - e))}" x2="${x(Math.min(1, v + e))}" y1="${yy + h / 2}" y2="${yy + h / 2}" stroke="var(--text)" stroke-width="1.5" opacity=".75"/>
        <text class="value" x="${x(Math.min(1, v + e)) + 7}" y="${yy + 12}">${pct(v)}</text><rect class="hit" x="${L}" y="${yy - 1}" width="${W - L}" height="${h + 2}" ${tip(`${n}, ${r.label}\n${pct(v)} of ${r[k][0].toLocaleString()} games\nLuck alone: ${pct(v - e)} to ${pct(v + e)}`)}/>`;
    });
    y += 54;
  }
  return `<div class="lab-scroll"><svg class="chart wide" viewBox="0 0 ${W} ${rows.length * 54 + 24}" role="img" aria-label="Win rates">${s}</svg></div>`;
}

// Two lines by turn. a and b are arrays, index 0 is turn 1.
function lineChart(a, b, label, digits = 1) {
  const W = 340, H = 180, L = 26, B = 24, n = Math.max(a.length, b.length), top = Math.max(1, Math.ceil(Math.max(...a, ...b)));
  const x = i => L + (W - L - 12) * i / Math.max(1, n - 1), y = v => 8 + (H - B - 8) * (1 - v / top); let s = "";
  const step = top > 6 ? 2 : 1;
  for (let v = 0; v <= top; v += step) s += `<line x1="${L}" x2="${W - 12}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  for (let i = 0; i < n; i += 2) s += `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${i + 1}</text>`;
  [[b, "--std"], [a, "--mine"]].forEach(([d, c]) => {
    s += `<path d="${d.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("")}" fill="none" stroke="var(${c})" stroke-width="2" stroke-linejoin="round"/>`;
    if (d.length) s += `<circle cx="${x(d.length - 1)}" cy="${y(d.at(-1))}" r="4" fill="var(${c})" stroke="var(--panel)" stroke-width="2"/>`;
  });
  const w = (W - L - 12) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) s += `<rect class="hit" x="${x(i) - w / 2}" y="0" width="${w}" height="${H - B}" ${tip(`Turn ${i + 1}\n${result.name}: ${a[i]?.toFixed(digits) ?? "-"}\nStandard list: ${b[i]?.toFixed(digits) ?? "-"}`)}/><line class="cross" x1="${x(i)}" x2="${x(i)}" y1="4" y2="${H - B}" stroke="var(--muted)" opacity="0" pointer-events="none"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)} by turn">${s}</svg>`;
}

// When games are won: share of all games that end in a win on each turn.
function lengthChart(m) {
  const a = m.mine, b = m.standard, from = 6, to = 19, W = 620, H = 190, L = 34, B = 24;
  const av = a.length.won.map(v => v / a.all[0]), bv = b.length.won.map(v => v / b.all[0]), top = Math.max(.02, ...av, ...bv) * 1.1;
  const w = (W - L) / (to - from + 1), y = v => 6 + (H - B - 6) * (1 - v / top); let s = "";
  for (let k = 0; k <= 4; k++) { const v = top * k / 4; s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`; }
  for (let t = from; t <= to; t++) {
    const x = L + (t - from) * w, bw = Math.min(16, w / 2 - 4);
    [[av, "--mine", -bw - 1], [bv, "--std", 1]].forEach(([d, c, o]) => { const h = Math.max(0, y(0) - y(d[t] || 0)), r = Math.min(4, h); if (h > .3) s += `<path d="M${x + w / 2 + o} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="var(${c})"/>`; });
    s += `<text x="${x + w / 2}" y="${H - 5}" text-anchor="middle">${t}</text><rect class="hit" x="${x}" y="0" width="${w}" height="${H - B}" ${tip(`Won on turn ${t}\n${result.name}: ${pct(av[t] || 0)} of games\nStandard list: ${pct(bv[t] || 0)} of games`)}/>`;
  }
  return `<div class="lab-scroll"><svg class="chart wide" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wins by turn">${s}</svg></div>`;
}

// Bars left and right of zero for "what if I undo this change".
function swapChart(list, i) {
  const W = 620, mid = 440, span = 130, top = Math.max(.01, ...list.map(s => Math.abs(s.perCopy[i]))), rowH = 34; let s = `<line x1="${mid}" x2="${mid}" y1="0" y2="${list.length * rowH}" stroke="var(--faint)"/>`;
  list.forEach((r, k) => {
    const v = r.perCopy[i], w = Math.max(1, span * Math.abs(v) / top), y = k * rowH + 8, up = v >= 0, q = Math.min(4, w);
    const cut = (id, n) => { const t = label(id); return t.length > n ? t.slice(0, n - 1) + "\u2026" : t; };
    s += `<text x="0" y="${y + 13}">Cut <tspan class="value" fill="var(--text)">${esc(cut(r.out, 20))}</tspan> for <tspan fill="var(--text)">${esc(cut(r.in, 22))}</tspan></text>
      <path d="M${mid} ${y}h${(up ? 1 : -1) * (w - q)}q${up ? q : -q} 0 ${up ? q : -q} ${q}v${18 - 2 * q}q0 ${q} ${up ? -q : q} ${q}h${(up ? -1 : 1) * (w - q)}z" fill="var(${up ? "--good" : "--bad"})"/>
      <text class="value" x="${mid + (up ? 1 : -1) * (w + 7)}" y="${y + 13}" text-anchor="${up ? "start" : "end"}">${pts(v)}</text>
      <rect class="hit" x="0" y="${y - 6}" width="${W}" height="${rowH - 2}" ${tip(`Cut ${label(r.out)} (${r.out})\nAdd ${label(r.in)} (${r.in})\n${pts(v)} points per copy vs ${LEADERS[result.matchups[i].opponent.leader]}\nTested with ${r.copies} ${r.copies > 1 ? "copies" : "copy"}`)}/>`;
  });
  return `<div class="lab-scroll"><svg class="chart wide" viewBox="0 0 ${W} ${list.length * rowH + 4}" role="img" aria-label="Effect of each card change">${s}</svg></div>`;
}

/* ---------- sections ---------- */

function tiles() {
  return `<div class="lab-grid">${result.matchups.map(m => {
    const [d, e] = m.difference, sure = Math.abs(d) > e;
    return `<div class="lab-card lab-tile"><h3>vs ${LEADERS[m.opponent.leader]}</h3><div class="versus"><div><b>${pct(rate(m.mine.all))}</b><span class="lab-key" style="margin:0"><span><i class="lab-mine"></i>${esc(result.name)}</span></span></div><div><b>${pct(rate(m.standard.all))}</b><span class="lab-key" style="margin:0"><span><i class="lab-std"></i>Standard list</span></span></div></div>
      <p>${sure ? `<span class="lab-delta">${pts(d)} points</span> ${d > 0 ? "better" : "worse"} than standard` : `<span class="lab-delta">Too close to call</span> (${pts(d)} points)`}</p><p class="lab-sub">Luck in the games alone could put it anywhere from ${pts(d - e)} to ${pts(d + e)}</p></div>`;
  }).join("")}</div><p class="lab-sub" style="margin-bottom:16px;max-width:80ch">The players also learn each list from scratch, and learning again can move a gap by about 4 points. Treat a gap smaller than that as a tie unless several runs agree.</p>`;
}

function changes() {
  const a = result.mine.cards, b = result.standard.cards, ids = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const fig = (id, n) => `<figure><img loading="lazy" alt="${esc(label(id))}" title="${esc(label(id))}" src="${art(id)}">${n > 0 ? "+" : "\u2212"}${Math.abs(n)}</figure>`;
  const diff = ids.map(id => [id, (a[id] || 0) - (b[id] || 0)]).filter(x => x[1]);
  return `<div class="lab-card"><h3>What you changed</h3><p class="lab-sub">Copies compared with the standard list.</p><div class="lab-grid" style="margin:0"><div><p class="lab-sub" style="margin-bottom:8px">Added</p><div class="lab-cards">${diff.filter(x => x[1] > 0).map(x => fig(...x)).join("")}</div></div><div><p class="lab-sub" style="margin-bottom:8px">Cut</p><div class="lab-cards">${diff.filter(x => x[1] < 0).map(x => fig(...x)).join("")}</div></div></div></div>`;
}

const TURNS = [["", "all"], [", first", "first"], [", second", "second"]], MANY = 4;
const winRows = (m, turns) => turns.map(([t, k]) => ({label: "vs " + LEADERS[m.opponent.leader] + t, mine: m.mine[k], std: m.standard[k]}));
// With many matchups the turn order moves to the details of the chosen one.
function winRates() {
  const many = result.matchups.length > MANY, rows = result.matchups.flatMap(m => winRows(m, many ? TURNS.slice(0, 1) : TURNS));
  return `<div class="lab-card"><h3>Win rate by matchup${many ? "" : " and turn order"}</h3><p class="lab-sub">The thin line on each bar shows how far luck in the games could move it. The dashed line is an even matchup.</p>${both()}${winChart(rows)}</div>`;
}

// Turns the measured differences into a sentence. Order: win, Life, their Life, Characters, theirs,
// hand, theirs, attacks per game, theirs. Own hand is left out: a blank card just sits in it.
function effect(v, foe) {
  const n = x => Math.abs(x).toFixed(2), parts = [
    [v[1] / 1, `${n(v[1])} ${v[1] > 0 ? "more" : "less"} Life`], [-v[2], `${foe} at ${n(v[2])} ${v[2] < 0 ? "less" : "more"} Life`],
    [v[3] / 1.5, `${n(v[3])} ${v[3] > 0 ? "more" : "fewer"} Characters`], [-v[4] / 1.5, `${foe} with ${n(v[4])} ${v[4] < 0 ? "fewer" : "more"} Characters`],
    [v[7] / 2, `${n(v[7])} ${v[7] > 0 ? "more" : "fewer"} attacks a game`], [-v[6] / 2.5, `${foe} with ${n(v[6])} ${v[6] < 0 ? "fewer" : "more"} cards in hand`],
  ].filter(p => Math.abs(p[0]) >= .02).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
  const good = parts.filter(p => p[0] > 0).slice(0, 2).map(p => p[1]), bad = parts.filter(p => p[0] < 0).slice(0, 1).map(p => p[1]);
  if (!good.length && !bad.length) return "No clear change in Life, Characters or attacks by turn 10.";
  return (good.length ? `By turn 10, each copy leaves you with ${good.join(" and ")}` : "By turn 10, no clear gain") + (bad.length ? `, but also ${bad.join("")}` : "") + ".";
}
let whose = "mine";
function reasons() {
  if (!result.worth?.mine) return "";
  const foe = LEADERS[result.matchups[matchup].opponent.leader], a = result.mine.cards, b = result.standard.cards;
  const rows = Object.entries(result.worth[whose]).map(([id, w]) => ({id, v: w[matchup]})).sort((x, y) => y.v[0] - x.v[0]), top = Math.max(.01, ...rows.map(r => Math.abs(r.v[0])));
  const tag = id => { const d = (a[id] || 0) - (b[id] || 0); return d ? ` <small class="lab-tag">${d > 0 ? "you added " + d : "you cut " + -d}</small>` : ""; };
  return `<div class="lab-card"><div class="lab-bar" style="margin:0 0 10px"><h3>What each card is worth against ${foe}, and why</h3><div class="lab-pick">${[["mine", result.name], ["standard", "Standard list"]].map(([k, t]) => `<button data-whose="${k}" aria-pressed="${whose === k}">${esc(t)}</button>`).join("")}</div></div>
    <p class="lab-sub">Win rate points you'd lose per copy if the card were blank. The second line of each reason is what changed in the games by turn 10, averaged over all games, including the ones where you never draw it. Gaps under about 0.4 points are noise. These use the quick players.</p>
    <div class="lab-scroll"><table class="lab-why"><tr><th>Card</th><th class="n">Per copy</th><th></th><th>Why</th></tr>${rows.map(({id, v}) => `<tr><td>${cardCell(id)}</td><td class="n">${pts(v[0])}</td><td><i style="width:${70 * Math.abs(v[0]) / top}px;background:var(${v[0] < 0 ? "--bad" : whose === "mine" ? "--mine" : "--std"})"></i></td><td>${WHY[id] ? esc(WHY[id]) : ""}${tag(id)}<span class="lab-sub">${esc(effect(v, foe))}</span></td></tr>`).join("")}</table></div></div>`;
}
function plan() {
  const m = result.matchups[matchup], a = m.mine.lines; if (!a) return "";
  const cell = r => r[0] < 30 ? "too few games" : pct(rate(r)), made = l => l[1][0] + l[2][0] ? pct(l[1][0] / (l[1][0] + l[2][0]), 0) : "-";
  return `<div class="lab-card"><h3>Your key plays against ${LEADERS[m.opponent.leader]}</h3><p class="lab-sub">How often the players make each play in games where it's possible, and how those games end. A play can go with winning because it's strong, or because the hand was already good, so read this as a hint.</p><div class="lab-scroll"><table class="lab-plan"><tr><th>Play</th><th class="n">Made</th><th class="n">Wins when made</th><th class="n">Wins when not</th><th class="n">Games</th></tr>${a.map(l => `<tr><td>${esc(l[0])}</td><td class="n">${made(l)}</td><td class="n">${cell(l[1])}</td><td class="n">${cell(l[2])}</td><td class="n">${(l[1][0] + l[2][0]).toLocaleString()}</td></tr>`).join("")}</table></div></div>`;
}

function swaps() {
  if (!result.swaps.length) return "";
  const list = [...result.swaps].sort((x, y) => y.perCopy[matchup] - x.perCopy[matchup]), best = list.slice(0, 6), rest = list.slice(-4).filter(x => !best.includes(x));
  return `<div class="lab-card"><h3>Which changes help or hurt</h3><p class="lab-sub">Each row takes one of your added cards out again for one you cut. Green means the standard card was better here, in win rate points per copy. These use quick players over ${result.swapGames.toLocaleString()} games a row, so treat gaps under about 0.5 as noise.</p>
    ${swapChart([...best, ...rest], matchup)}<details><summary>All ${list.length} changes, every matchup</summary><div class="lab-scroll"><table><tr><th>Cut</th><th>Add back</th>${result.matchups.map(m => `<th class="n">vs ${LEADERS[m.opponent.leader]}</th>`).join("")}</tr>${list.map(s => `<tr><td>${esc(label(s.out))} <small class="lab-sub">${s.out}</small></td><td>${esc(label(s.in))} <small class="lab-sub">${s.in}</small></td>${s.perCopy.map(v => `<td class="n">${pts(v)}</td>`).join("")}</tr>`).join("")}</table></div></details></div>`;
}

function flow() {
  const m = result.matchups[matchup], a = m.mine, b = m.standard, o = LEADERS[m.opponent.leader];
  const chart = (t, k, i, note) => `<div class="lab-card"><h3>${t}</h3><p class="lab-sub">${note}</p>${lineChart(a[k][i], b[k][i], t)}</div>`;
  return `${both()}<div class="lab-grid">${chart("Your Life", "life", 0, "Average after each turn, both players' turns counted")}${chart(o + "'s Life", "life", 1, "Lower is better for you")}${chart("Your hand", "hand", 0, "Cards in hand after each turn")}${chart("Your Characters", "board", 0, "Characters in play after each turn")}${chart(o + "'s hand", "hand", 1, "What they still have to defend with")}${chart(o + "'s Characters", "board", 1, "How much of their board survives")}</div>`;
}

function details() {
  const m = result.matchups[matchup], a = m.mine, b = m.standard, o = LEADERS[m.opponent.leader], share = (x, i) => pct(x.mulligans[i] / x.all[0], 0);
  const avg = x => x.length.won.reduce((s, n, t) => s + n * t, 0) / Math.max(1, x.length.won.reduce((s, n) => s + n, 0));
  const rows = [["Average game length, in turns", a.turns.toFixed(1), b.turns.toFixed(1)], ["Average turn you win on", avg(a).toFixed(1), avg(b).toFixed(1)], ["Your attacks per game", a.attacks[0].toFixed(1), b.attacks[0].toFixed(1)],
    ["Your attacks aimed at the Leader", pct(a.atLeader[0], 0), pct(b.atLeader[0], 0)], [`${o}'s attacks per game`, a.attacks[1].toFixed(1), b.attacks[1].toFixed(1)], [`${o}'s attacks aimed at your Leader`, pct(a.atLeader[1], 0), pct(b.atLeader[1], 0)],
    ["Hands you mulligan", share(a, 0), share(b, 0)], [`Hands ${o} mulligans`, share(a, 1), share(b, 1)], ["Games ended by an empty deck", a.deckedOut, b.deckedOut]];
  return `${result.matchups.length > MANY ? `<div class="lab-card"><h3>Win rate against ${o} by turn order</h3>${both()}${winChart(winRows(m, TURNS))}</div>` : ""}<div class="lab-card"><h3>When you win</h3><p class="lab-sub">Share of all games won on each turn.</p>${both()}${lengthChart(m)}</div>
    <div class="lab-card"><h3>Game details</h3><div class="lab-scroll"><table><tr><th></th><th class="n">${esc(result.name)}</th><th class="n">Standard list</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${r[1]}</td><td class="n">${r[2]}</td></tr>`).join("")}</table></div></div>`;
}

function cardTable() {
  const m = result.matchups[matchup], src = side === "std" ? m.standard : m.mine, deck = side === "std" ? result.standard.cards : side === "their" ? m.opponent.cards : result.mine.cards;
  const data = side === "their" ? src.theirCards : src.cards, base = side === "their" ? 1 - rate(src.all) : rate(src.all);
  const rows = Object.entries(data).map(([id, c]) => {
    const no = [src.all[0] - c.seen[0], (side === "their" ? src.all[0] - src.all[1] : src.all[1]) - c.seen[1]];
    return {id, copies: deck[id], delta: rate(c.seen) - rate(no), opening: rate(c.opening), plays: c.plays, counters: c.counters, played: rate(c.played), seen: c.seen[0]};
  });
  rows.sort((x, y) => sort.dir * ((isNaN(y[sort.key]) ? -9 : y[sort.key]) - (isNaN(x[sort.key]) ? -9 : x[sort.key])));
  const cols = [["copies", "Copies"], ["delta", "When drawn"], ["opening", "Win rate in opening hand"], ["played", "Win rate when played"], ["plays", "Played per game"], ["counters", "Used to counter"]];
  const pick = [["cards", result.name], ["std", "Standard list"], ["their", LEADERS[m.opponent.leader]]].map(([k, t]) => `<button data-side="${k}" aria-pressed="${side === k}">${esc(t)}</button>`).join("");
  return `<div class="lab-card"><div class="lab-bar" style="margin:0 0 10px"><h3>Every card</h3><div class="lab-pick">${pick}</div></div><p class="lab-sub">"When drawn" is how many points higher the win rate is in games where the card was drawn. Long games draw more cards, so use it to compare cards with each other, not as a card's exact worth. Overall win rate here: ${pct(base)}.</p>
    <div class="lab-scroll"><table><tr><th>Card</th>${cols.map(([k, t]) => `<th class="n" ${sort.key === k ? `aria-sort="${sort.dir > 0 ? "descending" : "ascending"}"` : ""}><button data-sort="${k}">${t}${sort.key === k ? (sort.dir > 0 ? " \u2193" : " \u2191") : ""}</button></th>`).join("")}</tr>
    ${rows.map(r => `<tr><td>${cardCell(r.id)}</td><td class="n">${r.copies}</td><td class="n">${isNaN(r.delta) ? "-" : pts(r.delta)}</td><td class="n">${pct(r.opening)}</td><td class="n">${pct(r.played)}</td><td class="n">${r.plays.toFixed(2)}</td><td class="n">${r.counters.toFixed(2)}</td></tr>`).join("")}</table></div></div>`;
}

function games() {
  const list = result.matchups[matchup].games; if (!list.length) return "";
  game = Math.min(game, list.length - 1);
  const log = list[game].text.split("\n").filter(Boolean).map(l => l.startsWith("---") || l.startsWith("***") ? `<b>${esc(l.replace(/^[-*]+ /, ""))}</b>` : `<div class="${l.startsWith("    ") ? "res" : "act"}">${esc(l.trim())}</div>`).join("");
  return `<div class="lab-card"><h3>Read a game</h3><p class="lab-sub">Full games from this run with your list. If the players do something you never would, or a card works wrong, the numbers above are worth less, so note it down.</p><div class="lab-pick">${list.map((g, i) => `<button data-game="${i}" aria-pressed="${i === game}">${g.won ? "Win" : "Loss"} going ${g.first ? "first" : "second"}, ${g.turns} turns</button>`).join("")}</div><div class="lab-log" tabindex="0">${log}</div></div>`;
}

function reality() {
  const ref = setup.reference.matchups[result.standard.leader] || {};
  const rows = result.matchups.filter(m => ref[m.opponent.leader]).flatMap(m => {
    const r = ref[m.opponent.leader], s = m.standard, n = LEADERS[m.opponent.leader], real = [[r.g, r.w], [r.gf, r.wf], [r.g - r.gf, r.w - r.wf]];
    return [["overall", s.all, real[0]], ["going first", s.first, real[1]], ["going second", s.second, real[2]]].map(([t, x, y]) => `<tr><td>vs ${n}, ${t}</td><td class="n">${pct(rate(x))}</td><td class="n">${pct(rate(y))}</td><td class="n">${pts(rate(x) - rate(y))}</td><td class="n">${y[0].toLocaleString()}</td></tr>`)
      .concat(`<tr><td>vs ${n}, turns per game</td><td class="n">${s.turns.toFixed(1)}</td><td class="n">${r.tn}</td><td class="n">${(s.turns - r.tn).toFixed(1).replace("-", "\u2212")}</td><td class="n"></td></tr>`);
  });
  if (!rows.length) return "";
  return `<div class="lab-card"><h3>How close is this to real games?</h3><p class="lab-sub">The standard list in the simulator against the same Leaders on OPlay ranked, 7 days to 30 December 2026. The players learned only from playing themselves and were never shown these numbers. OPlay covers every list people play, not only this one. Trust the comparison between your two lists more than any single win rate.</p><div class="lab-scroll"><table><tr><th>Standard list</th><th class="n">Simulated</th><th class="n">Real</th><th class="n">Gap</th><th class="n">Real games</th></tr>${rows.join("")}</table></div></div>`;
}

function render() {
  const pick = setup.results.length ? `<label>Result <select id="lab-result">${setup.results.map(r => `<option value="${r.id}" ${r.id === result?.id ? "selected" : ""}>${esc(r.name)} (${LEADERS[r.leader]}), ${new Date(r.when).toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"})}</option>`).join("")}</select></label>` : "";
  root.innerHTML = `<div class="lab-top"><div><h2>Sim Lab</h2><p class="lab-sub">Your decklist against the standard one, over thousands of simulated games.${canRun ? "" : " These are saved results: testing a new list needs the simulator on your own computer."}</p></div>${pick}${canRun ? `<button class="btn btn-primary" id="lab-new">Test a decklist</button>` : ""}</div><div id="lab-form" ${opened || !result ? "" : "hidden"}></div><div id="lab-body"></div>`;
  if (canRun) form();
  body();
}
function body() {
  const box = document.getElementById("lab-body"); if (!box) return;
  if (!result) { box.innerHTML = ""; return; }
  matchup = Math.min(matchup, result.matchups.length - 1);
  box.innerHTML = `<p class="lab-sub" style="margin-bottom:10px">${esc(result.name)}, ${LEADERS[result.mine.leader]}. ${result.gamesEach.toLocaleString()} games per list and matchup, ${result.player === "search" ? "careful" : "quick"} players.</p>${tiles()}${changes()}${winRates()}
    <div class="lab-bar"><h2>Matchup details</h2><div class="lab-pick">${result.matchups.map((m, i) => `<button data-matchup="${i}" aria-pressed="${i === matchup}">vs ${LEADERS[m.opponent.leader]}</button>`).join("")}</div></div>${reasons()}${swaps()}${plan()}${flow()}${details()}${cardTable()}${games()}${reality()}`;
}
function form() {
  const box = document.getElementById("lab-form");
  box.innerHTML = `<div class="lab-card"><h3>Test a decklist</h3><p class="lab-sub">Works for these Leaders so far: ${Object.values(LEADERS).join(", ")}. If a card isn't in the simulator yet, you'll be told which one.</p>
    <div class="lab-grid" style="margin:0"><div><label for="lab-mine">Your list</label><textarea id="lab-mine" rows="9" maxlength="8000" placeholder="1xOP13-001&#10;4xOP01-016"></textarea></div><div><label for="lab-std">Compare with (leave empty for the standard list)</label><textarea id="lab-std" rows="9" maxlength="8000"></textarea></div></div>
    <div class="lab-row"><label style="flex:1 1 220px"><span style="white-space:nowrap">Name</span><input type="text" id="lab-name" maxlength="60" placeholder="Your list"></label></div>
    <div class="lab-row"><span class="lab-sub">Opponents</span>${Object.entries(LEADERS).map(([id, n]) => `<label><input type="checkbox" name="lab-opp" value="${id}" checked>${n}</label>`).join("")}</div>
    <div class="lab-row"><label>Players <select id="lab-player"><option value="quick">Quick: 5,000 games each, weaker play</option><option value="200">Careful: 200 games each</option><option value="1000">Careful: 1,000 games each</option></select></label><button class="btn btn-primary" id="lab-run">Run</button><button class="btn btn-ghost" id="lab-close" ${result ? "" : "hidden"}>Close</button></div><div id="lab-status" aria-live="polite"></div></div>`;
}

/* ---------- running ---------- */

async function api(path, options) {
  const r = await fetch("static/sim/" + path + ".json", options), j = await r.json().catch(() => ({}));
  if (r.status === 404 && path === "setup") throw new Error("the site's server was started before this page existed. Restart it, then reload.");
  if (!r.ok) throw new Error(typeof j.detail === "string" ? j.detail : "Something in the form isn't valid."); return j;
}
const status = html => { const s = document.getElementById("lab-status"); if (s) s.innerHTML = html; };
async function poll() {
  clearTimeout(timer); let j;
  try { j = await api("job"); } catch { status(`<p class="lab-error">The local server isn't answering. Trying again.</p>`); timer = setTimeout(poll, 3000); return; }
  const run = document.getElementById("lab-run"); if (run) run.disabled = j.state === "running";
  if (j.state === "running") {
    document.getElementById("lab-form").hidden = false; opened = true;
    const f = j.total ? j.done / j.total : 0, count = j.stage === "Playing games" ? `: ${j.done.toLocaleString()} of ${j.total.toLocaleString()}` : j.stage.startsWith("Learning") ? " (the first time, about 40 seconds per opponent)" : "";
    status(`<div class="lab-meter"><i style="width:${100 * f}%"></i></div><div class="lab-row" style="margin:0"><span>${esc(j.stage)}${count}</span><button class="btn btn-ghost" id="lab-stop">Stop</button></div>`);
    timer = setTimeout(poll, 1000);
  } else if (j.state === "done" && poll.active) { poll.active = false; opened = false; setup = await api("setup"); await show(j.result); }
  else if (j.state === "failed" && poll.active) { poll.active = false; status(`<p class="lab-error">${esc(j.error)}</p>`); }
  else if (poll.active) { poll.active = false; status("<p class='lab-sub'>Stopped.</p>"); }
}
async function start() {
  const v = document.getElementById("lab-player").value, val = id => document.getElementById(id).value;
  status("");
  try {
    await api("run", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({mine: val("lab-mine"), standard: val("lab-std"), name: val("lab-name"), games: v === "quick" ? 5000 : +v, careful: v !== "quick", opponents: [...document.querySelectorAll("[name=lab-opp]:checked")].map(x => x.value)})});
    poll.active = true; poll();
  } catch (e) { status(`<p class="lab-error">${esc(e.message)}</p>`); }
}
async function show(id) { result = {...await api("results/" + id), id}; game = 0; render(); }

root.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "lab-new" || b.id === "lab-close") { opened = b.id === "lab-new"; document.getElementById("lab-form").hidden = !opened; if (opened) document.getElementById("lab-mine").focus(); }
  else if (b.id === "lab-run") start();
  else if (b.id === "lab-stop") api("stop", {method: "POST"});
  else if (b.dataset.matchup) { matchup = +b.dataset.matchup; game = 0; body(); }
  else if (b.dataset.whose) { whose = b.dataset.whose; body(); }
  else if (b.dataset.side) { side = b.dataset.side; body(); }
  else if (b.dataset.sort) { sort = {key: b.dataset.sort, dir: sort.key === b.dataset.sort ? -sort.dir : 1}; body(); }
  else if (b.dataset.game) { game = +b.dataset.game; body(); }
});
root.addEventListener("change", e => { if (e.target.id === "lab-result") show(e.target.value); });
const bubble = document.createElement("div"); bubble.id = "lab-tip"; bubble.hidden = true; document.body.append(bubble);
root.addEventListener("pointermove", e => {
  const t = e.target.closest("[data-tip]"); bubble.hidden = !t; if (!t) return;
  bubble.textContent = t.dataset.tip; bubble.style.left = Math.min(e.clientX + 14, innerWidth - bubble.offsetWidth - 8) + "px"; bubble.style.top = Math.max(8, e.clientY - bubble.offsetHeight - 12) + "px";
});
root.addEventListener("pointerleave", () => { bubble.hidden = true; });

async function open() {
  if (setup) return;
  root.innerHTML = "<p class='lab-sub'>Loading results...</p>";
  try {
    const [s, c] = await Promise.all([api("setup"), fetch("static/catalog.json?v=6d36b83e19e1").then(r => r.json())]);
    setup = s; cards = Object.fromEntries(c.cards.map(x => [x.id, x]));
    if (s.results.length) await show(s.results[0].id); else render();
    if (canRun) { poll.active = true; poll(); }
  } catch (e) { setup = null; root.innerHTML = `<p class="lab-error">The Sim Lab didn't load: ${esc(e.message)}</p>`; }
}
new MutationObserver(() => root.classList.contains("active") && open()).observe(root, {attributes: true, attributeFilter: ["class"]});
if (root.classList.contains("active")) open();
})();
