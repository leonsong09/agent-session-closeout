# Agent Session Closeout - installer for Windows PowerShell 5.1+ / 7+
# Installs the bundled agent skills into $HOME\.codex\skills and/or $HOME\.agents\skills.
[CmdletBinding()]
param(
    [string]$Target = "both",
    [ValidateSet("copy", "link")]
    [string]$Mode = "copy",
    [string]$Skills = "all",
    [switch]$DryRun,
    [switch]$Force,
    [switch]$Uninstall,
    [switch]$Copy,
    [switch]$Link,
    [switch]$Help
)

$ErrorActionPreference = "Stop"
$RepoSlug = "leonsong09/agent-session-closeout"
$Marker = ".agent-session-closeout-managed"
$ScriptDir = $PSScriptRoot
$SkillsDir = Join-Path $ScriptDir "skills"

if ($Copy) { $Mode = "copy" }
if ($Link) { $Mode = "link" }

function Show-Usage {
    @"
Agent Session Closeout installer (Windows PowerShell)

Usage:
  .\install.ps1 [options]

Options:
  -Target <codex|agents|both|PATH>  Install destination (default: both)
                                      codex  -> $HOME\.codex\skills
                                      agents -> $HOME\.agents\skills
                                      both   -> both of the above
                                      PATH   -> any custom directory
  -Mode copy|link                   Copy (default) or symlink/junction skill directories
  -Copy / -Link                     Aliases for -Mode
  -Skills <a,b,c>                   Install only the named skills (default: all)
  -DryRun                           Print planned actions without touching disk
  -Force                            Replace an existing unmanaged directory with the same name
  -Uninstall                        Remove only skills installed by this repo
  -Help                             Show this help

Exit codes:
  0  success (including idempotent re-runs, -DryRun and -Uninstall)
  1  I/O, permission or post-install verification failure
  2  invalid arguments
  3  one or more unmanaged conflicts were skipped (re-run with -Force to replace)

Examples:
  .\install.ps1
  .\install.ps1 -Target codex -Link
  .\install.ps1 -Skills session-wrap,worktree-closeout -DryRun
  .\install.ps1 -Uninstall
"@ | Write-Host
}

if ($Help) { Show-Usage; exit 0 }

if (-not (Test-Path -LiteralPath $SkillsDir -PathType Container)) {
    Write-Error "skills directory not found: $SkillsDir"
    exit 1
}

# ---- discover skills --------------------------------------------------------
$AllSkills = @(Get-ChildItem -LiteralPath $SkillsDir -Directory |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName "SKILL.md") } |
    Sort-Object Name | ForEach-Object { $_.Name })
if ($AllSkills.Count -eq 0) {
    Write-Error "no skills found under $SkillsDir"
    exit 1
}

if ($Skills -eq "all") {
    $Selected = $AllSkills
} else {
    $Selected = @()
    foreach ($raw in ($Skills -split ",")) {
        $name = $raw.Trim()
        if ($name -eq "") { continue }
        if ($AllSkills -notcontains $name) {
            [Console]::Error.WriteLine("ERROR: unknown skill: $name (available: $($AllSkills -join ','))")
            exit 2
        }
        $Selected += $name
    }
    if ($Selected.Count -eq 0) {
        [Console]::Error.WriteLine("ERROR: -Skills did not select any skill")
        exit 2
    }
}

# ---- resolve destinations ---------------------------------------------------
$HomeDir = $env:USERPROFILE
if ([string]::IsNullOrWhiteSpace($HomeDir)) { $HomeDir = $env:HOME }
if ([string]::IsNullOrWhiteSpace($HomeDir)) { $HomeDir = [Environment]::GetFolderPath("UserProfile") }
if ([string]::IsNullOrWhiteSpace($HomeDir)) {
    Write-Error "cannot resolve the user home directory"
    exit 1
}

switch ($Target) {
    "codex"  { $DestDirs = @(Join-Path $HomeDir ".codex\skills") }
    "agents" { $DestDirs = @(Join-Path $HomeDir ".agents\skills") }
    "both"   { $DestDirs = @((Join-Path $HomeDir ".codex\skills"), (Join-Path $HomeDir ".agents\skills")) }
    default  { $DestDirs = @($Target) }
}

# ---- helpers ----------------------------------------------------------------
function Test-Owned {
    param([string]$Dest, [string]$Name)
    if (Test-Path -LiteralPath (Join-Path $Dest $Marker) -PathType Leaf) { return $true }
    $item = Get-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
    if ($null -ne $item) {
        $link = $item.LinkTarget
        if ([string]::IsNullOrWhiteSpace($link) -and ($item.PSObject.Properties.Name -contains "Target")) {
            $link = @($item.Target)[0]
        }
        if (-not [string]::IsNullOrWhiteSpace($link)) {
            $resolved = [System.IO.Path]::GetFullPath($link)
            $source = [System.IO.Path]::GetFullPath((Join-Path $SkillsDir $Name))
            if ($resolved.TrimEnd('\') -eq $source.TrimEnd('\')) { return $true }
        }
    }
    return $false
}

function Remove-PathSafe {
    param([string]$Path)
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($null -eq $item) { return }
    if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
        # Remove the link/junction itself, never the target contents.
        if ($item.Attributes -band [System.IO.FileAttributes]::Directory) {
            [System.IO.Directory]::Delete($Path, $false)
        } else {
            [System.IO.File]::Delete($Path)
        }
    } else {
        Remove-Item -LiteralPath $Path -Recurse -Force
    }
}

function Copy-Skill {
    param([string]$Source, [string]$Dest)
    New-Item -ItemType Directory -Path $Dest -Force | Out-Null
    Copy-Item -Path (Join-Path $Source "*") -Destination $Dest -Recurse -Force
    Get-ChildItem -LiteralPath $Dest -Recurse -Force -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue |
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Get-ChildItem -LiteralPath $Dest -Recurse -Force -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -eq ".DS_Store" -or $_.Extension -eq ".pyc" } |
        Remove-Item -Force -ErrorAction SilentlyContinue
    Set-Content -LiteralPath (Join-Path $Dest $Marker) -Value "repo=$RepoSlug" -Encoding ASCII
}

function Link-Skill {
    param([string]$Source, [string]$Dest)
    New-Item -ItemType Directory -Path (Split-Path -Parent $Dest) -Force | Out-Null
    try {
        New-Item -ItemType SymbolicLink -Path $Dest -Target $Source -ErrorAction Stop | Out-Null
    } catch {
        try {
            New-Item -ItemType Junction -Path $Dest -Target $Source -ErrorAction Stop | Out-Null
            Write-Host "[INFO] Symbolic link not permitted; created a directory junction instead."
        } catch {
            Write-Error "cannot create link at $Dest. Enable Developer Mode or re-run with -Mode copy."
            throw
        }
    }
}

function Test-SkillInstalled {
    param([string]$Dest, [string]$Name)
    $skillMd = Join-Path $Dest "SKILL.md"
    if (-not (Test-Path -LiteralPath $skillMd -PathType Leaf)) { return $false }
    if ((Get-Item -LiteralPath $skillMd).Length -le 0) { return $false }
    if ($Name -eq "worktree-closeout") {
        $scanner = Join-Path $Dest "scripts\scan_closeout.py"
        if (-not (Test-Path -LiteralPath $scanner -PathType Leaf)) { return $false }
    }
    return $true
}

# ---- main -------------------------------------------------------------------
$installed = 0; $updated = 0; $uptodate = 0; $skipped = 0; $failed = 0; $removed = 0
$rows = New-Object System.Collections.Generic.List[object]

foreach ($dest in $DestDirs) {
    if ($dest.StartsWith("~")) { $dest = Join-Path $HomeDir $dest.Substring(1).TrimStart('\', '/') }
    if (-not $DryRun) { New-Item -ItemType Directory -Path $dest -Force | Out-Null }

    foreach ($name in $Selected) {
        $src = Join-Path $SkillsDir $name
        $dst = Join-Path $dest $name
        $status = ""
        $exists = $null -ne (Get-Item -LiteralPath $dst -Force -ErrorAction SilentlyContinue)

        if ($Uninstall) {
            if ($exists) {
                if (Test-Owned -Dest $dst -Name $name) {
                    if ($DryRun) { $status = "WOULD-REMOVE" }
                    else { Remove-PathSafe -Path $dst; $status = "REMOVED" }
                } else {
                    $status = "SKIPPED (unmanaged)"
                }
            } else {
                $status = "ABSENT"
            }
            if (-not $DryRun) {
                switch -Wildcard ($status) {
                    "REMOVED"  { $removed++ }
                    "SKIPPED*" { $skipped++ }
                    "FAILED*"  { $failed++ }
                }
            }
            $rows.Add([pscustomobject]@{ Skill = $name; Target = $dest; Mode = $Mode; Status = $status })
            continue
        }

        if ($exists) {
            if (Test-Owned -Dest $dst -Name $name) {
                $isLink = $false
                $item = Get-Item -LiteralPath $dst -Force -ErrorAction SilentlyContinue
                if ($null -ne $item -and ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { $isLink = $true }
                if ($Mode -eq "link" -and $isLink) {
                    $status = "UP-TO-DATE"
                } elseif ($DryRun) {
                    $status = "WOULD-UPDATE"
                } else {
                    Remove-PathSafe -Path $dst
                    if ($Mode -eq "link") { Link-Skill -Source $src -Dest $dst } else { Copy-Skill -Source $src -Dest $dst }
                    $status = "UPDATED"
                }
            } elseif ($Force) {
                if ($DryRun) { $status = "WOULD-REPLACE" }
                else {
                    Remove-PathSafe -Path $dst
                    if ($Mode -eq "link") { Link-Skill -Source $src -Dest $dst } else { Copy-Skill -Source $src -Dest $dst }
                    $status = "REPLACED"
                }
            } else {
                $status = "SKIPPED (unmanaged; use -Force)"
            }
        } else {
            if ($DryRun) { $status = "WOULD-INSTALL" }
            else {
                if ($Mode -eq "link") { Link-Skill -Source $src -Dest $dst } else { Copy-Skill -Source $src -Dest $dst }
                $status = "INSTALLED"
            }
        }

        if (-not $DryRun -and -not $Uninstall -and -not $status.StartsWith("SKIPPED") -and -not $status.StartsWith("FAILED")) {
            if (-not (Test-SkillInstalled -Dest $dst -Name $name)) {
                $status = "FAILED (verify)"
            }
        }
        if (-not $DryRun) {
            switch -Wildcard ($status) {
                "INSTALLED" { $installed++ }
                "UPDATED"   { $updated++ }
                "REPLACED"  { $updated++ }
                "UP-TO-DATE" { $uptodate++ }
                "REMOVED"   { $removed++ }
                "SKIPPED*"  { $skipped++ }
                "FAILED*"   { $failed++ }
            }
        }
        $rows.Add([pscustomobject]@{ Skill = $name; Target = $dest; Mode = $Mode; Status = $status })
    }
}

Write-Host ""
$rows | Format-Table -AutoSize -Property Skill, Target, Mode, Status | Out-String | Write-Host
if ($Uninstall) {
    Write-Host ("Summary: {0} removed, {1} skipped, {2} failed" -f $removed, $skipped, $failed)
} else {
    Write-Host ("Summary: {0} installed, {1} updated, {2} up-to-date, {3} skipped, {4} failed" -f $installed, $updated, $uptodate, $skipped, $failed)
}

if ($failed -gt 0) { exit 1 }
if ($skipped -gt 0) { exit 3 }
exit 0
