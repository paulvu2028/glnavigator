import itertools

import pytest

from glnavigator.odds import (
    expected_copies,
    odds_for_samples,
    p_at_least_one,
    rough_estimate,
    validate,
)


def brute_force_p_at_least_one(copies: int, pool: int, sample: int) -> float:
    deck = ["C"] * copies + ["x"] * (pool - copies)
    hits = 0
    total = 0
    for combo in itertools.combinations(deck, sample):
        total += 1
        if "C" in combo:
            hits += 1
    return hits / total


@pytest.mark.parametrize(
    ("copies", "pool", "sample"),
    [
        (1, 3, 2),
        (2, 4, 2),
        (1, 10, 1),
        (2, 10, 3),
        (3, 12, 5),
        (2, 34, 4),
        (4, 45, 5),
        (1, 8, 8),
        (2, 8, 7),
        (5, 20, 10),
    ],
)
def test_p_at_least_one_matches_brute_force(copies, pool, sample):
    assert p_at_least_one(copies, pool, sample) == pytest.approx(
        brute_force_p_at_least_one(copies, pool, sample)
    )


def test_p_at_least_one_closed_forms():
    assert p_at_least_one(2, 4, 2) == pytest.approx(5 / 6)
    assert p_at_least_one(1, 10, 1) == pytest.approx(0.1)
    assert p_at_least_one(2, 4, 4) == 1.0
    assert p_at_least_one(0, 40, 5) == 0.0
    assert p_at_least_one(3, 40, 0) == 0.0
    assert p_at_least_one(1, 1, 1) == 1.0
    assert p_at_least_one(0, 0, 0) == 0.0


def test_degenerate_pool_with_remaining_copies_is_invalid():
    for fn in (p_at_least_one, rough_estimate, expected_copies):
        with pytest.raises(ValueError, match="exceed the unknown pool"):
            fn(2, 0, 0)


def test_rough_estimate_is_close_when_sample_small():
    rough = rough_estimate(2, 34, 4)
    exact = p_at_least_one(2, 34, 4)
    assert rough == pytest.approx(1 - (32 / 34) ** 4)
    assert abs(rough - exact) < 0.01


def test_rough_estimate_bounds():
    assert rough_estimate(0, 34, 4) == 0.0
    assert rough_estimate(2, 34, 0) == 0.0
    assert rough_estimate(1, 2, 2) == pytest.approx(0.75)


def test_expected_copies():
    assert expected_copies(2, 34, 4) == pytest.approx(8 / 34)
    assert expected_copies(4, 50, 5) == pytest.approx(0.4)


def test_validate_rejects_inconsistent_state():
    with pytest.raises(ValueError, match="exceed the unknown pool"):
        validate(5, 4)
    with pytest.raises(ValueError, match="sample cannot exceed"):
        validate(2, 4, 6)
    with pytest.raises(ValueError, match="copies must be 0 or more"):
        validate(-1, 10)
    with pytest.raises(ValueError, match="pool must be 0 or more"):
        validate(0, -1)
    with pytest.raises(ValueError, match="sample must be 0 or more"):
        validate(1, 10, -2)


def test_validate_accepts_boundary_cases():
    validate(0, 0, 0)
    validate(4, 4, 4)
    validate(0, 50, 50)


def test_odds_for_samples_batches_all_samples():
    result = odds_for_samples(2, 34, {"hand": 4, "next2": 2, "life": 3})
    assert result["copies"] == 2
    assert result["pool"] == 34
    assert result["per_card"] == pytest.approx(2 / 34)
    assert set(result["samples"]) == {"hand", "next2", "life"}
    for values in result["samples"].values():
        assert set(values) == {"at_least_one", "expected", "rough"}
    assert result["samples"]["hand"]["at_least_one"] == pytest.approx(
        p_at_least_one(2, 34, 4)
    )
    assert result["samples"]["next2"]["expected"] == pytest.approx(4 / 34)


def test_odds_for_samples_zero_pool():
    result = odds_for_samples(0, 0, {"hand": 0})
    assert result["per_card"] == 0.0
    assert result["samples"]["hand"]["at_least_one"] == 0.0
