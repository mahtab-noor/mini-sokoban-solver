"""
Mini Sokoban Solver (Project P49) — A* Search (Manhattan Heuristic)
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Informed search prioritizing f(n) = g(n) + h(n). Because the
             Manhattan heuristic is admissible and consistent under unit
             move cost, A* guarantees optimal minimum-move solutions while
             expanding far fewer nodes than BFS.
"""

from __future__ import annotations

import heapq
from itertools import count
from time import perf_counter
from typing import Any

from backend.deadlocks import find_deadlock_corners, has_deadlock
from backend.heuristics import manhattan_heuristic
from backend.sokoban import SokobanLevel, State, make_result

ALGO_ID = "astar"
ALGO_NAME = "A* Search (Manhattan h)"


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


def solve_astar(
    level: SokobanLevel,
    *,
    use_deadlocks: bool = True,
    max_nodes: int = 150_000,
    time_limit_s: float = 8.0,
) -> dict[str, Any]:
    """Solve level using A* Search and return a standardized result."""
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
            optimal=True,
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
    # Priority tuple: (f = g + h, h tie-breaker, insertion counter, g, state)
    frontier: list[tuple[int, int, int, int, State]] = [(h0, h0, next(tie), 0, start)]
    best_g: dict[State, int] = {start: 0}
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

        _, _, _, g, current = heapq.heappop(frontier)

        # Skip stale heap entries replaced by a shorter path to this state.
        if g > best_g.get(current, g):
            continue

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
                optimal=True,
            )

        tentative_g = g + 1
        for next_state, action, _ in level.iter_neighbors(current, forbidden):
            prev_g = best_g.get(next_state)
            if prev_g is None or tentative_g < prev_g:
                best_g[next_state] = tentative_g
                parent[next_state] = (current, action)
                h_val = manhattan_heuristic(next_state, level.goals)
                f_val = tentative_g + h_val
                heapq.heappush(frontier, (f_val, h_val, next(tie), tentative_g, next_state))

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