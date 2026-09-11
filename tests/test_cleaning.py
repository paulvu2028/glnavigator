from glnavigator.ingest.cards import (
    clean_color,
    clean_optional_int,
    clean_optional_str,
    clean_price,
    normalize_card,
    normalize_set,
)


def test_clean_optional_int():
    assert clean_optional_int("1") == 1
    assert clean_optional_int(2000) == 2000
    assert clean_optional_int("2000") == 2000
    assert clean_optional_int(None) is None
    assert clean_optional_int("") is None
    assert clean_optional_int("NULL") is None
    assert clean_optional_int("-") is None
    assert clean_optional_int("not-a-number") is None


def test_clean_optional_str():
    assert clean_optional_str("Perona") == "Perona"
    assert clean_optional_str("  spaced  ") == "spaced"
    assert clean_optional_str(None) is None
    assert clean_optional_str("NULL") is None
    assert clean_optional_str("") is None


def test_clean_color_accepts_single_and_dual_colors():
    assert clean_color("Blue") == "Blue"
    assert clean_color("Blue Black") == "Blue Black"
    assert clean_color("  Red  ") == "Red"


def test_clean_color_rejects_non_color_garbage():
    assert clean_color("Character") is None
    assert clean_color("Red Character") is None
    assert clean_color(None) is None
    assert clean_color("NULL") is None


def test_clean_price():
    assert clean_price(0.75) == 0.75
    assert clean_price("1.25") == 1.25
    assert clean_price(None) == 0.0
    assert clean_price("bad") == 0.0


def test_normalize_card_full():
    raw = {
        "id": "OP01-077",
        "set_id": "OP-01",
        "nome": "Perona",
        "card_color": "Blue",
        "card_type": "Character",
        "card_cost": "1",
        "card_power": "2000",
        "counter_amount": 1000,
        "attribute": "Special",
        "rarity": "UC",
        "market_price": 0.75,
        "card_image": "https://example.com/OP01-077.jpg",
        "card_text": "[On Play] Look at 5 cards.",
        "sub_types": "Thriller Bark Pirates",
    }
    card = normalize_card(raw)
    assert card == {
        "id": "OP01-077",
        "set_id": "OP01",
        "name": "Perona",
        "color": "Blue",
        "card_type": "Character",
        "cost": 1,
        "power": 2000,
        "counter": 1000,
        "attribute": "Special",
        "rarity": "UC",
        "price": 0.75,
        "image_url": "https://example.com/OP01-077.jpg",
        "effect_text": "[On Play] Look at 5 cards.",
        "sub_types": "Thriller Bark Pirates",
    }


def test_normalize_card_nullish_fields():
    raw = {
        "id": "OP03-098",
        "set_id": "OP03",
        "nome": "Enies Lobby",
        "card_color": "Black",
        "card_type": "Stage",
        "card_cost": "2",
        "card_power": "NULL",
        "counter_amount": 0,
        "attribute": "NULL",
        "rarity": "C",
        "card_text": "[Activate:Main]",
        "sub_types": "World Government",
    }
    card = normalize_card(raw)
    assert card["power"] is None
    assert card["attribute"] is None
    assert card["counter"] == 0


def test_normalize_card_excludes_don():
    raw = {"id": "don_1", "nome": "DON!! Card", "card_type": "DON!!"}
    assert normalize_card(raw) is None


def test_normalize_card_requires_core_fields():
    assert normalize_card({"id": None, "nome": "X", "card_type": "Event"}) is None
    assert normalize_card({"id": "OP01-001", "nome": None, "card_type": "Leader"}) is None
    assert normalize_card({"id": "OP01-001", "nome": "X", "card_type": None}) is None


def test_normalize_set():
    assert normalize_set({"id": "OP01", "nome": "Romance Dawn"}) == {
        "id": "OP01",
        "name": "Romance Dawn",
    }
    assert normalize_set({"id": None, "nome": "broken"}) is None
