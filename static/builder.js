"use strict";

// Resolve imports against the public catalog without sending the list anywhere.
function readList(text) {
  if (/^https?:/i.test(text)) text = decodeShare(text);
  const counts = new Map();
  for (const line of text.split(/\r?\n/)) {
    const body = line.trim().replace(/^leader\b[:\s]*/i, "");
    if (!body || /^(#|total\b)/i.test(body)) continue;
    const prefix = body.match(/^(\d+)\s*[x×*]?\s*/i);
    const suffix = body.match(/\s+[x×*]\s*(\d+)$/i);
    const n = Number(prefix?.[1] ?? suffix?.[1] ?? 1);
    const id = body.slice(prefix?.[0].length ?? 0).match(/^[A-Z]{1,4}\d{0,2}-\d{2,3}(?!\d)/i);
    let key = id && base(id[0]);
    if (!key) {
      const name = clean(body.slice(prefix?.[0].length ?? 0, suffix?.index));
      const matches = [...catalog.values()].filter(c => clean(c.name) === name);
      if (matches.length !== 1) throw Error(`Use an exact card ID for ${line}.`);
      key = matches[0].id;
    }
    if (!n) throw Error(`Check the count for ${line}.`);
    counts.set(key, (counts.get(key) || 0) + n);
  }
  return { cards: Array.from(counts, ([id, count]) => ({ id, count })), unmatched: [] };
}

"use strict";
const catalog = new Map(),
  colors = new Set();
const storageKey = "gln-builder-v1";
let side = "me",
  live = openTracker,
  limit = 40;
function blank(leader = null) {
  const life = catalog.get(leader)?.life ?? 4;
  return {
    leader,
    counts: {},
    seen: {},
    zones: { deck: 45 - life, hand: 5, life },
    notes: "",
  };
}
function restore() {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) return saved;
  const old = JSON.parse(localStorage.getItem("gln-tracker-v1"));
  const decks = { me: blank(), opp: blank() };
  for (const key of Object.keys(decks)) {
    const prev = old?.[key];
    if (!prev) continue;
    const d = decks[key];
    d.zones = prev.zones;
    d.leader = prev.list?.leader?.id;
    for (const c of prev.list?.cards || []) d.counts[base(c.id)] = c.count;
    for (const c of Object.values(prev.cards)) d.seen[base(c.id)] = c.seen;
  }
  return decks;
}
const decks = restore();
function base(id) {
  return id.split("_")[0].toUpperCase();
}
function current() {
  return decks[side];
}
function total() {
  return Object.values(current().counts).reduce((a, b) => a + b, 0);
}
function isLeader(c) {
  return c.card_type === "Leader";
}
function count(c) {
  const d = current();
  return isLeader(c)
    ? Number(d.leader === c.id)
    : (live ? d.seen : d.counts)[c.id] || 0;
}
function copyLimit(c) {
  return c.effect_text?.includes("any number of this card in your deck")
    ? 50
    : 4;
}
function cap(c) {
  return isLeader(c)
    ? 1
    : live
      ? current().counts[c.id] || 4
      : Math.min(copyLimit(c), 50 - total() + count(c));
}
function save() {
  localStorage.setItem(storageKey, JSON.stringify(decks));
  renderDeck();
  refreshSteps();
}
function button(label, fn, cls = "") {
  const b = el("button", cls, label);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function pic(c, src = c.image_url) {
  const img = el("img");
  img.alt = c.name + " " + c.id;
  img.loading = "lazy";
  if (!src) return img;
  
  img.src = src;
  return img;
}
function inspect(c) {
  const box = $("preview");
  const image = pic(c);
  image.loading = "eager";
  const info = el("div");
  const close = button("Close", () => box.close());
  info.append(
    el("small", "", `${c.id} · ${c.rarity} · ${c.color} ${c.card_type}`),
    el("h2", "", c.name),
    el("p", "", [c.sub_types, c.attribute].filter(Boolean).join(" · ")),
    el("p", "", c.effect_text || "No effect text."),
  );
  if (c.arts?.length > 1) {
    const select = el("select");
    select.setAttribute("aria-label", "Printing");
    c.arts.forEach((url, i) =>
      select.add(
        new Option(
          `Artwork ${i + 1} of ${c.arts.length}`,
          url,
          false,
          url === c.image_url,
        ),
      ),
    );
    select.onchange = () => box.firstChild.replaceWith(pic(c, select.value));
    info.append(select);
  }
  info.append(close);
  box.replaceChildren(image, info);
  box.showModal();
}
function lookupCard(id) {
  activateTab("builder-view");
  $("filters").reset();
  $("query").value = base(id);
  browse();
}
function change(c, n) {
  const d = current();
  if (isLeader(c)) {
    d.leader = n ? c.id : null;
    if (n && $("category").value === "Leader") $("category").value = "";
    if (!live) d.zones = blank(d.leader).zones;
    save();
    browse();
    return;
  }
  const values = live ? d.seen : d.counts;
  if (n) values[c.id] = n;
  else delete values[c.id];
  if (!live && d.seen[c.id] > n) d.seen[c.id] = n;
  save();
}
function step(c) {
  const line = el("div", "step");
  line.dataset.id = c.id;
  const minus = button("−", () => change(c, count(c) - 1)),
    plus = button("+", () => change(c, count(c) + 1));
  minus.setAttribute("aria-label", "Remove " + c.name);
  plus.setAttribute("aria-label", "Add " + c.name);
  line.append(minus, el("b"), plus);
  return line;
}
function refreshSteps() {
  for (const line of document.querySelectorAll(".step")) {
    const c = catalog.get(line.dataset.id),
      n = count(c);
    line.children[0].disabled = !n;
    line.children[2].disabled = n >= cap(c);
    line.children[1].textContent = isLeader(c)
      ? n
        ? "Selected"
        : "Leader"
      : live
        ? `${n} seen`
        : `${n} / ${copyLimit(c)}`;
    line.classList.toggle("filled", n > 0);
  }
}
function compatible(c) {
  const leader = catalog.get(current().leader);
  return (
    !leader ||
    isLeader(c) ||
    c.color.split(" ").every((v) => leader.color.includes(v))
  );
}
function clean(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "");
}
function browse(reset = true) {
  if (reset) limit = 40;
  const q = clean($("query").value),
    code = $("product").value;
  const filters = [
    "rarity",
    "attribute",
    "block",
    "cost",
    "power",
    "counter",
  ].filter((k) => $(k).value !== "");
  const rows = [...catalog.values()].filter(
    (c) =>
      (!q || c.search.includes(q)) &&
      (!colors.size || c.color.split(" ").some((v) => colors.has(v))) &&
      (!$("category").value || c.card_type === $("category").value) &&
      (!code || c.series.includes(code)) &&
      filters.every((k) => String(c[k]) === $(k).value) &&
      (!$("trigger").checked || c.trigger) &&
      (!$("match").checked || compatible(c)) &&
      (!$("hide").checked || !isLeader(c)),
  );
  const order = {
    latest: (a, b) =>
      b.set_id.localeCompare(a.set_id) || a.id.localeCompare(b.id),
    name: (a, b) => a.name.localeCompare(b.name),
    cost: (a, b) => (a.cost ?? 99) - (b.cost ?? 99),
    power: (a, b) => b.power - a.power,
    id: (a, b) => a.id.localeCompare(b.id),
  };
  rows.sort(order[$("sort").value]);
  if ($("sort").value === "latest")
    rows.sort(
      (a, b) =>
        Number(b.set_id.startsWith("OP")) - Number(a.set_id.startsWith("OP")),
    );
  $("count").textContent =
    rows.length.toLocaleString() + (rows.length === 1 ? " card" : " cards");
  $("more").hidden = rows.length <= limit;
  const grid = $("grid");
  grid.replaceChildren();
  if (!rows.length) grid.append(el("p", "", "No cards match these filters."));
  for (const c of rows.slice(0, limit)) {
    const tile = el("article"),
      open = button("", () => inspect(c), "art");
    open.append(pic(c));
    open.title = c.name + " · " + c.id;
    const label = el("div", "caption");
    label.append(el("span", "", c.id), el("span", "", c.rarity));
    tile.append(open, label, step(c));
    grid.append(tile);
  }
  refreshSteps();
}
function initFilters(series) {
  for (const [code, name] of Object.entries(series).sort(([a], [b]) =>
    b.localeCompare(a),
  )) {
    const o = new Option(name.match(/\[(.*?)\]/)?.[1] || name, code);
    o.title = name;
    $("product").add(o);
  }
  for (const id of [
    "category",
    "rarity",
    "attribute",
    "block",
    "cost",
    "power",
    "counter",
  ]) {
    const values = new Set(
      [...catalog.values()].map((c) => c[id === "category" ? "card_type" : id]),
    );
    for (const v of [...values].sort((a, b) =>
      String(a).localeCompare(String(b), "en", { numeric: true }),
    ))
      if (v != null && v !== "") $(id).add(new Option(v, v));
  }
  for (const [name, color] of Object.entries(COLOR_MAP)) {
    const b = button("", () => {
      if (colors.has(name)) colors.delete(name);
      else colors.add(name);
      b.setAttribute("aria-pressed", colors.has(name));
      browse();
    });
    b.title = name;
    b.style.background = name === "Black" ? "#101215" : color;
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-pressed", "false");
    $("colors").append(b);
  }
  $("filters").onreset = () => {
    colors.clear();
    for (const b of $("colors").children)
      b.setAttribute("aria-pressed", "false");
    setTimeout(() => browse(), 0);
  };
  $("filters").oninput = () => browse();
  $("filters").onsubmit = (e) => e.preventDefault();
  $("sort").onchange = () => browse();
  $("expand").onclick = () => {
    $("advanced").hidden = !$("advanced").hidden;
    $("expand").setAttribute("aria-expanded", !$("advanced").hidden);
    $("expand").textContent = $("advanced").hidden
      ? "More filters"
      : "Less filters";
  };
  $("more").onclick = () => {
    limit += 40;
    browse(false);
  };
}
function chance(k, p, n) {
  if (k > p || n > p || k < 0) return "N/A";
  let miss = 1;
  for (let i = 0; i < n; i++) miss *= Math.max(0, p - k - i) / (p - i);
  return pct1(1 - miss);
}
function odds(id) {
  const { counts, seen, zones: z } = current(),
    k = counts[id] || 4;
  if (!live) return `${pct1(k / 50)} of 50 · ${chance(k, 50, 5)} opening five`;
  const pool = z.deck + z.life + (side === "opp" ? z.hand : 0),
    left = k - (seen[id] || 0);
  if (left > pool) return "Check zone sizes and seen counts";
  const draw = (n) => chance(left, pool, Math.min(n, z.deck));
  return (
    `${left} left · ` +
    (side === "opp"
      ? `${chance(left, pool, z.hand)} hand · ${draw(2)} in 2 draws`
      : `${draw(1)} next · ${draw(3)} in 3 draws`) +
    ` · ${chance(left, pool, z.life)} life`
  );
}
function line(...items) {
  const l = el("div", "line");
  l.append(...items);
  return l;
}
function toggle(labels, selected, fn) {
  const row = line();
  row.classList.add("switch");
  labels.forEach((label, i) =>
    row.append(button(label, () => fn(i), i === selected ? "selected" : "")),
  );
  return row;
}
function renderDeck() {
  const box = $("deck"),
    d = current(),
    n = total(),
    scroll = box.scrollTop;
  const choose = toggle(
    ["My deck", "Opponent"],
    Number(side === "opp"),
    (i) => {
      side = i ? "opp" : "me";
      renderDeck();
      browse();
    },
  );
  const mode = toggle(["Build", "Live tracker"], Number(live), (i) => {
    live = !!i;
    renderDeck();
    refreshSteps();
  });
  box.replaceChildren(
    choose,
    line(
      el("h2", "", live ? "Live tracker" : "Deck list"),
      el("strong", "", `${n} / 50`),
    ),
    mode,
  );
  const leader = catalog.get(d.leader);
  if (leader) {
    const open = button("", () => inspect(leader), "leader");
    open.append(
      pic(leader),
      el("b", "", leader.name),
      el("small", "", `${leader.color} · ${leader.life ?? "?"} life`),
    );
    box.append(
      line(
        open,
        button("Remove", () => change(leader, 0)),
      ),
    );
  } else
    box.append(
      button(
        "+  Choose a leader",
        () => {
          $("filters").reset();
          $("category").value = "Leader";
          browse();
          window.scrollTo(0, 0);
        },
        "choose",
      ),
    );
  if (live) {
    const zones = line();
    for (const key of side === "opp"
      ? ["deck", "hand", "life"]
      : ["deck", "life"]) {
      const label = el("label", "", key),
        input = el("input");
      input.type = "number";
      input.min = 0;
      input.max = 50;
      input.value = d.zones[key];
      input.onchange = () => {
        d.zones[key] = Math.max(
          0,
          Math.min(50, Math.floor(Number(input.value))),
        );
        save();
      };
      label.append(input);
      zones.append(label);
    }
    box.append(
      zones,
      el(
        "p",
        "hint",
        `Log ${side === "me" ? "your hand, board and trash" : "revealed copies outside their deck, hand and life"}. Adjust zones as play progresses. Unlisted cards assume 4 copies.`,
      ),
    );
  } else {
    const cards = Object.keys(d.counts)
      .map((id) => catalog.get(id))
      .filter(Boolean);
    const sum = (fn) =>
      cards.reduce((s, c) => s + (fn(c) ? d.counts[c.id] : 0), 0);
    if (n) {
      const stats = el("div", "metrics");
      for (const [label, fn] of [
        ["Characters", (c) => c.card_type === "Character"],
        ["2K counter", (c) => c.counter === 2000],
        ["Triggers", (c) => c.trigger],
      ]) {
        const cell = el("div");
        cell.append(el("b", "", sum(fn)), el("small", "", label));
        stats.append(cell);
      }
      box.append(stats);
      const curve = el("div", "curve");
      for (let i = 0; i <= 10; i++) {
        const qty = sum((c) => c.cost === i);
        const bar = el("div", "", i);
        bar.style.setProperty("--height", `${(qty / n) * 100}%`);
        bar.title = `Cost ${i}: ${qty} cards`;
        curve.append(bar);
      }
      box.append(el("small", "", "Cost curve"), curve);
      if (cards.some((c) => !compatible(c)))
        box.append(
          el("p", "warning", "Some cards do not match your leader colors."),
        );
    } else
      box.append(
        el(
          "p",
          "hint",
          "Add cards with + to see your cost curve, counter count and opening hand odds.",
        ),
      );
  }
  const ids = new Set([
    ...Object.keys(d.counts),
    ...(live ? Object.keys(d.seen) : []),
  ]);
  for (const id of ids) {
    const c = catalog.get(id);
    if (!c) {
      box.append(
        button(`Remove unavailable ${id}`, () => {
          delete d.counts[id];
          delete d.seen[id];
          save();
        }),
      );
      continue;
    }
    const row = el("div", "entry"),
      open = button("", () => inspect(c), "thumb");
    open.append(pic(c));
    const info = el("div"),
      name = el("b", compatible(c) ? "" : "warning", c.name);
    name.title = id;
    info.append(line(name, step(c)), el("small", "", `${id} · ${odds(id)}`));
    row.append(open, info);
    box.append(row);
  }
  const notes = el("textarea");
  notes.placeholder = "Matchup and play notes...";
  notes.value = d.notes;
  notes.setAttribute("aria-label", "Gameplay notes");
  notes.oninput = () => {
    d.notes = notes.value;
    localStorage.setItem(storageKey, JSON.stringify(decks));
  };
  box.append(
    notes,
    line(
      button("Import", () => {
        $("issue").textContent = "";
        $("paste").showModal();
      }),
      button("Export", exportDeck),
      button(live ? "Reset game" : "Clear deck", () => {
        if (
          !confirm(
            live
              ? "Reset zones and seen counts?"
              : "Clear this deck, tracker and notes?",
          )
        )
          return;
        if (live) {
          d.seen = {};
          d.zones = blank(d.leader).zones;
        } else decks[side] = blank();
        save();
        browse();
      }),
    ),
  );
  box.scrollTop = scroll;
  $("jump").textContent = `${live ? "Tracker" : "Deck"} · ${n}/50`;
}
function exportDeck() {
  const d = current(),
    lines = d.leader ? ["Leader: " + d.leader] : [];
  for (const [id, n] of Object.entries(d.counts)) lines.push(`${n}x ${id}`);
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/plain" }),
  );
  a.download = `${d.leader || side}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}
$("cancel").onclick = () => $("paste").close();

$("import").onclick = async () => {
  const text = $("decktext").value.trim();
  if (!text) return;
  try {
    const data = await readList(text);
    if (data.unmatched.length)
      throw Error(
        data.unmatched
          .map(
            (u) =>
              `Use an exact ID for ${u.line}: ${u.candidates.map((c) => c.id).join(", ")}`,
          )
          .join("\n"),
      );
    const d = blank();
    for (const item of [...(data.leader ? [data.leader] : []), ...data.cards]) {
      const c = catalog.get(base(item.id));
      if (!c) throw Error(`Unavailable: ${item.id}`);
      if (isLeader(c)) {
        if (d.leader || item.count > 1) throw Error("Choose one leader.");
        d.leader = c.id;
        d.zones = blank(c.id).zones;
      } else if (!(item.count >= 1 && item.count <= copyLimit(c)))
        throw Error(`Use 1-${copyLimit(c)} copies of ${item.id}.`);
      else d.counts[c.id] = item.count;
    }
    if (
      Object.values(d.counts).reduce((a, b) => a + b, 0) > 50 ||
      (!d.leader && !Object.keys(d.counts).length)
    )
      throw Error("Enter a deck of up to 50 cards.");
    decks[side] = d;
    save();
    browse();
    $("paste").close();
  } catch (e) {
    $("issue").textContent = e.message;
  }
};
$("jump").onclick = () => $("deck").scrollIntoView();
new IntersectionObserver(([entry]) => {
  $("jump").hidden = entry.isIntersecting;
}).observe($("deck"));
async function start() {
  const response = await fetch("static/catalog.json?v=6d36b83e19e1");
  const data = await response.json();
  for (const c of data.cards) {
    c.color = c.color || "";
    c.series ??= [c.set_id];
    c.search = clean(
      [c.id, c.name, c.effect_text, c.sub_types, c.card_type].join(" "),
    );
    catalog.set(c.id, c);
  }
  if (!Object.keys(data.series).length)
    for (const c of catalog.values()) data.series[c.set_id] = c.set_id;
  initFilters(data.series);
  renderDeck();
  browse();
  initCurve().catch((e) => ($("curve-summary").textContent = e.message));
  await initMatches();
}
start().catch((e) => {
  console.error(e);
  $("count").textContent = "Could not load catalog. Refresh to retry.";
  $("drill-prompt").textContent = $("count").textContent;
});
