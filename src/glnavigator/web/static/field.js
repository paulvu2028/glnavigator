"use strict";
// The opponent's zones are mirrored, but card text stays readable from our seat.
function face(id, note = "", attached = 0) {
  const c = catalog.get(id),
    tile = button("", () => inspect(c), "mini");
  const image = pic(c);
  image.loading = "eager";
  tile.append(image);
  tile.title = `${c.name} · ${id}${note ? " · " + note : ""}`;
  if (attached) {
    const stack = el("span", "attached-don");
    for (let i = 0; i < attached; i++) stack.append(el("i"));
    stack.append(el("b", "", `${attached} DON!!`));
    tile.append(stack);
    tile.title += ` · ${attached} DON!! attached`;
  }
  if (/rested/i.test(note)) tile.classList.add("rested");
  if (/blocker/i.test(note)) tile.classList.add("blocker");
  if (note) {
    const text = note
      .replace(/ · active$/i, "")
      .replace(/active blocker/i, "Blocker")
      .replace(/ · rested/i, " ↷")
      .replace("5-cost Stage", "Stage")
      .replace("5K Leader", "5K");
    tile.append(el("span", "badge", text));
  }
  return tile;
}
function pile(label, count, cls) {
  const box = el("div", "pile " + cls);
  if (count > 0 || cls === "deck-pile") {
    const stack = el("div", "card-back");
    if (cls === "life-pile")
      for (let i = 1; i < count; i++) {
        const back = el("div", "card-back");
        back.style.top = `${2.4 * i}cqw`;
        stack.append(back);
      }
    box.append(stack);
  }
  box.append(el("span", "", count == null ? label : `${label} ${count}`));
  return box;
}
function handRow(side, opponent) {
  const row = el("div", "hand-row");
  const title = el("div", "seat", opponent ? "Opponent" : "You");
  const size = side.hidden ?? side.hand?.length;
  title.append(
    el(
      "small",
      "",
      size == null
        ? "Hand unknown"
        : size === 0
          ? "Empty hand"
          : `${size} in hand`,
    ),
  );
  row.append(title);
  const cards = el("div", "in-hand");
  for (const id of opponent ? [] : side.hand || []) {
    const card = face(id);
    if (!cards.childElementCount && id === side.searcher)
      card.classList.add("searcher");
    cards.append(card);
  }
  for (let i = 0; i < side.hidden; i++) cards.append(el("div", "card-back"));
  row.append(cards);
  if (side.searcher) row.append(el("small", "hand-tag", "Gold: searcher"));
  else if (opponent) row.append(el("small", "hand-tag", "Face down"));
  return row;
}
function costArea(side) {
  const box = el("div", "cost-area");
  for (const [label, n] of [
    ["active", side.don],
    ["rested", side.rested],
  ]) {
    if (n == null) continue;
    const group = el("div", "don-group " + label);
    for (let i = 0; i < n; i++) group.append(el("i"));
    group.append(el("span", "", `${n} ${label}`));
    box.append(group);
  }
  if (!box.childElementCount) box.textContent = "Cost area";
  return box;
}
$("trash-close").onclick = () => $("trash-view").close();
function trashPile(cards, opponent) {
  const title = opponent ? "Opponent’s trash" : "Your trash";
  const pile = button(
    `Trash ${cards.length}`,
    () => {
      $("trash-title").textContent = `${title} · ${cards.length}`;
      $("trash-cards").replaceChildren(...cards.map((id) => face(id)));
      $("trash-view").showModal();
    },
    "trash",
  );
  pile.title = `Inspect ${title.toLowerCase()}`;
  pile.setAttribute("aria-label", `${title}, ${cards.length} cards`);
  return pile;
}
function halfField(side, opponent) {
  const board = el("div", opponent ? "half away" : "half home");
  const zones = el("div", "zones");
  const characters = el("div", "characters");
  const units = side.field.filter(
    ([id]) => catalog.get(id).card_type === "Character",
  );
  const stage = side.field.find(
    ([id]) => catalog.get(id).card_type === "Stage",
  );
  for (let i = 0; i < 5; i++) {
    const slot = el("div", "slot");
    const unit = units[i - Math.floor((5 - units.length) / 2)];
    if (unit) slot.append(face(...unit));
    else slot.setAttribute("aria-label", "Empty Character slot");
    characters.append(slot);
  }
  const leader = el("div", "slot captain");
  leader.append(face(regionalDecks[side.key].leader, side.leader || "5K", side.leaderDon));
  const stageBox = el("div", "slot stage");
  stageBox.append(stage ? face(...stage) : el("span", "", "Stage"));
  const name = el(
    "div",
    "field-name",
    catalog.get(regionalDecks[side.key].leader).name,
  );
  name.prepend(el("small", "", opponent ? "Opponent" : "Your leader"));
  zones.append(
    characters,
    pile("Life", side.life, "life-pile"),
    name,
    leader,
    stageBox,
    pile("Deck", side.deck, "deck-pile"),
    el("div", "don-pile", "DON!!"),
    costArea(side),
    trashPile(side.trash, opponent),
  );
  const hand = handRow(side, opponent);
  board.append(...(opponent ? [hand, zones] : [zones, hand]));
  return board;
}
function showPosition(s) {
  const prompt = $("drill-prompt");
  prompt.replaceChildren(
    el("small", "", s.title),
    el("div", "drill-q", s.q),
    el("div", "conditions", s.setup),
  );
  if (s.focus) {
    const c = catalog.get(s.focus);
    const detail = el("div", "study-card");
    detail.append(face(c.id), el("div", "", `${c.id} · ${c.name}`));
    prompt.append(detail);
  }
  const mat = $("mat");
  mat.hidden = false;
  mat.replaceChildren(
    halfField(
      {
        key: s.defender,
        field: s.enemy,
        hidden: s.hidden,
        life: s.life,
        deck: s.enemyDeck,
        trash: s.enemyTrash,
        don: s.enemyDon,
        rested: s.enemyRested,
      },
      true,
    ),
    halfField(
      {
        key: s.attacker,
        field: s.field,
        hand: s.hand,
        leader: s.leader,
        leaderDon: s.leaderDon,
        life: s.ownLife,
        deck: s.ownDeck,
        trash: s.ownTrash,
        don: s.don,
        rested: s.rested,
        searcher: s.searcher,
      },
      false,
    ),
  );
  sourceLinks(s.attacker, s.defender);
}
