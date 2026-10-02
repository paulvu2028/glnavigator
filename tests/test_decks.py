from glnavigator.db.cards import (
    connect,
    init_schema,
    insert_cards,
    insert_sets,
    rebuild_fts,
)
from glnavigator.decks import (
    normalize_id,
    normalize_name,
    parse_decklist,
    resolve_decklist,
)

CARDS = [
    ("OP01-077", "Perona", "Character", 1),
    ("OP01-029", "Radical Beam!!", "Event", 1),
    ("OP02-037", "Nico Robin", "Character", 3),
    ("OP05-010", "Nico Robin", "Character", 4),
    ("OP11-009", "Nico Robin", "Character", 5),
    ("OP11-009_r1", "Nico Robin", "Character", 5),
    ("ST01-008", "Sanji", "Character", 4),
    ("ST14-007", "Tony Tony.Chopper", "Character", 3),
    ("OP03-001", "Monkey D.Luffy", "Leader", 5),
    ("OP01-001", "Filler One", "Character", 1),
    ("OP01-002", "Filler Two", "Character", 1),
    ("OP01-003", "Filler Three", "Character", 1),
    ("OP01-004", "Filler Four", "Character", 1),
    ("OP01-005", "Filler Five", "Character", 1),
    ("OP01-006", "Filler Six", "Character", 1),
]


def make_conn(tmp_path):
    db_path = tmp_path / "cards.db"
    conn = connect(db_path)
    init_schema(conn)
    set_ids = sorted({card_id.split("-")[0] for card_id, *_ in CARDS})
    insert_sets(conn, [{"id": s, "name": s} for s in set_ids])
    insert_cards(
        conn,
        [
            {
                "id": card_id,
                "set_id": card_id.split("-")[0],
                "name": name,
                "color": "Blue",
                "card_type": card_type,
                "cost": cost,
                "power": 2000,
                "counter": 1000,
                "attribute": "Special",
                "rarity": "C",
                "price": 0.5,
                "image_url": None,
                "effect_text": None,
                "sub_types": None,
            }
            for card_id, name, card_type, cost in CARDS
        ],
    )
    conn.commit()
    rebuild_fts(conn)
    return conn


def entry_of(text, index=0):
    return parse_decklist(text)[index]


def test_parse_extracts_counts_names_and_ids():
    assert entry_of("4x Perona") == {
        "kind": "card",
        "count": 4,
        "name": "Perona",
        "card_id": None,
        "line": "4x Perona",
    }
    assert entry_of("2 OP02-037 Nico Robin")["card_id"] == "OP02-037"
    assert entry_of("2 OP02-037 Nico Robin")["count"] == 2
    assert entry_of("Nico Robin x3")["count"] == 3
    assert entry_of("Nico Robin x3")["name"] == "Nico Robin"
    assert entry_of("1. Sanji")["count"] == 1
    assert entry_of("1. Sanji")["name"] == ". Sanji"
    assert entry_of("4xNami (ST01-008)")["count"] == 4


def test_parse_leader_and_ignored_lines():
    entries = parse_decklist(
        "# comment\nTotal: 50\n\nLeader: OP03-001 Monkey D.Luffy\n4x Sanji"
    )
    assert len(entries) == 2
    assert entries[0]["kind"] == "leader"
    assert entries[0]["card_id"] == "OP03-001"
    assert entries[0]["count"] == 1
    assert entries[1] == {
        "kind": "card",
        "count": 4,
        "name": "Sanji",
        "card_id": None,
        "line": "4x Sanji",
    }


def test_normalize_helpers():
    assert normalize_id("op11-009_r1") == "OP11-009"
    assert normalize_id(" OP01-077 ") == "OP01-077"
    assert normalize_name("Tony Tony Chopper") == "tony tony chopper"
    assert normalize_name("  Tony   Tony.Chopper ") == "tony tony chopper"


def test_resolve_by_id_and_alt_art(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "4x OP01-077 Perona\n2x OP11-009_r1")
        assert [c["id"] for c in result["cards"]] == ["OP01-077", "OP11-009"]
        assert [c["count"] for c in result["cards"]] == [4, 2]
        assert result["unmatched"] == []
    finally:
        conn.close()


def test_resolve_unique_name_without_id(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "4x Perona\nTony Tony Chopper")
        by_id = {c["id"]: c["count"] for c in result["cards"]}
        assert by_id == {"OP01-077": 4, "ST14-007": 1}
        assert any("Total is 5" in w for w in result["warnings"])
    finally:
        conn.close()


def test_resolve_ambiguous_name_lists_candidates(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "4x Nico Robin")
        assert result["cards"] == []
        assert len(result["unmatched"]) == 1
        unmatched = result["unmatched"][0]
        assert unmatched["count"] == 4
        assert [c["id"] for c in unmatched["candidates"]] == [
            "OP02-037",
            "OP05-010",
            "OP11-009",
        ]
    finally:
        conn.close()


def test_resolve_leader_line(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "Leader: OP03-001 Monkey D.Luffy\n4x Sanji")
        assert result["leader"] == {"id": "OP03-001", "name": "Monkey D.Luffy"}
        assert [c["name"] for c in result["cards"]] == ["Sanji"]
    finally:
        conn.close()


def test_resolve_unknown_id_and_fts_fallback(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "3x OP99-999\n2x Radical Beam")
        assert [u["count"] for u in result["unmatched"]] == [3, 2]
        id_unknown, name_typo = result["unmatched"]
        assert id_unknown["candidates"] == []
        assert [c["id"] for c in name_typo["candidates"]] == ["OP01-029"]
    finally:
        conn.close()


def test_resolve_merges_duplicate_lines_and_warns(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "4x Perona\n2x Perona\n1x OP01-077")
        assert result["cards"] == [
            {"id": "OP01-077", "name": "Perona", "count": 7, "image_url": None}
        ]
        assert any("max 4" in w for w in result["warnings"])
        assert any("Total is 7" in w for w in result["warnings"])
    finally:
        conn.close()


def test_resolve_standard_sized_deck_has_no_total_warning(tmp_path):
    lines = [
        "4x " + card_id
        for card_id in [
            "OP01-077",
            "OP01-029",
            "ST01-008",
            "ST14-007",
            "OP01-001",
            "OP01-002",
            "OP01-003",
            "OP01-004",
            "OP02-037",
            "OP05-010",
            "OP11-009",
            "OP03-001",
        ]
    ]
    lines += ["1x OP01-005", "1x OP01-006"]
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "\n".join(lines))
        assert result["total"] == 50
        assert result["warnings"] == []
    finally:
        conn.close()


def test_resolve_empty_text(tmp_path):
    conn = make_conn(tmp_path)
    try:
        result = resolve_decklist(conn, "")
        assert result == {
            "cards": [],
            "leader": None,
            "unmatched": [],
            "warnings": ["Total is 0 cards (standard is 50)"],
            "total": 0,
        }
    finally:
        conn.close()
