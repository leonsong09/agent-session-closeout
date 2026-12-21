#!/usr/bin/env python3
"""Sandboxed install-script tests for Agent Session Closeout.

Every test runs in a fresh temporary directory and overrides HOME / USERPROFILE
so the real user profile is never touched. Covers both install.sh (Git Bash /
POSIX) and install.ps1 (Windows PowerShell).

Usage: python tests/test_install.py
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SKILL_NAMES = sorted(p.name for p in (REPO_ROOT / "skills").iterdir() if (p / "SKILL.md").is_file())

results: list[dict] = []


def find_bash() -> str | None:
    if os.name == "nt":
        for cand in (
            r"C:\Program Files\Git\bin\bash.exe",
            r"C:\Program Files\Git\usr\bin\bash.exe",
            shutil.which("bash") or "",
        ):
            if cand and Path(cand).exists() and "System32" not in cand and "Windows" not in Path(cand).parts:
                return cand
        return None
    return shutil.which("bash")


BASH = find_bash()
POWERSHELL = shutil.which("powershell") or shutil.which("pwsh")


def record(name: str, ok: bool, detail: str = "") -> None:
    results.append({"name": name, "ok": ok, "detail": detail})
    print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" :: {detail}" if detail and not ok else ""))


def to_posix_path(value: str) -> str:
    """Convert C:\foo / C:/foo to /c/foo for Git Bash argument passing."""
    if len(value) > 2 and value[1] == ":" and value[2] in "/\\":
        drive = value[0].lower()
        rest = value[3:].replace("\\", "/")
        return f"/{drive}/{rest}"
    return value


def run_shell(kind: str, args: list[str], home: Path) -> subprocess.CompletedProcess:
    env = dict(os.environ)
    env["HOME"] = home.as_posix()
    env["USERPROFILE"] = str(home)
    if kind == "sh":
        sh_args = [to_posix_path(a) for a in args]
        cmd = [BASH, str(REPO_ROOT / "install.sh"), *sh_args]
    else:
        mapping = {"--target": "-Target", "--skills": "-Skills", "--dry-run": "-DryRun",
                   "--force": "-Force", "--link": "-Link", "--copy": "-Copy", "--uninstall": "-Uninstall"}
        ps_args = [mapping.get(a, a) for a in args]
        cmd = [POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
               str(REPO_ROOT / "install.ps1"), *ps_args]
    return subprocess.run(cmd, cwd=str(REPO_ROOT), env=env, capture_output=True, text=True,
                          encoding="utf-8", errors="replace", timeout=180)


def skill_dirs(root: Path) -> list[Path]:
    if not root.exists():
        return []
    return [p.parent for p in root.rglob("SKILL.md") if p.is_file()]


def run_common_suite(kind: str) -> None:
    label = "install.sh" if kind == "sh" else "install.ps1"
    tmp = Path(tempfile.mkdtemp(prefix=f"asc-test-{kind}-"))
    try:
        # 1. default install (both targets, copy)
        r = run_shell(kind, [], tmp)
        found = skill_dirs(tmp)
        ok = r.returncode == 0 and len(found) == len(SKILL_NAMES) * 2
        ok = ok and all((p / "SKILL.md").stat().st_size > 0 for p in found)
        ok = ok and (tmp / ".codex" / "skills" / "worktree-closeout" / "scripts" / "scan_closeout.py").is_file()
        record(f"{label}: default both/copy installs {len(SKILL_NAMES)}x2 skills", ok,
               f"rc={r.returncode} found={len(found)}")

        # 2. idempotent re-run
        r = run_shell(kind, [], tmp)
        ok = r.returncode == 0 and f"{len(SKILL_NAMES) * 2} updated" in r.stdout
        record(f"{label}: idempotent re-run exits 0", ok, r.stdout.strip()[-300:])

        # 3. subset into a custom target with spaces
        custom = tmp / "custom target" / "skills dir"
        r = run_shell(kind, ["--target", str(custom), "--skills", "session-wrap,worktree-closeout"], tmp)
        found = skill_dirs(custom)
        ok = r.returncode == 0 and sorted(p.name for p in found) == ["session-wrap", "worktree-closeout"]
        record(f"{label}: --skills subset into spaced path", ok, f"rc={r.returncode} found={sorted(p.name for p in found)}")

        # 4. dry run does not write
        dry = tmp / "dry-target"
        r = run_shell(kind, ["--target", str(dry), "--skills", "session-wrap", "--dry-run"], tmp)
        ok = r.returncode == 0 and not dry.exists() and "WOULD-INSTALL" in r.stdout
        record(f"{label}: --dry-run writes nothing", ok, f"rc={r.returncode}")

        # 5. unmanaged conflict -> exit 3; --force replaces
        conflict = tmp / "conflict" / "skills"
        (conflict / "session-wrap").mkdir(parents=True)
        (conflict / "session-wrap" / "USER.txt").write_text("mine", encoding="utf-8")
        r = run_shell(kind, ["--target", str(conflict), "--skills", "session-wrap"], tmp)
        ok = r.returncode == 3 and (conflict / "session-wrap" / "USER.txt").exists()
        record(f"{label}: unmanaged conflict skipped with exit 3", ok, f"rc={r.returncode}")
        r = run_shell(kind, ["--target", str(conflict), "--skills", "session-wrap", "--force"], tmp)
        ok = r.returncode == 0 and (conflict / "session-wrap" / "SKILL.md").exists()
        record(f"{label}: --force replaces unmanaged dir", ok, f"rc={r.returncode}")

        # 6. link mode + idempotent
        linkdir = tmp / "linked" / "skills"
        r = run_shell(kind, ["--target", str(linkdir), "--skills", "research-note-wrap", "--link"], tmp)
        linked_ok = r.returncode == 0 and (linkdir / "research-note-wrap" / "SKILL.md").exists()
        record(f"{label}: --link installs usable skill", linked_ok, f"rc={r.returncode}")
        if linked_ok:
            r2 = run_shell(kind, ["--target", str(linkdir), "--skills", "research-note-wrap", "--link"], tmp)
            record(f"{label}: --link re-run is up-to-date", r2.returncode == 0 and "UP-TO-DATE" in r2.stdout,
                   f"rc={r2.returncode}")

        # 6b. uninstalling a linked/junction skill removes only the link, never the source
        if linked_ok:
            source_skill = REPO_ROOT / "skills" / "research-note-wrap" / "SKILL.md"
            before = source_skill.stat().st_size
            r = run_shell(kind, ["--target", str(linkdir), "--skills", "research-note-wrap", "--uninstall"], tmp)
            ok = (r.returncode == 0 and not (linkdir / "research-note-wrap").exists()
                  and source_skill.is_file() and source_skill.stat().st_size == before)
            record(f"{label}: --uninstall removes link/junction and keeps source intact", ok,
                   f"rc={r.returncode} link_exists={(linkdir / 'research-note-wrap').exists()} source_bytes={source_skill.stat().st_size if source_skill.exists() else 'MISSING'}")

        # 7. uninstall removes owned skills only; an unmanaged skill is preserved and yields exit 3
        m = tmp / ".codex" / "skills" / "commit-daily-summary" / ".agent-session-closeout-managed"
        if m.exists():
            m.unlink()
        r = run_shell(kind, ["--uninstall"], tmp)
        left = skill_dirs(tmp / ".codex" / "skills") + skill_dirs(tmp / ".agents" / "skills")
        left_names = sorted(p.name for p in left)
        ok = (r.returncode == 3 and left_names == ["commit-daily-summary"]
              and (tmp / ".codex" / "skills" / "commit-daily-summary" / "SKILL.md").is_file())
        record(f"{label}: --uninstall removes owned, preserves unmanaged, exit 3", ok,
               f"rc={r.returncode} left={left_names}")

        # 8. invalid skill name -> exit 2
        r = run_shell(kind, ["--skills", "does-not-exist"], tmp)
        record(f"{label}: unknown skill is a usage error (exit 2)", r.returncode == 2, f"rc={r.returncode}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def run_scanner_test() -> None:
    """Install with install.sh, then run the installed scanner from an unrelated CWD."""
    tmp = Path(tempfile.mkdtemp(prefix="asc-scan-"))
    try:
        home = tmp / "home"
        r = run_shell("sh", ["--target", "codex"], home)
        script = home / ".codex" / "skills" / "worktree-closeout" / "scripts" / "scan_closeout.py"
        codex_home = tmp / "fake-codex-home"
        repo = tmp / "demo-repo"
        repo.mkdir(parents=True)
        subprocess.run(["git", "init", "-q", str(repo)], check=True)
        subprocess.run(["git", "-C", str(repo), "config", "user.email", "demo@example.com"], check=True)
        subprocess.run(["git", "-C", str(repo), "config", "user.name", "Demo"], check=True)
        (repo / "README.md").write_text("# demo\n", encoding="utf-8")
        subprocess.run(["git", "-C", str(repo), "add", "."], check=True)
        subprocess.run(["git", "-C", str(repo), "commit", "-q", "-m", "init"], check=True)
        env = dict(os.environ)
        env["CODEX_HOME"] = str(codex_home)
        p = subprocess.run([sys.executable, "-X", "utf8", str(script), "--date", "2026-12-22",
                            "--scope", "repo", "--repo", str(repo)], cwd=str(tmp), env=env,
                           capture_output=True, text=True, timeout=120)
        out_file = codex_home / "closeout" / "2026-12-22" / "demo-repo-worktree-closeout.md"
        ok = r.returncode == 0 and p.returncode == 0 and out_file.is_file()
        record("installed worktree-closeout scanner runs from unrelated CWD", ok,
               f"install_rc={r.returncode} scan_rc={p.returncode} stdout={p.stdout.strip()[-160:]} stderr={p.stderr.strip()[-160:]}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main() -> int:
    print(f"Repo: {REPO_ROOT}")
    print(f"Skills: {', '.join(SKILL_NAMES)}")
    print(f"Bash: {BASH or 'NOT FOUND'} | PowerShell: {POWERSHELL or 'NOT FOUND'}\n")
    if not BASH:
        record("bash available", False, "Git Bash not found")
    else:
        run_common_suite("sh")
        run_scanner_test()
    if not POWERSHELL:
        record("powershell available", False, "PowerShell not found")
    else:
        run_common_suite("ps")

    passed = sum(1 for r in results if r["ok"])
    print(f"\nTOTAL: {passed}/{len(results)} passed")
    report = Path(__file__).with_name("last_install_test_report.json")
    report.write_text(json.dumps({"results": results, "passed": passed, "total": len(results)}, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
