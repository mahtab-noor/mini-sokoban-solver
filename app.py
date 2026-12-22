"""
Mini Sokoban Solver (Project P49) — Flask Web Application
Course:      Artificial Intelligence Lab (AL351), University of Central Punjab
Group:       G19 (Section E20) | Members: Mahtab Noor, Alman Aman
Description: Serves the browser UI and exposes REST API endpoints connecting
             the frontend to the Python AI search backend:
               - GET  /             -> templates/index.html
               - GET  /api/levels   -> preset mini Sokoban levels
               - POST /api/solve    -> run one selected algorithm
               - POST /api/compare  -> benchmark all 4 algorithms on one board
"""

from __future__ import annotations

from typing import Any, Callable

from flask import Flask, Response, jsonify, render_template, request

from backend.astar import solve_astar
from backend.bfs import solve_bfs
from backend.gbfs import solve_gbfs
from backend.ids import solve_ids
from backend.levels import get_preset_levels
from backend.sokoban import SokobanLevel, parse_xsb, verify_solution

SolverFn = Callable[..., dict[str, Any]]

SOLVERS: dict[str, SolverFn] = {
    "bfs": solve_bfs,
    "ids": solve_ids,
    "gbfs": solve_gbfs,
    "astar": solve_astar,
}

ALGORITHM_ORDER: tuple[str, ...] = ("bfs", "ids", "gbfs", "astar")

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # 64 KB safety limit for JSON requests


@app.after_request
def add_security_headers(response: Response) -> Response:
    """Attach basic browser hardening headers to every HTTP response."""
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


def _run_solver(
    algorithm: str,
    level: SokobanLevel,
    use_deadlocks: bool,
) -> dict[str, Any]:
    """Execute one solver and independently verify any returned solution."""
    result = SOLVERS[algorithm](level, use_deadlocks=use_deadlocks)
    if result.get("solved"):
        is_valid, reason = verify_solution(level, result.get("actions", ""))
        if not is_valid:
            result["solved"] = False
            result["status"] = "error"
            result["actions"] = ""
            result["total_moves"] = 0
            result["total_pushes"] = 0
            result["optimal"] = None
            result["message"] = f"Internal verification failed: {reason}"
    return result


def _parse_common_payload() -> tuple[
    SokobanLevel | None,
    bool | None,
    dict[str, Any] | None,
    tuple[Response, int] | None,
]:
    """Validate incoming JSON body shared by /api/solve and /api/compare."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return None, None, None, (jsonify({"error": "Request body must be valid JSON."}), 400)

    raw_xsb = payload.get("xsb")
    if not isinstance(raw_xsb, str) or not raw_xsb.strip():
        return None, None, None, (jsonify({"error": "Missing or empty 'xsb' grid string."}), 400)

    use_deadlocks = payload.get("use_deadlocks", True)
    if not isinstance(use_deadlocks, bool):
        return None, None, None, (
            jsonify({"error": "'use_deadlocks' must be a boolean (true/false)."}),
            400,
        )

    try:
        level = parse_xsb(raw_xsb)
    except ValueError as exc:
        return None, None, None, (jsonify({"error": str(exc)}), 400)

    return level, use_deadlocks, payload, None


@app.get("/")
def index() -> str:
    """Serve the main Mini Sokoban Solver web interface."""
    return render_template("index.html")


@app.get("/api/levels")
def api_levels() -> Response:
    """Return built-in preset mini Sokoban levels."""
    return jsonify({"levels": get_preset_levels()})


@app.post("/api/solve")
def api_solve() -> tuple[Response, int]:
    """Solve the submitted XSB puzzle with one chosen AI search algorithm."""
    level, use_deadlocks, payload, err = _parse_common_payload()
    if err is not None:
        return err

    assert level is not None and use_deadlocks is not None and payload is not None

    algorithm = payload.get("algorithm")
    if not isinstance(algorithm, str) or algorithm not in SOLVERS:
        allowed = ", ".join(ALGORITHM_ORDER)
        return jsonify({"error": f"Unknown algorithm. Choose one of: {allowed}."}), 400

    result = _run_solver(algorithm, level, use_deadlocks)
    return jsonify(result), 200


@app.post("/api/compare")
def api_compare() -> tuple[Response, int]:
    """Run BFS, IDS, GBFS, and A* on the same puzzle for side-by-side comparison."""
    level, use_deadlocks, _, err = _parse_common_payload()
    if err is not None:
        return err

    assert level is not None and use_deadlocks is not None

    results = [_run_solver(algo, level, use_deadlocks) for algo in ALGORITHM_ORDER]
    return jsonify({"results": results}), 200


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)