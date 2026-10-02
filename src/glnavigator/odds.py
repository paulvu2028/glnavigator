"""Hypergeometric odds for unseen card copies in an unknown pool."""

import math


def validate(copies: int, pool: int, sample: int | None = None) -> None:
    if copies < 0:
        raise ValueError("copies must be 0 or more")
    if pool < 0:
        raise ValueError("pool must be 0 or more")
    if copies > pool:
        raise ValueError("remaining copies cannot exceed the unknown pool")
    if sample is not None and sample < 0:
        raise ValueError("sample must be 0 or more")
    if sample is not None and sample > pool:
        raise ValueError("sample cannot exceed the unknown pool")


def p_at_least_one(copies: int, pool: int, sample: int) -> float:
    validate(copies, pool, sample)
    if copies == 0 or sample == 0 or pool == 0:
        return 0.0
    if sample >= pool:
        return 1.0
    misses = math.comb(pool - copies, sample)
    total = math.comb(pool, sample)
    return 1.0 - misses / total


def expected_copies(copies: int, pool: int, sample: int) -> float:
    validate(copies, pool, sample)
    if pool == 0:
        return 0.0
    return copies * sample / pool


def rough_estimate(copies: int, pool: int, sample: int) -> float:
    validate(copies, pool, sample)
    if copies == 0 or sample == 0 or pool == 0:
        return 0.0
    return 1.0 - (1.0 - copies / pool) ** sample


def odds_for_samples(copies: int, pool: int, samples: dict[str, int]) -> dict:
    for sample in samples.values():
        validate(copies, pool, sample)
    per_card = copies / pool if pool else 0.0
    evaluated = {}
    for name, sample in samples.items():
        evaluated[name] = {
            "at_least_one": p_at_least_one(copies, pool, sample),
            "expected": expected_copies(copies, pool, sample),
            "rough": rough_estimate(copies, pool, sample),
        }
    return {
        "copies": copies,
        "pool": pool,
        "per_card": per_card,
        "samples": evaluated,
    }
