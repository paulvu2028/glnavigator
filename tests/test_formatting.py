from glnavigator.db.cards import build_fts_query, format_card
from glnavigator.db.vectors import embedding_text
from glnavigator.retrieve.hybrid import reciprocal_rank_fusion


def test_reciprocal_rank_fusion_prefers_cards_in_both_lists():
    keyword = ["a", "b", "c"]
    semantic = ["b", "d"]
    fused = reciprocal_rank_fusion([keyword, semantic])
    ids = [card_id for card_id, _ in fused]
    assert ids[0] == "b"
    assert set(ids) == {"a", "b", "c", "d"}


def test_reciprocal_rank_fusion_ties_break_deterministically():
    fused = reciprocal_rank_fusion([["a", "b"], ["b", "a"]], k=60)
    scores = [score for _, score in fused]
    assert scores[0] == scores[1]
    assert [card_id for card_id, _ in fused] == ["a", "b"]


def test_reciprocal_rank_fusion_empty():
    assert reciprocal_rank_fusion([[], []]) == []


def test_build_fts_query_quotes_and_prefixes():
    assert build_fts_query("red blocker") == '"red"* "blocker"*'
    assert build_fts_query("9 lives") == '"9" "lives"*'
    assert build_fts_query("") == ""


def test_format_card_includes_stats_and_effect():
    card = {
        "id": "OP01-077",
        "name": "Perona",
        "color": "Blue",
        "card_type": "Character",
        "cost": 1,
        "power": 2000,
        "counter": 1000,
        "attribute": "Special",
        "effect_text": "[On Play] Look at 5 cards.",
        "sub_types": "Thriller Bark Pirates",
    }
    text = format_card(card)
    assert "[OP01-077] Perona" in text
    assert "cost 1" in text
    assert "power 2000" in text
    assert "counter 1000" in text
    assert "Types: Thriller Bark Pirates" in text
    assert "Effect: [On Play] Look at 5 cards." in text


def test_format_card_handles_missing_optionals():
    card = {
        "id": "OP01-029",
        "name": "Radical Beam!!",
        "color": "Red",
        "card_type": "Event",
        "cost": 1,
        "power": None,
        "counter": None,
        "attribute": None,
        "effect_text": "[Counter] +2000 power.",
        "sub_types": "Straw Hat Crew",
    }
    text = format_card(card)
    stats_section = text[text.index("(") : text.index(")") + 1]
    assert "power" not in stats_section
    assert "counter" not in stats_section


def test_embedding_text_composes_full_context():
    card = {
        "id": "OP01-077",
        "name": "Perona",
        "color": "Blue",
        "card_type": "Character",
        "cost": 1,
        "power": 2000,
        "counter": 1000,
        "attribute": "Special",
        "effect_text": "[On Play] Look at 5 cards.",
        "sub_types": "Thriller Bark Pirates",
    }
    text = embedding_text(card)
    assert "Perona" in text
    assert "cost 1" in text
    assert "Thriller Bark Pirates" in text
    assert "Effect: [On Play] Look at 5 cards." in text


def test_embedding_text_without_effect():
    card = {
        "id": "OP17-006",
        "name": "Kingdew",
        "color": "Red",
        "card_type": "Character",
        "cost": 7,
        "power": 8000,
        "counter": 2000,
        "attribute": "Strike",
        "effect_text": None,
        "sub_types": "Whitebeard Pirates",
    }
    text = embedding_text(card)
    assert "Effect:" not in text
    assert "Kingdew" in text
