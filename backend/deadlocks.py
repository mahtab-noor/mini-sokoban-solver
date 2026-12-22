"""
Mini Sokoban Solver (Project P49) — Static Corner Deadlock Detector
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Detects static non-goal corner tiles where a box can never be
             pushed out, powering the Deadlock Pruning ON/OFF toggle in the UI.
"""

from __future__ import annotations

from backend.sokoban import Coord, SokobanLevel


def _is_blocked(level: SokobanLevel, row: int, col: int) -> bool:
    """Return True if (row, col) is a wall or outside the board bounds."""
    return not level.in_bounds(row, col) or (row, col) in level.walls


def find_deadlock_corners(level: SokobanLevel) -> frozenset[Coord]:
    """Precompute all non-goal corner tiles where a box is permanently stuck."""
    deadlocks: set[Coord] = set()

    for r in range(level.rows):
        for c in range(level.cols):
            pos = (r, c)
            if pos in level.walls or pos in level.goals:
                continue

            up_blocked = _is_blocked(level, r - 1, c)
            down_blocked = _is_blocked(level, r + 1, c)
            left_blocked = _is_blocked(level, r, c - 1)
            right_blocked = _is_blocked(level, r, c + 1)

            if (up_blocked or down_blocked) and (left_blocked or right_blocked):
                deadlocks.add(pos)

    return frozenset(deadlocks)


def has_deadlock(
    boxes: frozenset[Coord],
    deadlock_cells: frozenset[Coord],
) -> bool:
    """Return True if any box currently rests on a static deadlock corner."""
    return not boxes.isdisjoint(deadlock_cells)