param(
  [Parameter(Mandatory = $true)]
  [string]$HomepageRepo
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$homepagePath = (Resolve-Path -LiteralPath $HomepageRepo).Path

function Invoke-RepoGit([string]$Repository) {
  & git -C $Repository @args
  if ($LASTEXITCODE -ne 0) {
    throw "Git $($args[0]) failed in $Repository."
  }
}

if (-not (Test-Path -LiteralPath (Join-Path $homepagePath ".git"))) {
  throw "HomepageRepo must point to a Git checkout."
}

$projectRemote = Invoke-RepoGit $projectRoot remote get-url --push origin
if ($projectRemote -notmatch '^(https://github[.]com/|git@github[.]com:)Brywmzl/MedBox([.]git)?$') {
  throw "The cache belongs in Brywmzl/MedBox."
}
$remote = Invoke-RepoGit $homepagePath remote get-url --push origin
if ($remote -notmatch '^(https://github[.]com/|git@github[.]com:)Brywmzl/Brywmzl[.]github[.]io([.]git)?$') {
  throw "HomepageRepo origin must be Brywmzl/Brywmzl.github.io."
}

if ((Invoke-RepoGit $homepagePath branch --show-current) -ne "master") {
  throw "Check out the homepage repository's master branch before publishing."
}

# A single-branch source clone does not fetch gh-pages by default.
Invoke-RepoGit $projectRoot fetch --no-tags origin refs/heads/gh-pages:refs/remotes/origin/gh-pages
$cacheParent = Invoke-RepoGit $projectRoot rev-parse refs/remotes/origin/gh-pages

Push-Location $projectRoot
try {
  & pnpm docs:build --clean-temp --clean-cache
  if ($LASTEXITCODE -ne 0) {
    throw "MedBox documentation build failed."
  }
}
finally {
  Pop-Location
}

$buildPath = Join-Path $projectRoot "docs/.vuepress/dist"
if (-not (Test-Path -LiteralPath (Join-Path $buildPath "index.html"))) {
  throw "The build did not produce docs/.vuepress/dist/index.html."
}

$destinationPath = Join-Path $homepagePath "MedBox"
if (Test-Path -LiteralPath $destinationPath) {
  $destination = Get-Item -LiteralPath $destinationPath -Force
  if (-not $destination.PSIsContainer -or ($destination.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw "HomepageRepo/MedBox must be a regular directory."
  }
}
if (Invoke-RepoGit $homepagePath status --porcelain --ignored -- MedBox) {
  throw "There are local edits in HomepageRepo/MedBox. Save them before replacing the directory."
}

& robocopy $buildPath $destinationPath /MIR /XJ /IS /IT /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -gt 7) {
  throw "Could not synchronize the MedBox build into HomepageRepo/MedBox."
}

Invoke-RepoGit $homepagePath add -A -- MedBox
if (Invoke-RepoGit $homepagePath diff --cached --name-only -- MedBox) {
  Invoke-RepoGit $homepagePath commit --quiet --only -m "docs: publish MedBox to homepage" -- MedBox
}

# Copy just the published subtree, keeping both repositories' histories separate.
$release = Invoke-RepoGit $homepagePath rev-parse HEAD
$tree = Invoke-RepoGit $homepagePath rev-parse "${release}:MedBox"
$cacheTree = Invoke-RepoGit $projectRoot rev-parse "${cacheParent}^{tree}"
if ($tree -ne $cacheTree) {
  Invoke-RepoGit $projectRoot fetch --no-tags --no-write-fetch-head $homepagePath $tree
  $cacheCommit = Invoke-RepoGit $projectRoot commit-tree $tree -p $cacheParent -m "Cache MedBox from homepage $release"
}

# Retry a previous push even when this build produced the same files.
Invoke-RepoGit $homepagePath push origin "${release}:refs/heads/master"
if ($tree -ne $cacheTree) {
  Invoke-RepoGit $projectRoot push origin "${cacheCommit}:refs/heads/gh-pages"
}

Write-Output "Brywmzl.github.io/MedBox and MedBox gh-pages share tree $tree."
