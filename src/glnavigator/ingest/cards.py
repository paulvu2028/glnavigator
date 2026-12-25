import json
from pathlib import Path

from glnavigator.config import DB_PATH, SNAPSHOT_PATH
from glnavigator.db.cards import (
    connect,
    init_schema,
    insert_cards,
    insert_sets,
    official_catalog,
    rebuild_fts,
)
from glnavigator.db.vectors import get_vector_store

NULLISH = frozenset({None, "", "NULL", "N/A", "-"})
COLOR_WORDS = frozenset({"Red", "Blue", "Green", "Purple", "Black", "Yellow"})


def clean_optional_int(value) -> int | None:
    if value in NULLISH:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def clean_optional_str(value) -> str | None:
    if value in NULLISH:
        return None
    text = str(value).strip()
    return text or None


def clean_color(value) -> str | None:
    text = clean_optional_str(value)
    if text is None:
        return None
    if all(word in COLOR_WORDS for word in text.split()):
        return text
    return None


def clean_price(value) -> float:
    if value in NULLISH:
        return 0.0
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def normalize_card(raw: dict) -> dict | None:
    if raw.get("card_type") == "DON!!":
        return None
    card_id = clean_optional_str(raw.get("id"))
    name = clean_optional_str(raw.get("nome"))
    card_type = clean_optional_str(raw.get("card_type"))
    if not card_id or not name or not card_type:
        return None
    set_id = clean_optional_str(raw.get("set_id"))
    if set_id:
        set_id = set_id.replace("-", "")
    return {
        "id": card_id,
        "set_id": set_id,
        "name": name,
        "color": clean_color(raw.get("card_color")),
        "card_type": card_type,
        "cost": clean_optional_int(raw.get("card_cost")),
        "power": clean_optional_int(raw.get("card_power")),
        "counter": clean_optional_int(raw.get("counter_amount")),
        "attribute": clean_optional_str(raw.get("attribute")),
        "rarity": clean_optional_str(raw.get("rarity")),
        "price": clean_price(raw.get("market_price")),
        "image_url": clean_optional_str(raw.get("card_image")),
        "effect_text": clean_optional_str(raw.get("card_text")),
        "sub_types": clean_optional_str(raw.get("sub_types")),
    }


def normalize_set(raw: dict) -> dict | None:
    set_id = clean_optional_str(raw.get("id"))
    if not set_id:
        return None
    return {"id": set_id, "name": clean_optional_str(raw.get("nome"))}


def ingest(
    snapshot_path: Path = SNAPSHOT_PATH,
    db_path: Path = DB_PATH,
    embed: bool = True,
    on_progress=None,
) -> dict:
    with open(snapshot_path, encoding="utf-8") as f:
        snapshot = json.load(f)

    cards = [card for card in (normalize_card(r) for r in snapshot.get("cards", [])) if card]
    sets = [s for s in (normalize_set(r) for r in snapshot.get("sets", [])) if s]

    conn = connect(db_path)
    try:
        init_schema(conn)
        # Preserve official English rules and new releases on snapshot rebuilds.
        official = official_catalog(conn)
        official.pop("series", None)
        if official:
            merged = {card["id"]: card for card in cards}
            for key, card in official.items():
                if key in merged:
                    card["price"] = merged[key]["price"]
                merged[key] = card
            cards = list(merged.values())

        card_set_ids = {c["set_id"] for c in cards if c["set_id"]}
        known_ids = {s["id"] for s in sets}
        for orphan in sorted(card_set_ids - known_ids):
            sets.append({"id": orphan, "name": orphan})

        conn.execute("DELETE FROM cards")
        conn.execute("DELETE FROM sets")
        insert_sets(conn, sets)
        insert_cards(conn, cards)
        rebuild_fts(conn)
        conn.commit()
    finally:
        conn.close()

    embed_stats = {"total": 0, "embedded": 0, "removed": 0}
    if embed:
        store = get_vector_store()
        embed_stats = store.sync(cards, on_progress=on_progress)

    return {
        "snapshot_generated_at": snapshot.get("generated_at"),
        "cards": len(cards),
        "sets": len(sets),
        **embed_stats,
    }
