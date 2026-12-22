"""
Mini Sokoban Solver (Project P49) — Admissible Manhattan Heuristic
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Computes the relaxed sum of minimum Manhattan distances from each
             box to its nearest goal. Since each push moves one box by 1 tile
             and costs 1 move, this h(n) is admissible and consistent for A*.
"""

from __future__ import annotations

from backend.sokoban import Coord, State


def manhattan_distance(a: Coord, b: Coord) -> int:
    """Return the grid (L1 / taxicab) distance between two tiles."""
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def manhattan_heuristic(state: State, goals: frozenset[Coord]) -> int:
    """Estimate remaining moves using sum of min box-to-goal Manhattan distances."""
    boxes = state[1]
    if not boxes or not goals:
        return 0

    total = 0
    for box in boxes:
        total += min(manhattan_distance(box, goal) for goal in goals)
    return total