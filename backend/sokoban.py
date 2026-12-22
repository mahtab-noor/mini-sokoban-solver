"""
Mini Sokoban Solver (Project P49) — Core Model, Parser & Verifier
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Parses and validates XSB Sokoban grids, represents search states
             immutably for safe hashing, generates legal walk/push neighbors,
             verifies LURD solutions, and formats consistent API results.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterator

Coord = tuple[int, int]
State = tuple[Coord, frozenset[Coord]]

VALID_XSB_CHARS: frozenset[str] = frozenset({"#", " ", "@", "+", "$", ".", "*"})

# (row_delta, col_delta, walk_action, push_action) in standard LURD notation
DIRECTIONS: tuple[tuple[int, int, str, str], ...] = (
    (-1, 0, "u", "U"),
    (1, 0, "d", "D"),
    (0, -1, "l", "L"),
    (0, 1, "r", "R"),
)

MAX_ROWS = 20
MAX_COLS = 20


@dataclass(frozen=True)
class SokobanLevel:
    """Immutable representation of a parsed Sokoban puzzle board."""

    rows: int
    cols: int
    walls: frozenset[Coord]
    goals: frozenset[Coord]
    initial_player: Coord
    initial_boxes: frozenset[Coord]
    normalized_xsb: str

    @property
    def initial_state(self) -> State:
        """Return the starting (player_pos, boxes) search state."""
        return (self.initial_player, self.initial_boxes)

    def in_bounds(self, row: int, col: int) -> bool:
        """Return True when (row, col) lies within the padded grid bounds."""
        return 0 <= row < self.rows and 0 <= col < self.cols

    def is_wall(self, pos: Coord) -> bool:
        """Return True when the tile at pos is a wall."""
        return pos in self.walls

    def is_goal(self, state: State) -> bool:
        """Return True when every box occupies a goal tile."""
        return state[1] == self.goals

    def iter_neighbors(
        self,
        state: State,
        forbidden_box_cells: frozenset[Coord] | None = None,
    ) -> Iterator[tuple[State, str, bool]]:
        """Yield legal successor (next_state, action_char, is_push) tuples.

        If forbidden_box_cells is supplied, pushes moving a box onto any
        cell in that set are skipped (used for static deadlock pruning).
        """
        (pr, pc), boxes = state

        for dr, dc, walk_char, push_char in DIRECTIONS:
            nr, nc = pr + dr, pc + dc
            next_pos = (nr, nc)

            if not self.in_bounds(nr, nc) or next_pos in self.walls:
                continue

            if next_pos in boxes:
                br, bc = nr + dr, nc + dc
                box_dest = (br, bc)

                if (
                    not self.in_bounds(br, bc)
                    or box_dest in self.walls
                    or box_dest in boxes
                ):
                    continue

                if forbidden_box_cells and box_dest in forbidden_box_cells:
                    continue

                new_boxes = (boxes - {next_pos}) | {box_dest}
                yield ((next_pos, new_boxes), push_char, True)
            else:
                yield ((next_pos, boxes), walk_char, False)


def parse_xsb(raw_text: str) -> SokobanLevel:
    """Parse and validate a plain-text XSB Sokoban puzzle string.

    Raises ValueError with a descriptive message when validation fails.
    """
    if not isinstance(raw_text, str):
        raise ValueError("Grid input must be plain text.")

    raw_lines = raw_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")

    # Trim only outer blank lines so interior row spacing stays intact.
    while raw_lines and not raw_lines[0].strip():
        raw_lines.pop(0)
    while raw_lines and not raw_lines[-1].strip():
        raw_lines.pop()

    if not raw_lines:
        raise ValueError("Grid is empty. Provide a valid XSB Sokoban level.")

    rows = len(raw_lines)
    cols = max(len(line) for line in raw_lines)

    if rows > MAX_ROWS or cols > MAX_COLS:
        raise ValueError(
            f"Grid is too large ({rows}x{cols}). Maximum supported size is {MAX_ROWS}x{MAX_COLS}."
        )

    walls: set[Coord] = set()
    goals: set[Coord] = set()
    boxes: set[Coord] = set()
    player: Coord | None = None
    normalized_lines: list[str] = []

    for r, line in enumerate(raw_lines):
        padded = line.ljust(cols, " ")
        normalized_lines.append(padded)

        for c, ch in enumerate(padded):
            if ch not in VALID_XSB_CHARS:
                raise ValueError(
                    f"Invalid character '{ch}' at row {r + 1}, col {c + 1}. "
                    "Use only #, space, @, +, $, ., *."
                )

            pos = (r, c)
            if ch == "#":
                walls.add(pos)
            elif ch == "@":
                if player is not None:
                    raise ValueError("Grid must contain exactly one player (@ or +).")
                player = pos
            elif ch == "+":
                if player is not None:
                    raise ValueError("Grid must contain exactly one player (@ or +).")
                player = pos
                goals.add(pos)
            elif ch == "$":
                boxes.add(pos)
            elif ch == ".":
                goals.add(pos)
            elif ch == "*":
                boxes.add(pos)
                goals.add(pos)

    if player is None:
        raise ValueError("Grid is missing a player (@ or +).")
    if not boxes:
        raise ValueError("Grid must include at least one box ($ or *).")
    if len(boxes) != len(goals):
        raise ValueError(
            f"Box count ({len(boxes)}) must equal goal count ({len(goals)})."
        )

    return SokobanLevel(
        rows=rows,
        cols=cols,
        walls=frozenset(walls),
        goals=frozenset(goals),
        initial_player=player,
        initial_boxes=frozenset(boxes),
        normalized_xsb="\n".join(normalized_lines),
    )


def count_pushes(actions: str) -> int:
    """Count box pushes in a LURD action string (uppercase letters)."""
    return sum(1 for ch in actions if ch.isupper())


def verify_solution(level: SokobanLevel, actions: str) -> tuple[bool, str]:
    """Replay a LURD action string on level and verify it reaches the goal."""
    if not isinstance(actions, str):
        return False, "Action sequence must be a string."

    dir_lookup = {walk: (dr, dc, False) for dr, dc, walk, _ in DIRECTIONS}
    dir_lookup.update({push: (dr, dc, True) for dr, dc, _, push in DIRECTIONS})

    player = level.initial_player
    boxes = set(level.initial_boxes)

    for step, ch in enumerate(actions, start=1):
        entry = dir_lookup.get(ch)
        if entry is None:
            return False, f"Invalid action symbol '{ch}' at step {step}."

        dr, dc, is_push = entry
        nr, nc = player[0] + dr, player[1] + dc
        next_pos = (nr, nc)

        if not level.in_bounds(nr, nc) or next_pos in level.walls:
            return False, f"Step {step} ('{ch}') moves into a wall or outside the board."

        if is_push:
            if next_pos not in boxes:
                return False, f"Step {step} ('{ch}') attempts to push without a box."
            br, bc = nr + dr, nc + dc
            box_dest = (br, bc)
            if (
                not level.in_bounds(br, bc)
                or box_dest in level.walls
                or box_dest in boxes
            ):
                return False, f"Step {step} ('{ch}') pushes a box into a blocked tile."
            boxes.remove(next_pos)
            boxes.add(box_dest)
        elif next_pos in boxes:
            return False, f"Step {step} ('{ch}') walks into a box without pushing."

        player = next_pos

    if frozenset(boxes) != level.goals:
        return False, "Action sequence ended without all boxes on goal tiles."

    return True, "Valid solution."


def make_result(
    *,
    algorithm: str,
    algorithm_name: str,
    solved: bool,
    status: str,
    actions: str,
    nodes_expanded: int,
    time_ms: float,
    use_deadlocks: bool,
    optimal: bool | None = None,
    message: str = "",
) -> dict[str, Any]:
    """Build a consistent JSON-serializable result dictionary for Flask and the UI."""
    return {
        "algorithm": algorithm,
        "algorithm_name": algorithm_name,
        "solved": bool(solved),
        "status": status,
        "actions": actions if solved else "",
        "total_moves": len(actions) if solved else 0,
        "total_pushes": count_pushes(actions) if solved else 0,
        "nodes_expanded": int(nodes_expanded),
        "time_ms": round(float(time_ms), 2),
        "use_deadlocks": bool(use_deadlocks),
        "optimal": optimal if solved else None,
        "message": message,
    }