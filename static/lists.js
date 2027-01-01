"use strict";
/* Lists: every decklist in full, with card images, and what changed between two of them. */
(() => {
const root = document.getElementById("lists-view");
const SEARCHERS = new Set(["EB02-017", "EB04-002", "EB05-050", "OP01-016", "OP09-056", "OP09-057", "OP12-071", "OP13-113", "OP14-013", "OP14-019", "OP14-087", "OP14-099", "OP15-118", "OP17-080", "OP17-089", "OP18-038", "OP18-061", "OP18-084", "OP18-095", "ST31-005"]);
let lists, cards, now = "luffy-best", other = "luffy-12";

const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const art = id => { let url = cards[id]?.image_url || "";  return url; };
const find = id => lists.find(x => x.id === id);
const order = (a, b) => (cards[a]?.cost ?? 0) - (cards[b]?.cost ?? 0) || a.localeCompare(b);
const total = (l, f) => Object.entries(l.cards).reduce((s, [id, n]) => s + (f(id) ? n : 0), 0);
const type = id => cards[id]?.card_type || "Character";

function card(id, n, d, gone) {
  const c = cards[id] || {}, change = d ? `<span class="lists-change ${d > 0 ? "up" : "down"}">${d > 0 ? "+" + d : "\u2212" + -d}</span>` : "";
  return `<figure class="${gone ? "gone" : ""}"><a href="${art(id)}" target="_blank" rel="noopener" title="Open the full image"><img loading="lazy" src="${art(id)}" alt="${esc(c.name || id)}"></a>${gone ? "" : `<b class="lists-n">${n}</b>`}${change}<figcaption>${c.cost != null ? c.cost + "c " : ""}${esc(c.name || id)}<small>${id}</small></figcaption></figure>`;
}
function render() {
  const l = find(now), rivals = lists.filter(x => x.leader === l.leader && x.id !== now), vs = rivals.find(x => x.id === other) || null;
  const ids = Object.keys(l.cards).sort(order), diff = id => vs ? l.cards[id] - (vs.cards[id] || 0) : 0;
  const cost = ids.reduce((s, id) => s + (cards[id]?.cost || 0) * l.cards[id], 0) / 50;
  const facts = [[total(l, id => SEARCHERS.has(id)), "search cards"], [total(l, id => cards[id]?.counter >= 2000), "with a 2000 Counter"], [total(l, id => type(id) === "Character"), "Characters"], [cost.toFixed(1), "average cost"]];
  const group = t => { const g = ids.filter(id => type(id) === t); return g.length ? `<h3>${t}s <small>${g.reduce((s, id) => s + l.cards[id], 0)}</small></h3><div class="lists-grid">${g.map(id => card(id, l.cards[id], diff(id))).join("")}</div>` : ""; };
  const gone = vs ? Object.keys(vs.cards).filter(id => !l.cards[id]).sort(order) : [];
  root.innerHTML = `<div class="lists-top"><h2>Lists</h2><p>Every list in full. The number on a card is how many copies the list runs.</p></div>
    <div class="lab-pick" role="group" aria-label="Choose a list">${lists.map(x => `<button data-list="${x.id}" aria-pressed="${x.id === now}">${esc(x.title)}</button>`).join("")}</div>
    <div class="lists-head"><img src="${art(l.leader)}" alt="${esc(cards[l.leader]?.name || l.leader)}, Leader"><div><h2>${esc(l.title)}</h2><p>${esc(l.source)}</p>
      <dl>${facts.map(([v, t]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <div class="lists-tools">${rivals.length ? `<label>Show changes from <select id="lists-vs"><option value="">nothing</option>${rivals.map(x => `<option value="${x.id}" ${x === vs ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>` : ""}<button class="btn btn-ghost" id="lists-copy">Copy list</button>${l.id === "luffy-best" ? `<button class="btn btn-ghost" data-jump="lists-matchups">Matchup notes</button><button class="btn btn-ghost" data-jump="lists-why">Why these cards?</button>` : ""}</div></div></div>
    ${["Character", "Event", "Stage"].map(group).join("")}
    ${gone.length ? `<h3>In ${esc(vs.title)} but not here</h3><div class="lists-grid">${gone.map(id => card(id, 0, -vs.cards[id], true)).join("")}</div>` : ""}
    ${l.id === "luffy-best" ? matchups(Object.keys(MATCHUPS)) + NOTES : MATCHUPS[l.id] ? matchups([l.id]) : ""}`;
}
// Each choice was played out both ways from the same positions: option, win rate, option, win rate,
// and how far luck could move the gap, in points.
const MATCHUPS = {
  buggy: {
    title: "Against Buggy",
    tips: ["Play Robin first of your 4-drops. She clearly beat 4c Luffy, and probably edges out Usopp.", "Keep swinging. Leaving your Characters home before their 9 to 10 DON!! turn cost 13 points.", "Swing with your Leader instead of holding it back for Zoro & Sogeking. Defending cost about 20 points at any Life total."],
    tests: [["Robin", 64.2, "Usopp", 58.4, 5.8], ["Robin", 62.0, "4c Luffy", 54.7, 5.8], ["Usopp", 55.3, "4c Luffy", 50.7, 5.8], ["Hold Characters before their 7\u20138 DON!! turn", 58.4, "Swing as usual", 59.6, 4.6], ["Hold Characters before their 9\u201310 DON!! turn", 45.8, "Swing as usual", 58.9, 4.5], ["Defend with Zoro & Sogeking, 0\u20132 Life", 28.6, "Leader can swing", 47.8, 6.7], ["Defend with Zoro & Sogeking, 3+ Life", 31.6, "Leader can swing", 53.2, 11.5], ["Attack Characters first", 51.8, "Attack only the Leader", 55.5, 4.5], ["7c Zoro", 53.0, "6c Franky", 59.7, 8.3]],
  },
  franky: {
    title: "Against Franky",
    tips: ["Robin and Usopp are equally good here, so play whichever your hand needs least later. Usopp beat 4c Luffy.", "This is the matchup for Zoro & Sogeking's defence, but only at 2 Life or less, where it did as well as swinging. Never using it cost 7 points over 600 whole games. At 3 Life or more, swing with your Leader.", "Keep swinging. Holding back before their 9 to 10 DON!! turn cost 14 points.", "With both in hand at 7 DON!!, play 6c Franky before 7c Zoro."],
    tests: [["Robin", 62.9, "Usopp", 62.2, 5.6], ["Robin", 60.7, "4c Luffy", 56.2, 5.8], ["Usopp", 63.8, "4c Luffy", 56.9, 6.0], ["Hold Characters before their 7\u20138 DON!! turn", 59.0, "Swing as usual", 63.2, 4.4], ["Hold Characters before their 9\u201310 DON!! turn", 52.6, "Swing as usual", 66.7, 5.4], ["Defend with Zoro & Sogeking, 0\u20132 Life", 55.4, "Leader can swing", 52.2, 7.1], ["Defend with Zoro & Sogeking, 3+ Life", 61.3, "Leader can swing", 76.8, 9.0], ["Attack Characters first", 55.9, "Attack only the Leader", 60.3, 5.5], ["7c Zoro", 54.8, "6c Franky", 63.8, 7.5]],
  },
  rocks: {
    title: "Against Rocks",
    tips: ["Robin is the 4-drop that matters most here: 12 points better than Usopp and 20 better than 4c Luffy.", "Take out rested Characters before you go for the Leader. This is the only one of the eleven matchups where that clearly won more.", "Holding swings for the Shiki turn didn't help. He can attack rested Characters the turn he lands, and staying home did save some, but even with Shiki already in their hand it won no more games.", "Never hold back before the Xebec turn (10 DON!!). With Xebec in their hand it cost 19 points.", "With both in hand at 7 DON!!, play 6c Franky before 7c Zoro."],
    tests: [["Robin", 64.7, "Usopp", 52.9, 6.0], ["Robin", 61.8, "4c Luffy", 42.2, 6.0], ["Usopp", 46.0, "4c Luffy", 32.4, 6.1], ["Attack Characters first", 55.8, "Attack only the Leader", 50.2, 5.3], ["Hold Characters before their 7\u20138 DON!! turn", 53.4, "Swing as usual", 53.4, 4.6], ["The same, with Shiki in their hand", 54.7, "Swing as usual", 58.7, 4.3], ["Hold Characters before their 9\u201310 DON!! turn", 42.0, "Swing as usual", 52.0, 5.0], ["The same, with Xebec in their hand", 44.0, "Swing as usual", 63.0, 4.4], ["Defend with Zoro & Sogeking, 0\u20132 Life", 33.9, "Leader can swing", 48.6, 6.6], ["Defend with Zoro & Sogeking, 3+ Life", 31.5, "Leader can swing", 49.3, 12.8], ["7c Zoro", 49.1, "6c Franky", 57.9, 8.3]],
  },
  prluffy: {
    title: "Against ST10 Luffy",
    tips: ["Play Usopp before Robin when you hold both. He won 18 points more, the clearest result here.", "Keep swinging. Holding Characters back never won more."],
    tests: [["Robin", 36.5, "Usopp", 54.0, 10.1], ["Hold Characters before their 7\u20138 DON!! turn", 47.3, "Swing as usual", 47.0, 4.2], ["Hold Characters before their 9\u201310 DON!! turn", 39.5, "Swing as usual", 45.7, 6.7], ["Attack Characters first", 42.0, "Attack only the Leader", 43.5, 5.4], ["7c Zoro", 37.6, "6c Franky", 41.1, 7.9]],
  },
  law: {
    title: "Against Law",
    tips: ["Keep swinging before their 9 to 10 DON!! turn. Holding back cost 19 points.", "With both in hand at 7 DON!!, play 6c Franky before 7c Zoro. He won 11 points more.", "Hitting Characters or the Leader came out level, so remove whatever threatens you most."],
    tests: [["Robin", 54.4, "Usopp", 59.9, 9.0], ["Hold Characters before their 7\u20138 DON!! turn", 57.6, "Swing as usual", 62.2, 5.1], ["Hold Characters before their 9\u201310 DON!! turn", 34.8, "Swing as usual", 53.6, 5.3], ["Attack Characters first", 51.4, "Attack only the Leader", 49.9, 5.5], ["7c Zoro", 39.7, "6c Franky", 51.1, 8.6]],
  },
  spandam: {
    title: "Against Spandam",
    tips: ["With both in hand at 7 DON!!, play 6c Franky before 7c Zoro. He won 7 points more.", "Nothing else tested made a clear difference. The simulated Spandam is stronger than the real one, so trust these numbers less."],
    tests: [["Robin", 15.9, "Usopp", 18.5, 6.8], ["Hold Characters before their 7\u20138 DON!! turn", 18.9, "Swing as usual", 17.8, 3.9], ["Hold Characters before their 9\u201310 DON!! turn", 16.1, "Swing as usual", 19.2, 4.3], ["Attack Characters first", 18.7, "Attack only the Leader", 18.7, 4.3], ["7c Zoro", 8.5, "6c Franky", 15.9, 5.5]],
  },
  croc: {
    title: "Against Crocodile",
    tips: ["Keep swinging before their 9 to 10 DON!! turn. Holding back cost 14 points.", "Go for the Leader. Hitting Characters first won 7 points less."],
    tests: [["Robin", 31.7, "Usopp", 37.3, 10.2], ["Hold Characters before their 7\u20138 DON!! turn", 41.7, "Swing as usual", 45.9, 5.1], ["Hold Characters before their 9\u201310 DON!! turn", 32.6, "Swing as usual", 46.9, 5.0], ["Attack Characters first", 35.5, "Attack only the Leader", 42.2, 5.4], ["7c Zoro", 39.6, "6c Franky", 40.8, 7.1]],
  },
  sabo: {
    title: "Against Sabo",
    tips: ["Keep swinging before their 9 to 10 DON!! turn. Holding back cost 10 points.", "Robin or Usopp, and Characters or the Leader, were too close to call. The simulated Sabo is stronger than the real one, so trust these numbers less."],
    tests: [["Robin", 37.1, "Usopp", 34.3, 8.4], ["Hold Characters before their 7\u20138 DON!! turn", 36.1, "Swing as usual", 38.1, 5.2], ["Hold Characters before their 9\u201310 DON!! turn", 27.2, "Swing as usual", 37.6, 4.7], ["Attack Characters first", 38.5, "Attack only the Leader", 35.8, 5.4], ["7c Zoro", 37.6, "6c Franky", 37.0, 8.9]],
  },
  enel: {
    title: "Against Enel",
    tips: ["With both in hand at 7 DON!!, play 6c Franky before 7c Zoro. He won 5 points more.", "Robin or Usopp, and Characters or the Leader, were too close to call. The simulated Enel is weaker than the real one, so trust these numbers less."],
    tests: [["Robin", 87.8, "Usopp", 91.0, 4.6], ["Attack Characters first", 86.0, "Attack only the Leader", 86.1, 2.9], ["7c Zoro", 80.6, "6c Franky", 85.9, 4.7]],
  },
  gunko: {
    title: "Against Saint Gunko",
    tips: ["Go for the Leader. Hitting Characters first won 6 points less, and her Killingham, Sommers and Shamrock can come straight back from the trash.", "Keep swinging before their 9 to 10 DON!! turn. Holding back cost 4 points."],
    tests: [["Robin", 77.5, "Usopp", 75.1, 5.6], ["Hold Characters before their 7\u20138 DON!! turn", 78.4, "Swing as usual", 79.1, 3.0], ["Hold Characters before their 9\u201310 DON!! turn", 74.5, "Swing as usual", 78.9, 3.6], ["Attack Characters first", 72.6, "Attack only the Leader", 78.8, 3.2], ["7c Zoro", 73.3, "6c Franky", 75.8, 5.6]],
  },
  robin: {
    title: "Against Nico Robin",
    tips: ["Go for the Leader. Hitting Characters first won 5 points less. Once per turn, her Leader gains a Life when you K.O. a Wisdom Character without Blocker.", "Keep swinging before their 9 to 10 DON!! turn. Holding back cost 6 points."],
    tests: [["Robin", 75.9, "Usopp", 73.7, 5.8], ["Hold Characters before their 7\u20138 DON!! turn", 73.4, "Swing as usual", 71.9, 3.6], ["Hold Characters before their 9\u201310 DON!! turn", 66.0, "Swing as usual", 72.1, 3.6], ["Attack Characters first", 64.6, "Attack only the Leader", 69.9, 3.9], ["7c Zoro", 67.7, "6c Franky", 69.2, 5.8]],
  },
};
const verdict = (a, x, b, y, luck) => Math.abs(x - y) <= luck + .05 ? "Too close to call" : `${x > y ? a : b} by ${Math.abs(x - y).toFixed(0)}`;
const matchups = ids => `<section class="lists-notes" id="lists-matchups"><h3>Red/Green Luffy matchup notes</h3>
  <p>The simulator stopped games at each choice below, played both options out from the same position and compared wins. Each row covers 73 to 800 positions. A gap that luck alone could explain is marked too close to call.</p>
  ${ids.map(id => { const m = MATCHUPS[id]; return `<h4>${m.title}</h4><ul>${m.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
    <details><summary>The numbers</summary><div class="lab-scroll"><table><tr><th>Option A</th><th>Won</th><th>Option B</th><th>Won</th><th>Better</th></tr>${m.tests.map(t => `<tr><td>${esc(t[0])}</td><td>${t[1].toFixed(1)}%</td><td>${esc(t[2])}</td><td>${t[3].toFixed(1)}%</td><td>${esc(verdict(...t))}</td></tr>`).join("")}</table></div></details>`; }).join("")}
  <p>The simulated opponents send most attacks at your Leader. Someone who hunts your Characters makes holding back and Blockers worth more than these numbers show. "Hold" means every Character stayed home, so keeping back one key Character wasn't tested.</p></section>`;
const NOTES = `<section class="lists-notes" id="lists-why"><h3>Why these cards?</h3>
  <p>Win rates over 1,000 simulated games per list and opponent, each list played by its own trained player. Luck alone moves each one by about 3 points, and the average by about 1.</p>
  <div class="lab-scroll"><table><tr><th></th><th>Best list</th><th>12 searchers</th><th>Standard</th><th>Your list</th></tr><tr><td>vs Buggy</td><td>58.7%</td><td>54.4%</td><td>49.2%</td><td>40.0%</td></tr><tr><td>vs Rocks</td><td>54.9%</td><td>51.8%</td><td>45.0%</td><td>41.7%</td></tr><tr><td>vs Franky</td><td>62.5%</td><td>63.4%</td><td>45.1%</td><td>50.1%</td></tr><tr><td>vs ST10 Luffy</td><td>43.5%</td><td>42.8%</td><td>38.4%</td><td>38.4%</td></tr><tr><td>vs Law</td><td>58.2%</td><td>57.3%</td><td>45.6%</td><td>43.5%</td></tr><tr><td>vs Spandam</td><td>18.0%</td><td>18.8%</td><td>12.7%</td><td>19.4%</td></tr><tr><td>vs Crocodile</td><td>39.3%</td><td>40.7%</td><td>33.9%</td><td>30.6%</td></tr><tr><td>vs Sabo</td><td>38.6%</td><td>36.2%</td><td>29.8%</td><td>17.6%</td></tr><tr><td>vs Enel</td><td>88.4%</td><td>89.4%</td><td>83.7%</td><td>86.3%</td></tr><tr><td>vs Saint Gunko</td><td>74.4%</td><td>75.0%</td><td>66.5%</td><td>70.7%</td></tr><tr><td>vs Nico Robin</td><td>72.6%</td><td>70.7%</td><td>60.0%</td><td>58.1%</td></tr><tr><td>Average</td><td>55.4%</td><td>54.6%</td><td>46.4%</td><td>45.1%</td></tr></table></div>
  <p>Spandam and Sabo are stronger in the simulator than in real games: ranked players win about 31% and 47% against them with Red/Green Luffy. Enel is the opposite: the real figure is about 64%, and the standard list wins 84% here. Use those three rows to compare lists, not as your real chances. Saint Gunko (61%) and Nico Robin (66%) land within 6 points of the standard list.</p>
  <h4>10 or 12 searchers</h4>
  <p>If you mulligan every hand without a searcher, you open with one 90% of the time with 10, 94% with 12 and 96% with 13. The 12 searchers list drops both 4c Luffy and 1 Zoro &amp; Sogeking for 2 more 1c Nami and a 4th 6c Franky. It averaged 1 point less here, mostly from losing about 4 points against Buggy. Against the other ten the two lists are too close to call, so playing 12 for consistency is a fair choice.</p>
  <h4>How much 4c Luffy does</h4>
  <p>He only takes a DON!! if he lands while your opponent has 7 or less, so 2 copies often arrive too late. This is how often he was played in time, over 150 games each with 2 copies.</p>
  <div class="lab-scroll"><table><tr><th>Buggy</th><th>Law</th><th>Spandam</th><th>Rocks</th><th>Franky</th><th>Crocodile</th><th>Enel</th><th>Nico Robin</th><th>ST10 Luffy</th><th>Sabo</th><th>Saint Gunko</th></tr><tr><td>19%</td><td>17%</td><td>13%</td><td>7%</td><td>5%</td><td>5%</td><td>5%</td><td>5%</td><td>4%</td><td>3%</td><td>1%</td></tr></table></div>
  <p>Even in his best matchups, Buggy and Law, he was in time in fewer than 1 game in 5. Against most of the others it was about 1 in 20. Lists without him have still lost about 4 points to Buggy each time.</p>
  <h4>4c Nami</h4>
  <p>The simulated player keeps her as a 1000 Counter and plays her in only 3% to 15% of games. Playing her as soon as possible won 36% from 974 positions, against 45% for waiting, and she was no better in any of the first eight matchups. The simulated opponents mostly attack your Leader, so a Blocker that rests two Characters may be worth more in real games. Cutting her from 3 copies to 1 made no clear difference.</p>
  <h4>Changes that were tested</h4>
  <p>These are from 28 December, against Buggy, Franky and Rocks only. 30 changes to this list were tried and none beat it. The closest four replace the 2 4c Luffy, and played 5,000 more games per opponent on fresh shuffles. Luck moves the average by about 1.1 points and a single matchup by about 1.9.</p>
  <div class="lab-scroll"><table><tr><th>In place of 2 4c Luffy</th><th>Buggy</th><th>Franky</th><th>Rocks</th><th>Average</th></tr><tr><td>This list, unchanged</td><td>59.6%</td><td>64.0%</td><td>52.6%</td><td>58.7%</td></tr><tr><td>2 Brook</td><td>55.9%</td><td>65.4%</td><td>54.4%</td><td>58.6%</td></tr><tr><td>1 6c Franky, 1 new 7c Luffy</td><td>54.7%</td><td>63.5%</td><td>55.8%</td><td>58.0%</td></tr><tr><td>1 6c Franky, 1 4c Nami</td><td>54.3%</td><td>64.8%</td><td>54.3%</td><td>57.8%</td></tr><tr><td>2 9c Luffy</td><td>54.2%</td><td>61.0%</td><td>53.1%</td><td>56.1%</td></tr></table></div>
  <h4>4c Luffy is the swap slot</h4>
  <p>Every version without him lost 4 to 5 points against Buggy. If you expect mostly Rocks, 1 6c Franky and 1 new 7c Luffy (ST37-007) gained 3 points there.</p>
  <h4>7c Zoro over 9c Luffy</h4>
  <p>He comes down two DON!! sooner and gives your Leader +2000 through their next turn without costing its attack. All 4 Zoro were played in 65% to 79% of games. Swapping 2 of them for 9c Luffy cost about 4 points, and swapping all 4 cost about 12 (800 games per opponent). Those 4 copies of 9c Luffy were played in only 24% to 35% of games, because most games end in round 6 or 7.</p>
  <p>The simulated opponents mostly attack your Leader, so a protected board is worth less here than in real games, and all 25 tournament lists checked run 9c Luffy.</p>
  <h4>How it closes without a finisher</h4>
  <p>It wins with a wide board. The winning turn averages 3 attacks with 4 or 5 Characters already out, against an opponent at 0 or 1 Life in 71% of wins against Buggy, 95% against Franky and 82% against Rocks. The last hit came mostly from 7c Zoro, 5c Sanji and 6c Franky. It doesn't fade either: it won 73% of the games against Buggy that ended in round 7, and 56% of those that ended in round 6.</p>
  <p>Brook is a fair choice if you want a closer: rest a Blocker, swing, trash him and swing again. 2 copies came out level overall.</p>
  <h4>Zoro &amp; Sogeking</h4>
  <p>They're here as a 6000 body that gives back 2 DON!!. Holding your Leader back for their defence gives up its attack, and the players did it on 25% of the turns they could against Franky, 6% against Rocks and 1% against Buggy.</p>
</section>`;

root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.list) { now = b.dataset.list; render(); root.querySelector(`[data-list="${now}"]`).focus({preventScroll: true}); }
  else if (b.dataset.jump) document.getElementById(b.dataset.jump).scrollIntoView();
  else if (b.id === "lists-copy") {
    const l = find(now), text = [`1x${l.leader}`, ...Object.keys(l.cards).sort(order).map(id => `${l.cards[id]}x${id}`)].join("\n");
    try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy"; }
    setTimeout(() => { b.textContent = "Copy list"; }, 1500);
  }
});
root.addEventListener("change", e => { if (e.target.id === "lists-vs") { other = e.target.value; render(); } });

async function open() {
  if (lists) return;
  root.innerHTML = "<p>Loading lists...</p>";
  try {
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status === 404 ? "the site's server was started before this page existed. Restart it, then reload." : "the server returned an error."); return r.json(); };
    const [l, c] = await Promise.all([get("static/sim/lists.json"), get("static/catalog.json?v=6d36b83e19e1")]);
    cards = Object.fromEntries(c.cards.map(x => [x.id, x])); lists = l; render();
  } catch (e) { lists = null; root.innerHTML = `<p>The lists didn't load: ${esc(e.message)}</p>`; }
}
new MutationObserver(() => root.classList.contains("active") && open()).observe(root, {attributes: true, attributeFilter: ["class"]});
if (root.classList.contains("active")) open();
})();
