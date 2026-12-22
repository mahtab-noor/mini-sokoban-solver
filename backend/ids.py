"""
Mini Sokoban Solver (Project P49) — Iterative Deepening Search (IDS)
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Runs repeated depth-limited DFS passes (limit = 1, 2, ...).
             Uses an explicit LIFO stack (no recursion limit issues) and
             per-iteration best-depth pruning to avoid cyclic re-expansion
             while still guaranteeing optimal minimum-move solutions.
"""

from __future__ import annotations

from time import perf_counter
from typing import Any

from backend.deadlocks import find_deadlock_corners, has_deadlock
from backend.sokoban import SokobanLevel, State, make_result

ALGO_ID = "ids"
ALGO_NAME = "IDS (Iterative Deepening)"


def solve_ids(
    level: SokobanLevel,
    *,
    use_deadlocks: bool = True,
    max_depth: int = 40,
    max_nodes: int = 250_000,
    time_limit_s: float = 8.0,
) -> dict[str, Any]:
    """Solve level using Iterative Deepening Search and return a standardized result."""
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

    total_expanded = 0

    for limit in range(1, max_depth + 1):
        # Stack entries: (state, current_depth, action_path)
        stack: list[tuple[State, int, str]] = [(start, 0, "")]
        best_depth: dict[State, int] = {}
        cutoff = False

        while stack:
            if total_expanded >= max_nodes:
                return make_result(
                    algorithm=ALGO_ID,
                    algorithm_name=ALGO_NAME,
                    solved=False,
                    status="limit_reached",
                    actions="",
                    nodes_expanded=total_expanded,
                    time_ms=(perf_counter() - start_time) * 1000.0,
                    use_deadlocks=use_deadlocks,
                    message=f"Stopped at depth limit {limit} after node limit ({max_nodes:,}).",
                )

            if (perf_counter() - start_time) >= time_limit_s:
                return make_result(
                    algorithm=ALGO_ID,
                    algorithm_name=ALGO_NAME,
                    solved=False,
                    status="limit_reached",
                    actions="",
                    nodes_expanded=total_expanded,
                    time_ms=(perf_counter() - start_time) * 1000.0,
                    use_deadlocks=use_deadlocks,
                    message=f"Stopped at depth limit {limit} after time limit ({time_limit_s:.1f}s).",
                )

            current, depth, path = stack.pop()

            # Allow re-expanding a state only when reached at a strictly shallower depth.
            prev_best = best_depth.get(current)
            if prev_best is not None and depth >= prev_best:
                continue
            best_depth[current] = depth
            total_expanded += 1

            if level.is_goal(current):
                return make_result(
                    algorithm=ALGO_ID,
                    algorithm_name=ALGO_NAME,
                    solved=True,
                    status="solved",
                    actions=path,
                    nodes_expanded=total_expanded,
                    time_ms=(perf_counter() - start_time) * 1000.0,
                    use_deadlocks=use_deadlocks,
                    optimal=True,
                )

            if depth == limit:
                # Only continue to deeper iterations if an unseen branch exists past this depth.
                for next_state, _, _ in level.iter_neighbors(current, forbidden):
                    if next_state not in best_depth:
                        cutoff = True
                        break
                continue

            next_depth = depth + 1
            neighbors = list(level.iter_neighbors(current, forbidden))
            # Push in reverse order so u, d, l, r are popped in natural order.
            for next_state, action, _ in reversed(neighbors):
                nb_best = best_depth.get(next_state)
                if nb_best is None or next_depth < nb_best:
                    stack.append((next_state, next_depth, path + action))

        if not cutoff:
            return make_result(
                algorithm=ALGO_ID,
                algorithm_name=ALGO_NAME,
                solved=False,
                status="unsolvable",
                actions="",
                nodes_expanded=total_expanded,
                time_ms=(perf_counter() - start_time) * 1000.0,
                use_deadlocks=use_deadlocks,
                message="Search space exhausted with no valid solution.",
            )

    return make_result(
        algorithm=ALGO_ID,
        algorithm_name=ALGO_NAME,
        solved=False,
        status="limit_reached",
        actions="",
        nodes_expanded=total_expanded,
        time_ms=(perf_counter() - start_time) * 1000.0,
        use_deadlocks=use_deadlocks,
        message=f"No solution found within maximum depth limit ({max_depth}).",
    )