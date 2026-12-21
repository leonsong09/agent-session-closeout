#!/usr/bin/env python3
"""Generate docs/demo.gif for Agent Session Closeout & Handoff.

The transcript shown in the GIF is taken from real runs of `install.sh` and
`skills/worktree-closeout/scripts/scan_closeout.py`; paths are shortened to
`~` for readability. Requires Pillow (pip install pillow).

Usage: python scripts/generate_demo_gif.py [--out docs/demo.gif]
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 960, 540
BG = (11, 16, 32)
WIN = (15, 23, 42)
WIN_BORDER = (31, 42, 68)
FG = (226, 232, 240)
MUTED = (125, 137, 158)
GREEN = (126, 231, 135)
CYAN = (86, 212, 221)
YELLOW = (250, 204, 21)
PURPLE = (196, 181, 253)
RED = (248, 113, 113)

CJK = re.compile(r"[\u3000-\u9fff\uff00-\uffef]")


def _font(size: int, bold: bool = False, cjk: bool = False) -> ImageFont.FreeTypeFont:
    roots = [Path("C:/Windows/Fonts"), Path("/usr/share/fonts"), Path("/Library/Fonts")]
    mono = ["consolab.ttf" if bold else "consola.ttf", "DejaVuSansMono-Bold.ttf" if bold else "DejaVuSansMono.ttf"]
    zh = ["msyhbd.ttc" if bold else "msyh.ttc", "NotoSansCJK-Bold.ttc" if bold else "NotoSansCJK-Regular.ttc"]
    names = zh + mono if cjk else mono + zh
    for root in roots:
        for name in names:
            p = root / name
            if p.exists():
                try:
                    return ImageFont.truetype(str(p), size)
                except OSError:
                    pass
    return ImageFont.load_default()


def _fit(d: ImageDraw.ImageDraw, text: str, f, max_w: int) -> str:
    if d.textlength(text, font=f) <= max_w:
        return text
    while text and d.textlength(text + "…", font=f) > max_w:
        text = text[:-1]
    return text + "…"


def _base(title: str):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 6], fill=(30, 64, 175))
    x0, y0, x1, y1 = 24, 26, W - 24, H - 26
    d.rounded_rectangle([x0, y0, x1, y1], radius=16, fill=WIN, outline=WIN_BORDER, width=2)
    for i, c in enumerate([(248, 113, 113), (250, 204, 21), (126, 231, 135)]):
        d.ellipse([x0 + 18 + i * 22, y0 + 14, x0 + 32 + i * 22, y0 + 28], fill=c)
    d.text((x0 + 96, y0 + 11), title, font=_font(15), fill=MUTED)
    return img, d


def _lines(d: ImageDraw.ImageDraw, items, top: int = 76, left: int = 48, size: int = 18, gap: int = 29):
    y = top
    for kind, text in items:
        if kind == "blank":
            y += gap
            continue
        color = {"cmd": GREEN, "out": FG, "dim": MUTED, "ok": CYAN, "warn": YELLOW,
                 "accent": PURPLE, "h": CYAN, "err": RED}.get(kind, FG)
        f = _font(size, bold=kind in ("h", "cmd"), cjk=bool(CJK.search(text)))
        d.text((left, y), _fit(d, text, f, W - left - 56), font=f, fill=color)
        y += gap
    return y


def typed(title: str, items, hold_ms: int = 1700, step_ms: int = 70):
    """Reveal items one line at a time, then hold."""
    frames = []
    for n in range(1, len(items) + 1):
        img, d = _base(title)
        _lines(d, items[:n])
        frames.append((img, step_ms if n < len(items) else hold_ms))
    return frames


def scene_title():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 8], fill=(37, 99, 235))
    title_f = _font(40, bold=True)
    d.text((64, 150), "Agent Session Closeout", font=title_f, fill=FG)
    d.text((64, 204), "& Handoff", font=title_f, fill=GREEN)
    d.text((66, 276), "Five agent skills for ending an AI coding session well.",
           font=_font(20), fill=MUTED)
    chips = ["session-wrap", "research-note-wrap", "worktree-closeout",
             "project-daily-summary", "commit-daily-summary"]
    x, y = 64, 336
    f = _font(15)
    for c in chips:
        w = int(d.textlength(c, font=f)) + 26
        if x + w > W - 64:
            x, y = 64, y + 42
        d.rounded_rectangle([x, y, x + w, y + 30], radius=15, fill=(23, 37, 68), outline=(45, 70, 120))
        d.text((x + 13, y + 6), c, font=f, fill=CYAN)
        x += w + 10
    d.text((64, 482), "github.com/leonsong09/agent-session-closeout", font=_font(16), fill=MUTED)
    return [(img, 2200)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "docs" / "demo.gif"))
    args = ap.parse_args()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    frames = []
    frames += scene_title()
    frames += typed("bash — install", [
        ("cmd", "$ git clone https://github.com/leonsong09/agent-session-closeout.git"),
        ("cmd", "$ cd agent-session-closeout && ./install.sh"),
        ("blank", ""),
        ("dim", "SKILL                    TARGET              MODE   STATUS"),
        ("dim", "--------------------------------------------------------------------------"),
        ("out", "commit-daily-summary     ~/.codex/skills     copy   INSTALLED"),
        ("out", "project-daily-summary    ~/.codex/skills     copy   INSTALLED"),
        ("out", "research-note-wrap       ~/.codex/skills     copy   INSTALLED"),
        ("out", "session-wrap             ~/.codex/skills     copy   INSTALLED"),
        ("out", "worktree-closeout        ~/.codex/skills     copy   INSTALLED"),
        ("ok", "Summary: 5 installed, 0 updated, 0 up-to-date, 0 skipped, 0 failed"),
    ], hold_ms=1900)
    frames += typed("bash — worktree closeout (read-only)", [
        ("cmd", "$ python ~/.codex/skills/worktree-closeout/scripts/scan_closeout.py \\"),
        ("cmd", "      --date 2026-12-22 --scope repo --repo ."),
        ("blank", ""),
        ("ok", "Wrote closeout artifact:"),
        ("ok", "  ~/.codex/closeout/2026-12-22/agent-session-closeout-worktree-closeout.md"),
        ("blank", ""),
        ("out", "safe_prune: 0   ready_to_merge: 0   blocked: 1   orphaned: 0"),
        ("warn", "No auto-merge, no auto-delete, no auto-push, no auto-prune."),
    ], hold_ms=2000)
    frames += typed("closeout artifact", [
        ("h", "# Worktree Closeout"),
        ("blank", ""),
        ("accent", "## 总览"),
        ("out", "- 日期：`2026-12-22`    - 范围：`repo`"),
        ("out", "- safe_prune：0    - ready_to_merge：0"),
        ("out", "- blocked：1    - orphaned：0"),
        ("blank", ""),
        ("accent", "## 建议收口顺序"),
        ("out", "- Phase 1: 可并行 -> safe_prune"),
        ("out", "- Phase 2: 条件并行 -> ready_to_merge"),
        ("out", "- Phase 3: 串行收尾 -> blocked, orphaned"),
        ("blank", ""),
        ("h", "## 建议总控 Prompt"),
        ("dim", "Read the worktree closeout artifact ... process safe_prune -> blocked"),
    ], hold_ms=2200, step_ms=80)
    frames += typed("what you get", [
        ("cmd", "session-wrap            close out the current session, with a resumable handoff"),
        ("cmd", "research-note-wrap      turn research into a durable Markdown conclusion note"),
        ("cmd", "worktree-closeout       triage worktrees and branches across sessions (read-only)"),
        ("cmd", "project-daily-summary   today's work by project: sessions + commits + diffs"),
        ("cmd", "commit-daily-summary    today's work from git commit evidence"),
        ("blank", ""),
        ("accent", "Install once:  ./install.sh  (macOS / Linux / Git Bash / WSL)"),
        ("accent", "               .\\install.ps1 (Windows PowerShell)"),
        ("blank", ""),
        ("h", "github.com/leonsong09/agent-session-closeout"),
    ], hold_ms=2600, step_ms=90)

    rgba = [f[0].convert("P", palette=Image.ADAPTIVE, colors=128) for f in frames]
    durations = [f[1] for f in frames]
    rgba[0].save(out, save_all=True, append_images=rgba[1:], duration=durations,
                 loop=0, optimize=True, disposal=2)
    print(f"wrote {out} ({out.stat().st_size} bytes, {len(frames)} frames)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
