"""ProcessManager: the shared spawn/stdin/limits/kill abstraction."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import psutil

from app.services.process_manager import ProcessLimits, ProcessManager, minimal_env

PY = sys.executable


def _run(tmp_path: Path, code: str, *, stdin: bytes = b"", timeout: float = 5, out_limit: int = 64 * 1024,
         mem: int | None = None, env: dict[str, str] | None = None):
    return ProcessManager().run(
        [PY, "-c", code],
        cwd=tmp_path,
        env=env or minimal_env(),
        stdin=stdin,
        limits=ProcessLimits(timeout_s=timeout, output_limit_bytes=out_limit, memory_limit_bytes=mem),
    )


def test_captures_stdout_stderr_and_exit_code(tmp_path: Path) -> None:
    r = _run(tmp_path, "import sys; print('out'); print('err', file=sys.stderr); sys.exit(3)")
    assert r.stdout.strip() == b"out"
    assert r.stderr.strip() == b"err"
    assert r.exit_code == 3
    assert not r.timed_out and not r.output_limit_exceeded


def test_feeds_stdin(tmp_path: Path) -> None:
    r = _run(tmp_path, "print(input()[::-1])", stdin=b"abc\n")
    assert r.stdout.strip() == b"cba"


def test_infinite_loop_is_killed_at_deadline(tmp_path: Path) -> None:
    started = time.monotonic()
    r = _run(tmp_path, "while True: pass", timeout=1)
    assert r.timed_out
    assert time.monotonic() - started < 5


def test_infinite_output_is_capped_and_killed(tmp_path: Path) -> None:
    r = _run(tmp_path, "while True: print('spam')", out_limit=4096, timeout=10)
    assert r.output_limit_exceeded
    assert not r.timed_out
    assert len(r.stdout) + len(r.stderr) <= 4096


def test_memory_watchdog_kills_process(tmp_path: Path) -> None:
    r = _run(tmp_path, "x = b'\\x01' * (400 * 1024 * 1024); import time; time.sleep(5)",
             mem=128 * 1024 * 1024, timeout=10)
    assert r.memory_limit_exceeded or r.exit_code != 0  # killed by watchdog, or MemoryError


def test_child_processes_do_not_survive_timeout(tmp_path: Path) -> None:
    marker = tmp_path / "child.pid"
    code = (
        "import subprocess, sys, time\n"
        f"p = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])\n"
        f"open(r'{marker}', 'w').write(str(p.pid))\n"
        "time.sleep(60)\n"
    )
    env = minimal_env({"PATH": os.path.dirname(PY)})
    r = _run(tmp_path, code, timeout=2, env=env)
    assert r.timed_out
    child_pid = int(marker.read_text())
    time.sleep(0.5)
    assert not psutil.pid_exists(child_pid) or psutil.Process(child_pid).status() == psutil.STATUS_ZOMBIE


def test_host_environment_is_not_inherited(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("SUPER_SECRET_TOKEN", "hunter2")
    r = _run(tmp_path, "import os; print(os.environ.get('SUPER_SECRET_TOKEN', 'absent'))")
    assert r.stdout.strip() == b"absent"


def test_program_closing_stdin_early_is_handled(tmp_path: Path) -> None:
    r = _run(tmp_path, "import sys; sys.stdin.close(); print('ok')", stdin=b"x" * 200_000)
    assert r.stdout.strip() == b"ok"
    assert r.exit_code == 0


def _run_with_pids(tmp_path: Path, code: str, pids: int):
    from app.services.sandbox.base import ResourceLimits
    from app.services.sandbox.local_sandbox import _posix_limits

    limits = ResourceLimits(timeout_s=5, memory_mb=256, cpu=1, pids=pids, output_limit_bytes=64 * 1024,
                            file_size_bytes=1024 * 1024, workspace_writable=True)
    return ProcessManager().run(
        [PY, "-c", code], cwd=tmp_path, env=minimal_env(), stdin=b"",
        limits=ProcessLimits(timeout_s=5, output_limit_bytes=64 * 1024, memory_limit_bytes=None),
        preexec_fn=_posix_limits(limits),
    )


THREADS = """
import threading, time, sys
n = int(sys.argv[1]) if len(sys.argv) > 1 else {n}
ts = [threading.Thread(target=time.sleep, args=(1,)) for _ in range(n)]
started = 0
try:
    for t in ts: t.start(); started += 1
except RuntimeError:
    pass
print(started)
"""


def test_process_budget_is_on_top_of_the_users_other_threads(tmp_path: Path) -> None:
    # Regression: the cap used to count the whole desktop session, so Node could not start its threads.
    r = _run_with_pids(tmp_path, THREADS.format(n=20), pids=128)
    assert r.stdout.strip() == b"20"


def test_process_budget_still_stops_runaway_threads(tmp_path: Path) -> None:
    r = _run_with_pids(tmp_path, THREADS.format(n=200), pids=16)
    assert int(r.stdout.strip()) < 200
