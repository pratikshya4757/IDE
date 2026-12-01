"""
UNSAFE local sandbox — development only.

Runs user programs as ordinary host processes. It enforces what can be
enforced without OS-level isolation:

    * fresh temp workspace per execution, always deleted
    * argv lists only, no shell
    * a from-scratch environment (no host env vars / secrets inherited)
    * wall-clock timeout with process-tree kill
    * output byte cap with process-tree kill
    * memory watchdog (RSS of the process tree) with kill
    * POSIX: rlimits for CPU time, file size, core dumps, process count

It does NOT provide: filesystem isolation (programs can read/write anything
the service user can), network isolation, or protection against privilege
escalation. It is refused unless EXEC_ENVIRONMENT=development.
"""

from __future__ import annotations

import logging
import os
import shutil
import sys
from pathlib import Path
from uuid import UUID

from app.config.settings import Settings
from app.services.process_manager import ProcessLimits, ProcessManager, minimal_env
from app.services.runners import CommandContext, LanguageRunner

from .base import Availability, Phase, ResourceLimits, Sandbox, SandboxResult

logger = logging.getLogger(__name__)

_IS_WINDOWS = sys.platform == "win32"


class UnsafeLocalSandbox(Sandbox):
    kind = "unsafe-local"
    isolated = False

    def __init__(self, settings: Settings, process_manager: ProcessManager) -> None:
        if settings.environment != "development":  # defence in depth; Settings already refuses
            raise RuntimeError("UnsafeLocalSandbox is development-only")
        self._settings = settings
        self._pm = process_manager
        self._tools = {name: _resolve_tool(name) for name in ("python3", "node", "gcc", "g++", "javac", "java")}
        logger.warning(
            "sandbox.unsafe_local_enabled",
            extra={"detail": "User code runs on the host without filesystem/network isolation. Development only."},
        )

    def command_context(self, workspace: Path, memory_limit_mb: int) -> CommandContext:
        return CommandContext(
            workspace=str(workspace),
            path_sep=os.sep,
            executable_suffix=".exe" if _IS_WINDOWS else "",
            memory_limit_mb=memory_limit_mb,
        )

    def availability(self, runner: LanguageRunner) -> Availability:
        missing = [t for t in (*runner.compile_tools, *runner.run_tools) if self._tools.get(t) is None]
        if missing:
            return Availability(False, f"{', '.join(missing)} is not installed on this execution server.")
        return Availability(True)

    def execute(
        self,
        *,
        execution_id: UUID,
        runner: LanguageRunner,
        workspace: Path,
        argv: list[str],
        phase: Phase,
        stdin: bytes,
        limits: ResourceLimits,
    ) -> SandboxResult:
        resolved = self._tools.get(argv[0])
        # Compiled binaries (argv[0] is a workspace path) run as-is.
        executable = resolved if resolved is not None else argv[0]
        if resolved is None and not Path(argv[0]).is_relative_to(workspace):
            raise RuntimeError("refusing to execute a program outside the workspace")

        tool_dirs = sorted({str(Path(p).parent) for p in self._tools.values() if p})
        env = minimal_env({
            "PATH": os.pathsep.join(tool_dirs),
            "HOME": str(workspace),
            "USERPROFILE": str(workspace),
            "TEMP": str(workspace),
            "TMP": str(workspace),
            "TMPDIR": str(workspace),
        })

        process = self._pm.run(
            [executable, *argv[1:]],
            cwd=workspace,
            env=env,
            stdin=stdin,
            limits=ProcessLimits(
                timeout_s=limits.timeout_s,
                output_limit_bytes=limits.output_limit_bytes,
                memory_limit_bytes=limits.memory_mb * 1024 * 1024,
            ),
            preexec_fn=None if _IS_WINDOWS else _posix_limits(limits),
        )
        return SandboxResult(process=process, infrastructure_error=process.start_error is not None)


def _resolve_tool(name: str) -> str | None:
    if name == "python3":
        # The base interpreter, not this service's virtualenv.
        base = getattr(sys, "_base_executable", None) or sys.executable
        return base if base and Path(base).exists() else None
    if name == "java":
        # A JRE without a matching javac (e.g. an old system Java 8) cannot run compiled user code reliably.
        if shutil.which("javac") is None:
            return None
    return shutil.which(name)


def _posix_limits(limits: ResourceLimits):  # type: ignore[no-untyped-def]
    import resource

    cpu = int(limits.timeout_s) + 1
    # RLIMIT_NPROC counts every thread of this user account, not just the program's, so the
    # budget goes on top of what the account already runs (a desktop session has hundreds).
    running = _user_task_count()
    nproc = None if running is None else running + limits.pids

    def apply() -> None:
        resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu))
        resource.setrlimit(resource.RLIMIT_FSIZE, (limits.file_size_bytes, limits.file_size_bytes))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        if nproc is not None and hasattr(resource, "RLIMIT_NPROC"):
            _, hard = resource.getrlimit(resource.RLIMIT_NPROC)
            cap = nproc if hard == resource.RLIM_INFINITY else min(nproc, hard)
            resource.setrlimit(resource.RLIMIT_NPROC, (cap, cap))  # hard too, so the program cannot raise it

    return apply


def _user_task_count() -> int | None:
    """Threads owned by this user right now (Linux /proc); None where that cannot be read."""
    uid = str(os.getuid())
    total = 0
    try:
        entries = os.listdir("/proc")
    except OSError:
        return None
    for entry in entries:
        if not entry.isdigit():
            continue
        try:
            with open(f"/proc/{entry}/status", encoding="ascii", errors="replace") as f:
                fields = dict(line.split(":", 1) for line in f if ":" in line)
        except OSError:
            continue  # the process exited meanwhile
        if fields.get("Uid", "").split()[:1] == [uid]:
            total += int(fields.get("Threads", "1").strip() or 1)
    return total
