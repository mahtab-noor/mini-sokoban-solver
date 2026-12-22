"""
Mini Sokoban Solver (Project P49) — Preset Mini Levels
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Built-in XSB puzzle suite (1 to 3 boxes, max 7x7) for testing,
             algorithm comparison, and demonstrating deadlock pruning.
"""

from __future__ import annotations

from typing import Any

PRESET_LEVELS: list[dict[str, Any]] = [
    {
        "id": "lvl_1_warmup",
        "name": "Level 1 — Warmup (1 Box)",
        "difficulty": "Easy",
        "boxes": 1,
        "xsb": "\n".join([
            "#####",
            "#   #",
            "#@$.#",
            "#   #",
            "#####",
        ]),
    },
    {
        "id": "lvl_2_detour",
        "name": "Level 2 — Wall Detour (1 Box)",
        "difficulty": "Easy",
        "boxes": 1,
        "xsb": "\n".join([
            "######",
            "#   .#",
            "# #$ #",
            "# @  #",
            "######",
        ]),
    },
    {
        "id": "lvl_3_two_box",
        "name": "Level 3 — Twin Push (2 Boxes)",
        "difficulty": "Medium",
        "boxes": 2,
        "xsb": "\n".join([
            "######",
            "#    #",
            "# @$ #",
            "# $. #",
            "#  . #",
            "######",
        ]),
    },
    {
        "id": "lvl_4_divider",
        "name": "Level 4 — Central Pillar (2 Boxes)",
        "difficulty": "Medium",
        "boxes": 2,
        "xsb": "\n".join([
            "#######",
            "#  .  #",
            "# $#$ #",
            "# .@  #",
            "#     #",
            "#######",
        ]),
    },
    {
        "id": "lvl_5_three_box",
        "name": "Level 5 — Triad Chamber (3 Boxes)",
        "difficulty": "Hard",
        "boxes": 3,
        "xsb": "\n".join([
            "#######",
            "#     #",
            "# .$. #",
            "# $#$ #",
            "# .@  #",
            "#     #",
            "#######",
        ]),
    },
    {
        "id": "lvl_6_corner_trap",
        "name": "Level 6 — Corner Deadlock (Unsolvable)",
        "difficulty": "Trap",
        "boxes": 1,
        "xsb": "\n".join([
            "#####",
            "#$  #",
            "# @.#",
            "#####",
        ]),
    },
]


def get_preset_levels() -> list[dict[str, Any]]:
    """Return a shallow copy of the built-in preset levels list."""
    return [dict(level) for level in PRESET_LEVELS]