"""
Mini Sokoban Solver (Project P49) — Greedy Best-First Search (GBFS)
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Informed search prioritizing f(n) = h(n) (Manhattan distance).
             Typically expands very few nodes quickly, but ignores path cost
             g(n) so solutions are NOT guaranteed to be shortest.
"""

from __future__ import annotations

import heapq
from itertools import count
from time import perf_counter
from typing import Any

from backend.deadlocks import find_deadlock_corners, has_deadlock
from backend.heuristics import manhattan_heuristic
from backend.sokoban import SokobanLevel, State, make_result

ALGO_ID = "gbfs"
ALGO_NAME = "GBFS (Greedy Best-First)"


def _reconstruct_path(
    parent: dict[State, tuple[State | None, str]],
    goal_state: State,
) -> str:
    """Walk backward through the parent map to rebuild the LURD action string."""
    actions: list[str] = []
    cur: State | None = goal_state

    while cur is not None:
        prev, action = parent[cur]
        if prev is not None:
            actions.append(action)
        cur = prev

    actions.reverse()
    return "".join(actions)


def solve_gbfs(
    level: SokobanLevel,
    *,
    use_deadlocks: bool = True,
    max_nodes: int = 100_000,
    time_limit_s: float = 8.0,
) -> dict[str, Any]:
    """Solve level using Greedy Best-First Search and return a standardized result."""
    start_time = perf_counter()
    start = level.initial_state
    forbidden = find_deadlock_corners(level) if use_deadlocks else None

    if level.is_goal(start):
        return make_result(
            algorithm=ALGO_ID,
            algorithm_name=ALGO_NAME,
            solved=True,
            status="solved",
            actions="",
            nodes_expanded=0,
            time_ms=(perf_counter() - start_time) * 1000.0,
            use_deadlocks=use_deadlocks,
            optimal=False,
            message="Puzzle is already solved.",
        )

    if forbidden and has_deadlock(start[1], forbidden):
        return make_result(
            algorithm=ALGO_ID,
            algorithm_name=ALGO_NAME,
            solved=False,
            status="unsolvable",
            actions="",
            nodes_expanded=0,
            time_ms=(perf_counter() - start_time) * 1000.0,
            use_deadlocks=use_deadlocks,
            message="Initial state already has a box trapped in a non-goal corner.",
        )

    tie = count()
    h0 = manhattan_heuristic(start, level.goals)
    # Priority tuple: (h(n), insertion counter, state)
    frontier: list[tuple[int, int, State]] = [(h0, next(tie), start)]
    parent: dict[State, tuple[State | None, str]] = {start: (None, "")}
    nodes_expanded = 0

    while frontier:
        if nodes_expanded >= max_nodes:
            return make_result(
                algorithm=ALGO_ID,
                algorithm_name=ALGO_NAME,
                solved=False,
                status="limit_reached",
                actions="",
                nodes_expanded=nodes_expanded,
                time_ms=(perf_counter() - start_time) * 1000.0,
                use_deadlocks=use_deadlocks,
                message=f"Stopped after reaching node limit ({max_nodes:,}).",
            )

        if (perf_counter() - start_time) >= time_limit_s:
            return make_result(
                algorithm=ALGO_ID,
                algorithm_name=ALGO_NAME,
                solved=False,
                status="limit_reached",
                actions="",
                nodes_expanded=nodes_expanded,
                time_ms=(perf_counter() - start_time) * 1000.0,
                use_deadlocks=use_deadlocks,
                message=f"Stopped after reaching time limit ({time_limit_s:.1f}s).",
            )

        _, _, current = heapq.heappop(frontier)
        nodes_expanded += 1

        if level.is_goal(current):
            return make_result(
                algorithm=ALGO_ID,
                algorithm_name=ALGO_NAME,
                solved=True,
                status="solved",
                actions=_reconstruct_path(parent, current),
                nodes_expanded=nodes_expanded,
                time_ms=(perf_counter() - start_time) * 1000.0,
                use_deadlocks=use_deadlocks,
                optimal=False,
            )

        for next_state, action, _ in level.iter_neighbors(current, forbidden):
            if next_state not in parent:
                parent[next_state] = (current, action)
                h_val = manhattan_heuristic(next_state, level.goals)
                heapq.heappush(frontier, (h_val, next(tie), next_state))

    return make_result(
        algorithm=ALGO_ID,
        algorithm_name=ALGO_NAME,
        solved=False,
        status="unsolvable",
        actions="",
        nodes_expanded=nodes_expanded,
        time_ms=(perf_counter() - start_time) * 1000.0,
        use_deadlocks=use_deadlocks,
        message="Search space exhausted with no valid solution.",
    )