"""Assign target dates, never individual rows at random."""

import pandas as pd

CUTOFF = pd.Timestamp("2024-04-19")
TEST = pd.Timestamp("2025-06-25")


def split_dates(dates):
    return {
        "train": dates < CUTOFF,
        "validation": (dates >= CUTOFF) & (dates < TEST),
        "test": dates >= TEST,
    }
