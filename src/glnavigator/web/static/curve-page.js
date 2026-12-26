"use strict";
const buggyExample = `1xOP09-042
4xOP09-056
2xOP18-047
4xOP18-051
1xEB05-028
4xOP16-056
4xST25-002
4xST25-005
4xOP09-048
1xOP12-049
4xST25-003
4xEB05-021
3xOP09-051
4xOP09-057
3xOP16-058
4xOP09-060`;
async function initCurve() {
  const data = await (await fetch("/static/oplay.json")).json(),
    meta = data.leaders;
  const vs = $("curve-vs"),
    seat = $("curve-seat"),
    area = $("curve-panel"),
    input = $("curve-text"),
    report = $("curve-report");
  const get = (id) => catalog.get(id),
    fmt = (n) => n.toLocaleString("en-US"),
    rate = (w, g) => (g ? `${((100 * w) / g).toFixed(1)}%` : "N/A");
  let list,
    enemy,
    first,
    tab = "turns",
    pending;
  const reviews = new Map();
  function reviewKey(id, opponent = enemy.leader) {
    return JSON.stringify([list, first, opponent, id]);
  }
  const key = "gln-curve-list";
  const label = (id) => `${get(id).color} ${get(id).name} · ${id}`;
  function leaderLabel(id) {
    const card = get(id);
    const row = el("span", "leader-label");
    const image = pic(card);
    image.alt = "";
    const text = el("span");
    text.append(
      el("b", "", card.name),
      el("small", "", `${card.color} · ${id}`),
    );
    row.append(image, text);
    return row;
  }
  const menu = $("opponent-menu");
  const search = $("opponent-search");
  const options = $("opponent-options");
  function closeMenu() {
    menu.hidden = true;
    vs.setAttribute("aria-expanded", "false");
  }
  function filterLeaders() {
    const terms = search.value.split(/\s+/).map(clean);
    options.replaceChildren();
    for (const id in meta) {
      const text = clean(label(id));
      if (!terms.every((term) => text.includes(term))) continue;
      const choice = button("", () => {
        closeMenu();
        vs.value = id;
        render();
        vs.focus();
      });
      choice.append(leaderLabel(id));
      if (id === vs.value) choice.setAttribute("aria-current", "true");
      options.append(choice);
    }
    if (!options.childElementCount)
      options.append(el("small", "", "No matching Leaders."));
    options.scrollTop = 0;
  }
  vs.onclick = () => {
    if (!menu.hidden) return closeMenu();
    search.value = "";
    menu.hidden = false;
    vs.setAttribute("aria-expanded", "true");
    filterLeaders();
    search.focus();
  };
  search.oninput = filterLeaders;
  menu.onkeydown = (event) => {
    const current = event.target;
    if (event.key === "Escape") {
      closeMenu();
      vs.focus();
    } else if (event.key === "Enter" && current === search) {
      options.querySelector("button")?.click();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      (current === search
        ? options.firstElementChild
        : current.nextElementSibling
      )?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      (current.previousElementSibling || search).focus();
    }
  };
  for (const event of ["pointerdown", "focusin"]) {
    document.addEventListener(event, (e) => {
      if (!menu.hidden && !vs.parentElement.contains(e.target)) closeMenu();
    });
  }
  vs.value = "OP13-001";
  function load(text) {
    try {
      list = importCurve(text, catalog);
    } catch (e) {
      $("curve-error").textContent = e.message;
      return;
    }
    input.value = text;
    localStorage.setItem(key, text);
    $("curve-error").textContent = "";
    $("curve-import").open = false;
    tab = "turns";
    render();
  }
  $("curve-load").onclick = () => load(input.value);
  $("curve-example").onclick = () => load(buggyExample);
  $("curve-builder").onclick = () =>
    load(
      [
        decks.me.leader || "",
        ...Object.entries(decks.me.counts).map(([i, n]) => `${n}x${i}`),
      ].join("\n"),
    );
  seat.onchange = render;
  $("curve-ai").onclick = () => ask();
  for (const b of $("curve-tabs").children)
    b.onclick = () => {
      tab = b.dataset.panel;
      panel();
    };
  function art(id) {
    const b = button("", () => inspect(get(id)), "curve-art");
    b.append(pic(get(id)));
    return b;
  }
  function head(d, going) {
    const box = el("div", "curve-head"),
      copy = el("div");
    copy.append(
      el("small", "", `${going ? "FIRST" : "SECOND"} · ${get(d.leader).color}`),
      el("strong", "", get(d.leader).name.replace(/([.(])/g, "\u200b$1")),
      el("small", "", d.leader),
    );
    box.append(art(d.leader), copy);
    return box;
  }
  let plans;
  function render() {
    plans = [[], []];
    pending?.abort();
    report.hidden = true;
    first = seat.value === "1";
    enemy = { leader: vs.value, ...meta[vs.value] };
    vs.replaceChildren(leaderLabel(enemy.leader));
    const [g, w, gf, wf] = meta[list.leader]?.matchups[enemy.leader] || [
      0, 0, 0, 0,
    ];
    const stats = el("div", "curve-stat");
    stats.append(
      el("small", "", `Win rate · ${first ? "first" : "second"}`),
      el("strong", "", rate(first ? wf : w - wf, first ? gf : g - gf)),
      el(
        "small",
        "",
        g ? `${fmt(first ? gf : g - gf)} ranked games` : "No matchup data",
      ),
    );
    const heads = [head(list, first), stats, head(enemy, !first)];
    heads[0].classList.add("mine");
    $("curve-summary").replaceChildren(...(first ? heads : heads.reverse()));
    const link = el("a", "", "OPlay ranked · 7 days");
    link.href = `https://oplaytcg.com/en/meta-stats?tab=leader&leader=${list.leader}`;
    link.target = "_blank";
    link.rel = "noopener";
    $("curve-source").replaceChildren(
      link,
      ` · Updated ${data.date} · ${fmt(data.games)} games. Opponent list: ${fmt(enemy.listGames)} appearances. Win rates describe Leaders across all lists. Small samples can be misleading.`,
    );
    panel();
  }
  function panel() {
    for (const b of $("curve-tabs").children)
      b.setAttribute("aria-pressed", b.dataset.panel === tab);
    area.replaceChildren();
    if (tab === "tech") tech();
    else if (tab === "compare") compare();
    else if (tab === "meta") matchups();
    else turns();
  }
  function turn(row, opponent, index) {
    const box = el("article", "curve-play"),
      copy = el("div"),
      plays = el("div", "curve-plays");
    const { best, alt, swings, don, odds } = row;
    const name = (l) => l.ids.map((i) => get(i).name).join(" + ") || "Pass";
    const cost = el("div", "curve-don");
    cost.append(el("small", "", opponent ? "Opp." : "You"));
    cost.append(el("b", "", don), el("small", "", "DON!!"));
    for (const id of best.ids) plays.append(art(id));
    plays.append(el("b", "", name(best)));
    copy.append(plays, el("div", "", best.note));
    if (row.options.length > 1) {
      const select = el("select", "change-play");
      select.setAttribute(
        "aria-label",
        `${opponent ? "Opponent" : "Your"} turn ${index + 1} play`,
      );
      for (const line of row.options) {
        const text =
          line === best
            ? "Change play"
            : `${name(line)} · ${line.cost} DON!! ${line.ids.join(" + ")}`;
        select.add(new Option(text, line.ids.join(), false, line === best));
      }
      select.onchange = () => {
        const plan = plans[Number(opponent)];
        plan.length = index;
        plan.push(select.value);
        panel();
      };
      copy.append(select);
    }
    if (alt)
      copy.append(
        el(
          "small",
          "",
          `Or: ${name(alt)} · ${alt.cost} DON!!${alt.ids.length ? "" : " · " + alt.note}`,
        ),
      );
    for (const note of row.warnings) copy.append(el("small", "watch", note));
    const attacks = swings.map((n) => `${n / 1000}K`).join(" → ");
    copy.append(
      el("div", "swing", attacks ? `Swing ${attacks}` : "No attacks"),
    );
    if (best.ids.length)
      copy.append(
        el(
          "small",
          "",
          `${rate(odds, 1)} natural draw · ${best.cost} spent${row.spare ? " · " + row.spare + " spare" : ""}`,
        ),
      );
    if (opponent) box.classList.add("opposing");
    box.append(cost, copy);
    return box;
  }
  function turns() {
    area.append(
      el(
        "p",
        "",
        "Heuristic plays with ideal draws and no disruption. Each percentage is the chance to see that play in five opening cards plus normal draws by this turn, before mulligans, Life or effects. Attacks assume surviving bodies, printed power and up to two spare DON!! on Leader. Conditional effects, ramp and returned DON!! are not simulated.",
      ),
    );
    if (plans.some((p) => p.length))
      area.append(
        button("Reset both curves", () => {
          plans = [[], []];
          panel();
        }),
      );
    const mine = idealCurve(list, first, catalog, enemy, plans[0]),
      theirs = idealCurve(enemy, !first, catalog, list, plans[1]);
    const grid = el("div", "curve-grid");
    mine.forEach((row, i) => {
      const pair = [turn(row, false, i), turn(theirs[i], true, i)];
      grid.append(...(first ? pair : pair.reverse()));
    });
    area.append(grid);
  }
  function matchups() {
    area.append(
      el(
        "p",
        "",
        "Select a matchup to compare curves. Sorted by opposing Leader appearances.",
      ),
    );
    for (const id in meta) {
      const [g, w, gf, wf] = meta[list.leader]?.matchups[id] || [0, 0, 0, 0];
      const b = button(
        "",
        () => {
          vs.value = id;
          tab = "turns";
          render();
          $("curve-summary").scrollIntoView({ block: "center" });
        },
        "meta-row",
      );
      b.append(
        leaderLabel(id),
        el("span", "", `${fmt(g)} games`),
        el("span", "", `First ${rate(wf, gf)}`),
        el("span", "", `Second ${rate(w - wf, g - gf)}`),
      );
      area.append(b);
    }
  }
  function tech() {
    const usage = meta[list.leader]?.usage || {},
      ids = [...new Set([...Object.keys(list.cards), ...Object.keys(usage)])];
    const filter = el("input");
    filter.placeholder = "Filter by name, ID or effect";
    filter.setAttribute("aria-label", filter.placeholder);
    const table = el("div");
    const batch = button("Review my list + 5 alternatives", () =>
      ask(null, ids.filter(get).slice(0, Object.keys(list.cards).length + 5)),
    );
    area.append(
      el(
        "p",
        "",
        "Your list plus OPlay alternatives. Usage is the share of ranked Leader appearances containing the card. Typical is the most common count when included. Ask AI to compare a card with this opponent. Batch review runs one card at a time and may take several minutes. Close to stop.",
      ),
      batch,
      filter,
      table,
    );
    const targets = Object.keys(enemy.cards)
      .map(get)
      .filter((c) => c.card_type === "Character")
      .sort((a, b) => b.power - a.power);
    function draw() {
      table.replaceChildren();
      for (const id of ids) {
        const c = get(id);
        if (!c || !c.search.includes(clean(filter.value))) continue;
        const row = el("div", "tech-row"),
          copy = el("div"),
          stats = el("div", "tech-stats");
        const u = usage[id];
        stats.append(
          el(
            "b",
            "",
            u ? rate(u[0], meta[list.leader].results[0]) : "Unlisted",
          ),
          el("small", "", u ? `Typical ${u[1]}×` : "No sample"),
          button("Ask AI", () => ask(id)),
        );
        copy.append(
          el("b", "", `${c.name} · ${list.cards[id] || 0}× in list`),
          el(
            "small",
            "",
            `${id} · ${c.cost} DON!! · ${c.counter || 0} Counter`,
          ),
          el("div", "", c.effect_text || "No printed effect."),
        );
        const cap = c.effect_text.match(
          /opponent's Characters? with a cost of (\d+) or less/i,
        );
        if (cap || ["OP18-051", "OP06-058"].includes(id)) {
          const eligible = targets.filter(
            (t) => t.cost <= Number(cap?.[1] ?? 6),
          );
          copy.append(
            el(
              "div",
              "swing",
              `Within cost limit: ${
                eligible
                  .slice(0, 4)
                  .map((t) => `${t.name} (${t.cost})`)
                  .join(", ") || "none"
              }. Check protection and other conditions.`,
            ),
          );
        }
        const review = el(
          "div",
          "card-advice",
          reviews.get(reviewKey(id)) || "",
        );
        review.dataset.review = id;
        review.dataset.opponent = enemy.leader;
        copy.append(review);
        row.append(art(id), copy, stats);
        table.append(row);
      }
      if (!table.children.length) table.textContent = "No matching cards.";
    }
    filter.oninput = draw;
    draw();
  }
  function compare() {
    const select = el("select");
    select.setAttribute("aria-label", "Tech card to compare");
    const table = el("div");
    const usage = meta[list.leader]?.usage || {};
    const ids = new Set([...Object.keys(list.cards), ...Object.keys(usage)]);
    for (const id of ids) {
      if (get(id))
        select.add(
          new Option(`${get(id).name} · ${id} · ${list.cards[id] || 0}×`, id),
        );
    }
    const opponents = [...new Set([enemy.leader, ...Object.keys(meta)])];
    area.append(
      el(
        "p",
        "",
        "Compare one tech choice across opposing lists. Reviews stay available until you reload. Each row uses the selected turn order.",
      ),
      select,
      button("Review first 5 matchups", () =>
        ask(select.value, Array(5).fill(select.value), opponents),
      ),
      table,
    );
    function draw() {
      table.replaceChildren();
      const id = select.value;
      for (const opponent of opponents) {
        const row = el("div", "tech-row"),
          copy = el("div");
        const review = el(
          "div",
          "card-advice",
          reviews.get(reviewKey(id, opponent)) || "",
        );
        review.dataset.review = id;
        review.dataset.opponent = opponent;
        copy.append(el("b", "", label(opponent)), review);
        row.append(
          art(opponent),
          copy,
          button("Ask AI", () => ask(id, [id], [opponent])),
        );
        table.append(row);
      }
    }
    select.onchange = draw;
    draw();
  }
  async function ask(focus, queue = [focus], opponents = []) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    const body = el("div", "", "Reading both lists...");
    report.replaceChildren(
      button("Close", () => {
        request.abort();
        report.hidden = true;
      }),
      el(
        "b",
        "",
        `AI advice · ${focus ? get(focus).name : "Game plan"} vs ${get(opponents[0] || enemy.leader).name}`,
      ),
      body,
      el("small", "", "Check AI suggestions against the printed effects."),
    );
    report.hidden = false;
    report.scrollIntoView({ block: "center" });
    try {
      for (const [index, id] of queue.entries()) {
        if (request.signal.aborted) return;
        const opponent = opponents[index] || enemy.leader;
        const key = reviewKey(id, opponent);
        if (queue.length > 1)
          report.querySelector("b").textContent =
            `AI review ${index + 1}/${queue.length} · ${get(id).name} vs ${get(opponent).name}`;
        if (reviews.has(key)) {
          body.textContent = reviews.get(key);
          continue;
        }
        body.textContent = "Reading both lists...";
        const r = await fetch("/api/curve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...list,
            opponent,
            first,
            focus: id,
          }),
          signal: request.signal,
        });
        if (!r.ok) throw Error();
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let result = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          result += value;
          body.textContent = result.replaceAll("**", "");
        }
        if (!result || request.signal.aborted) throw Error();
        if (result.includes("Local AI unavailable")) return;
        result = result.replaceAll("**", "");
        reviews.set(key, result);
        const target = area.querySelector(
          `[data-review="${id}"][data-opponent="${opponent}"]`,
        );
        if (target) target.textContent = result;
      }
      if (queue.length > 1)
        body.textContent = "Review complete. See the advice in each row.";
    } catch (e) {
      if (!request.signal.aborted)
        body.textContent =
          "Analysis unavailable. Check the local model and try again.";
    }
  }
  load(localStorage.getItem(key) || buggyExample);
  if (!list) load(buggyExample);
}
