from glnavigator.config import DB_PATH
from glnavigator.db.cards import connect, keyword_search
from glnavigator.db.vectors import get_vector_store

RRF_K = 60


def reciprocal_rank_fusion(
    result_lists: list[list[str]],
    k: int = RRF_K,
) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for results in result_lists:
        for rank, card_id in enumerate(results, start=1):
            scores[card_id] = scores.get(card_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))


def hybrid_search(
    query: str,
    k: int = 8,
    keyword_k: int = 20,
    semantic_k: int = 20,
    db_path=DB_PATH,
    color: str | None = None,
    card_type: str | None = None,
    cost_max: int | None = None,
) -> list[dict]:
    conn = connect(db_path)
    try:
        keyword_hits = keyword_search(
            conn, query, limit=keyword_k, color=color, card_type=card_type, cost_max=cost_max
        )
    finally:
        conn.close()

    try:
        semantic_hits = get_vector_store().search(query, limit=semantic_k)
    except ConnectionError:
        # Local keyword search remains available when Ollama is offline.
        semantic_hits = []

    fused = reciprocal_rank_fusion(
        [[hit["id"] for hit in keyword_hits], [hit["id"] for hit in semantic_hits]]
    )[:k]
    if not fused:
        return []

    fused_ids = [card_id for card_id, _ in fused]
    conn = connect(db_path)
    try:
        placeholders = ",".join("?" for _ in fused_ids)
        rows = conn.execute(
            f"SELECT * FROM cards WHERE id IN ({placeholders})", fused_ids
        ).fetchall()
    finally:
        conn.close()
    cards_by_id = {row["id"]: dict(row) for row in rows}

    results = []
    for rank, (card_id, score) in enumerate(fused, start=1):
        card = cards_by_id.get(card_id)
        if card is None:
            continue
        card["rrf_score"] = round(score, 5)
        card["rank"] = rank
        results.append(card)
    return results
