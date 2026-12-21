#!/usr/bin/env bash
# Agent Session Closeout - installer for POSIX shells (macOS, Linux, Git Bash, WSL)
# Installs the bundled agent skills into ~/.codex/skills and/or ~/.agents/skills.
set -euo pipefail

REPO_SLUG="leonsong09/agent-session-closeout"
MARKER=".agent-session-closeout-managed"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
SKILLS_DIR="$SCRIPT_DIR/skills"

TARGET="both"
MODE="copy"
SKILL_FILTER="all"
DRY_RUN=0
FORCE=0
UNINSTALL=0

usage() {
  cat <<'EOF'
Agent Session Closeout installer

Usage:
  ./install.sh [options]

Options:
  --target <codex|agents|both|PATH>  Install destination (default: both)
                                       codex  -> $HOME/.codex/skills
                                       agents -> $HOME/.agents/skills
                                       both   -> both of the above
                                       PATH   -> any custom directory
  --copy                             Copy skill directories (default)
  --link                             Symlink skill directories (updates follow git pull)
  --skills <a,b,c>                   Install only the named skills (default: all)
  --dry-run                          Print planned actions without touching disk
  --force                            Replace an existing unmanaged directory with the same name
  --uninstall                        Remove only skills installed by this repo
  -h, --help                         Show this help

Exit codes:
  0  success (including idempotent re-runs, --dry-run and --uninstall)
  1  I/O, permission or post-install verification failure
  2  invalid arguments
  3  one or more unmanaged conflicts were skipped (re-run with --force to replace)

Examples:
  ./install.sh
  ./install.sh --target codex --link
  ./install.sh --skills session-wrap,worktree-closeout --dry-run
  ./install.sh --uninstall
EOF
}

die_usage() { printf 'ERROR: %s\n' "$1" >&2; exit 2; }
log() { printf '%s\n' "$1"; }

# ---- argument parsing -------------------------------------------------------
while [ $# -gt 0 ]; do
  case "$1" in
    --target)
      [ $# -ge 2 ] || die_usage "--target requires a value"
      TARGET="$2"; shift 2 ;;
    --target=*) TARGET="${1#*=}"; shift ;;
    --copy) MODE="copy"; shift ;;
    --link) MODE="link"; shift ;;
    --mode)
      [ $# -ge 2 ] || die_usage "--mode requires a value (copy|link)"
      case "$2" in copy|link) MODE="$2" ;; *) die_usage "--mode must be copy or link" ;; esac
      shift 2 ;;
    --mode=*)
      MODE="${1#*=}"
      case "$MODE" in copy|link) ;; *) die_usage "--mode must be copy or link" ;; esac
      shift ;;
    --skills)
      [ $# -ge 2 ] || die_usage "--skills requires a value"
      SKILL_FILTER="$2"; shift 2 ;;
    --skills=*) SKILL_FILTER="${1#*=}"; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --force) FORCE=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die_usage "unknown argument: $1 (see --help)" ;;
  esac
done

[ -n "$TARGET" ] || die_usage "--target must not be empty"
[ -n "$SKILL_FILTER" ] || die_usage "--skills must not be empty"
[ -d "$SKILLS_DIR" ] || { printf 'ERROR: skills directory not found: %s\n' "$SKILLS_DIR" >&2; exit 1; }

# ---- discover skills --------------------------------------------------------
ALL_SKILLS=""
for d in "$SKILLS_DIR"/*/; do
  [ -d "$d" ] || continue
  name="$(basename -- "$d")"
  [ -f "$d/SKILL.md" ] || continue
  ALL_SKILLS="$ALL_SKILLS $name"
done
ALL_SKILLS="${ALL_SKILLS# }"
[ -n "$ALL_SKILLS" ] || { printf 'ERROR: no skills found under %s\n' "$SKILLS_DIR" >&2; exit 1; }

SELECTED=""
if [ "$SKILL_FILTER" = "all" ]; then
  SELECTED="$ALL_SKILLS"
else
  while IFS= read -r raw; do
    name="$(printf '%s' "$raw" | tr -d '[:space:]')"
    [ -n "$name" ] || continue
    found=0
    for known in $ALL_SKILLS; do
      [ "$known" = "$name" ] && found=1
    done
    [ "$found" -eq 1 ] || die_usage "unknown skill: $name (available: $(printf '%s' "$ALL_SKILLS" | tr ' ' ','))"
    case " $SELECTED " in *" $name "*) continue ;; esac
    SELECTED="$SELECTED $name"
  done <<< "$(printf '%s' "$SKILL_FILTER" | tr ',' '\n')"
  SELECTED="${SELECTED# }"
  [ -n "$SELECTED" ] || die_usage "--skills did not select any skill"
fi

# ---- resolve destinations ---------------------------------------------------
HOME_DIR="${HOME:-}"
[ -n "$HOME_DIR" ] || { printf 'ERROR: HOME is not set\n' >&2; exit 1; }

DEST_DIRS=""
case "$TARGET" in
  codex)  DEST_DIRS="$HOME_DIR/.codex/skills" ;;
  agents) DEST_DIRS="$HOME_DIR/.agents/skills" ;;
  both)   DEST_DIRS="$HOME_DIR/.codex/skills
$HOME_DIR/.agents/skills" ;;
  *)      DEST_DIRS="$TARGET" ;;
esac

# ---- helpers ----------------------------------------------------------------
is_owned() {
  # $1 = destination path, $2 = skill name
  dst="$1"; name="$2"
  if [ -f "$dst/$MARKER" ]; then return 0; fi
  src_real="$(cd -- "$SKILLS_DIR/$name" 2>/dev/null && pwd -P || true)"
  dst_real="$(cd -- "$dst" 2>/dev/null && pwd -P || true)"
  if [ -n "$src_real" ] && [ "$src_real" = "$dst_real" ]; then return 0; fi
  return 1
}

is_junction_safe() {
  # True when $1 resolves into the bundled skills dir (symlink or Windows junction)
  real="$(cd -- "$1" 2>/dev/null && pwd -P || true)"
  case "$real" in
    "$SKILLS_DIR"/*) return 0 ;;
  esac
  return 1
}

remove_path() {
  if [ -L "$1" ] || [ -f "$1" ]; then rm -f -- "$1"; return 0; fi
  if [ -d "$1" ] && is_junction_safe "$1"; then
    # Directory symlink/junction that resolves into the bundled skills dir:
    # remove only the link. NEVER fall back to rm -rf (it could delete the target).
    if command -v cygpath >/dev/null 2>&1 && command -v cmd >/dev/null 2>&1; then
      if MSYS_NO_PATHCONV=1 cmd /c rmdir "$(cygpath -w -- "$1")" >/dev/null 2>&1; then return 0; fi
    elif rmdir -- "$1" 2>/dev/null; then
      return 0
    fi
    printf 'ERROR: refusing to recursively delete link %s (resolves into %s)\n' "$1" "$SKILLS_DIR" >&2
    return 1
  fi
  rm -rf -- "$1"
  return 0
}

copy_skill() {
  src="$1"; dst="$2"
  mkdir -p -- "$dst"
  cp -R -- "$src/." "$dst/"
  find "$dst" -name '__pycache__' -type d -prune -exec rm -rf {} + 2>/dev/null || true
  find "$dst" -name '*.pyc' -type f -delete 2>/dev/null || true
  find "$dst" -name '.DS_Store' -type f -delete 2>/dev/null || true
  printf 'repo=%s\n' "$REPO_SLUG" > "$dst/$MARKER"
}

link_skill() {
  src="$1"; dst="$2"
  mkdir -p -- "$(dirname -- "$dst")"
  if ln -s -- "$src" "$dst" 2>/dev/null && [ -L "$dst" ]; then return 0; fi
  # MSYS/Git Bash without symlink privilege silently copies; replace with a junction.
  if [ -e "$dst" ] && [ ! -L "$dst" ] && ! is_junction_safe "$dst"; then rm -rf -- "$dst"; fi
  if command -v cygpath >/dev/null 2>&1 && command -v cmd >/dev/null 2>&1; then
    MSYS_NO_PATHCONV=1 cmd /c mklink /J "$(cygpath -w -- "$dst")" "$(cygpath -w -- "$src")" >/dev/null 2>&1 || true
  fi
  [ -d "$dst" ]
}

verify_skill() {
  dst="$1"; name="$2"
  [ -s "$dst/SKILL.md" ] || return 1
  if [ "$name" = "worktree-closeout" ]; then
    [ -s "$dst/scripts/scan_closeout.py" ] || return 1
  fi
  return 0
}

install_one() {
  if [ "$MODE" = "link" ]; then link_skill "$1" "$2" || return 1
  else copy_skill "$1" "$2" || return 1
  fi
}

# ---- main -------------------------------------------------------------------
installed=0; updated=0; uptodate=0; skipped=0; failed=0; removed=0
rows=""

while IFS= read -r dest; do
  [ -n "$dest" ] || continue
  # expand a leading ~ in custom targets
  case "$dest" in "~/"*) dest="$HOME_DIR/${dest#~/}" ;; esac
  [ "$DRY_RUN" -eq 1 ] || mkdir -p -- "$dest"

  for name in $SELECTED; do
    src="$SKILLS_DIR/$name"
    dst="$dest/$name"
    status=""

    if [ "$UNINSTALL" -eq 1 ]; then
      if [ -e "$dst" ] || [ -L "$dst" ]; then
        if is_owned "$dst" "$name"; then
          if [ "$DRY_RUN" -eq 1 ]; then status="WOULD-REMOVE"
          elif remove_path "$dst"; then status="REMOVED"
          else status="FAILED (remove)"; fi
        else
          status="SKIPPED (unmanaged)"
        fi
      else
        status="ABSENT"
      fi
      rows="$rows$name|$dest|$MODE|$status
"
      if [ "$DRY_RUN" -eq 0 ]; then
        case "$status" in
          REMOVED) removed=$((removed+1)) ;;
          SKIPPED*) skipped=$((skipped+1)) ;;
          FAILED*) failed=$((failed+1)) ;;
        esac
      fi
      continue
    fi

    if [ -e "$dst" ] || [ -L "$dst" ]; then
      if is_owned "$dst" "$name"; then
        if [ "$MODE" = "link" ] && { [ -L "$dst" ] || is_junction_safe "$dst"; }; then
          status="UP-TO-DATE"
        elif [ "$DRY_RUN" -eq 1 ]; then
          status="WOULD-UPDATE"
        else
          if remove_path "$dst" && install_one "$src" "$dst"; then status="UPDATED"
          else status="FAILED (install)"; fi
        fi
      elif [ "$FORCE" -eq 1 ]; then
        if [ "$DRY_RUN" -eq 1 ]; then status="WOULD-REPLACE"
        else
          if remove_path "$dst" && install_one "$src" "$dst"; then status="REPLACED"
          else status="FAILED (install)"; fi
        fi
      else
        status="SKIPPED (unmanaged; use --force)"
      fi
    else
      if [ "$DRY_RUN" -eq 1 ]; then status="WOULD-INSTALL"
      elif install_one "$src" "$dst"; then status="INSTALLED"
      else status="FAILED (install)"; fi
    fi

    if [ "$DRY_RUN" -eq 0 ] && [ "$UNINSTALL" -eq 0 ]; then
      case "$status" in
        SKIPPED*|FAILED*) ;;
        *) verify_skill "$dst" "$name" || status="FAILED (verify)" ;;
      esac
    fi
    if [ "$DRY_RUN" -eq 0 ]; then
      case "$status" in
        INSTALLED) installed=$((installed+1)) ;;
        UPDATED|REPLACED) updated=$((updated+1)) ;;
        UP-TO-DATE) uptodate=$((uptodate+1)) ;;
        REMOVED) removed=$((removed+1)) ;;
        SKIPPED*) skipped=$((skipped+1)) ;;
        FAILED*) failed=$((failed+1)) ;;
      esac
    fi
    rows="$rows$name|$dest|$MODE|$status
"
  done
done <<< "$DEST_DIRS"

printf '\n%-24s %-46s %-6s %s\n' "SKILL" "TARGET" "MODE" "STATUS"
printf '%s\n' "----------------------------------------------------------------------------------------------------"
printf '%s' "$rows" | while IFS='|' read -r a b c d; do
  [ -n "$a" ] || continue
  printf '%-24s %-46s %-6s %s\n' "$a" "$b" "$c" "$d"
done

if [ "$UNINSTALL" -eq 1 ]; then
  printf '\nSummary: %d removed, %d skipped, %d failed\n' "$removed" "$skipped" "$failed"
else
  printf '\nSummary: %d installed, %d updated, %d up-to-date, %d skipped, %d failed\n' \
    "$installed" "$updated" "$uptodate" "$skipped" "$failed"
fi

[ "$failed" -eq 0 ] || exit 1
[ "$skipped" -eq 0 ] || exit 3
exit 0
