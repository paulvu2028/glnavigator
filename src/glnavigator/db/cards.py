import json
import sqlite3
from pathlib import Path

from glnavigator.config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS official (
    id TEXT PRIMARY KEY,
    details TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sets (
    id TEXT PRIMARY KEY,
    name TEXT
);

CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    set_id TEXT REFERENCES sets(id),
    name TEXT NOT NULL,
    color TEXT,
    card_type TEXT NOT NULL,
    cost INTEGER,
    power INTEGER,
    counter INTEGER,
    attribute TEXT,
    rarity TEXT,
    price REAL,
    image_url TEXT,
    effect_text TEXT,
    sub_types TEXT
);

CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(
    name,
    effect_text,
    sub_types,
    content='cards',
    content_rowid='rowid',
    tokenize='unicode61'
);
"""


def connect(db_path: str | Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)


def official_catalog(conn: sqlite3.Connection) -> dict:
    if not conn.execute("SELECT 1 FROM sqlite_master WHERE name='official'").fetchone():
        return {}
    return {key: json.loads(value) for key, value in conn.execute("SELECT id, details FROM official")}


def rebuild_fts(conn: sqlite3.Connection) -> None:
    conn.execute("INSERT INTO cards_fts(cards_fts) VALUES('rebuild')")


def insert_sets(conn: sqlite3.Connection, sets: list[dict]) -> None:
    conn.executemany(
        "INSERT OR REPLACE INTO sets (id, name) VALUES (?, ?)",
        [(s["id"], s["name"]) for s in sets],
    )


def insert_cards(conn: sqlite3.Connection, cards: list[dict]) -> None:
    conn.executemany(
        """INSERT OR REPLACE INTO cards
           (id, set_id, name, color, card_type, cost, power, counter,
            attribute, rarity, price, image_url, effect_text, sub_types)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            (
                c["id"], c["set_id"], c["name"], c["color"], c["card_type"],
                c["cost"], c["power"], c["counter"], c["attribute"], c["rarity"],
                c["price"], c["image_url"], c["effect_text"], c["sub_types"],
            )
            for c in cards
        ],
    )


def count_cards(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) AS n FROM cards").fetchone()["n"]


def build_fts_query(query: str) -> str:
    tokens = [t for t in query.split() if t]
    return " ".join(f'"{t}"*' if len(t) >= 3 else f'"{t}"' for t in tokens)


def keyword_search(
    conn: sqlite3.Connection,
    query: str,
    limit: int = 20,
    color: str | None = None,
    card_type: str | None = None,
    cost_max: int | None = None,
) -> list[dict]:
    fts_query = build_fts_query(query)
    if not fts_query:
        return []
    color_pattern = f"%{color.lower()}%" if color else None
    rows = conn.execute(
        """SELECT c.* FROM cards_fts f
           JOIN cards c ON c.rowid = f.rowid
           WHERE cards_fts MATCH ?
             AND (? IS NULL OR LOWER(c.color) LIKE ?)
             AND (? IS NULL OR c.card_type = ?)
             AND (? IS NULL OR c.cost <= ?)
           ORDER BY rank
           LIMIT ?""",
        (
            fts_query,
            color_pattern, color_pattern,
            card_type, card_type,
            cost_max, cost_max,
            limit,
        ),
    ).fetchall()
    return [dict(row) for row in rows]


def format_card(card: dict) -> str:
    stats = []
    if card.get("color"):
        stats.append(card["color"])
    stats.append(card["card_type"])
    if card.get("cost") is not None:
        stats.append(f"cost {card['cost']}")
    if card.get("power") is not None:
        stats.append(f"power {card['power']}")
    if card.get("counter") is not None:
        stats.append(f"counter {card['counter']}")
    if card.get("attribute"):
        stats.append(card["attribute"])
    parts = [f"[{card['id']}] {card['name']} ({', '.join(stats)})"]
    if card.get("sub_types"):
        parts.append(f"Types: {card['sub_types']}")
    if card.get("effect_text"):
        parts.append(f"Effect: {card['effect_text']}")
    return ". ".join(parts)
