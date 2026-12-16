param(
  [Parameter(Mandatory = $true)]
  [string]$HomepageRepo
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$homepagePath = (Resolve-Path -LiteralPath $HomepageRepo).Path

if (-not (Test-Path -LiteralPath (Join-Path $homepagePath ".git"))) {
  throw "HomepageRepo must point to a Git checkout."
}

$remote = ((& git -C $homepagePath remote get-url origin) -join "").Trim()
if ($LASTEXITCODE -ne 0 -or $remote -notin @("https://github.com/Brywmzl/Brywmzl.github.io", "https://github.com/Brywmzl/Brywmzl.github.io.git", "git@github.com:Brywmzl/Brywmzl.github.io", "git@github.com:Brywmzl/Brywmzl.github.io.git")) {
  throw "HomepageRepo origin must be Brywmzl/Brywmzl.github.io."
}

$branch = ((& git -C $homepagePath branch --show-current) -join "").Trim()
if ($LASTEXITCODE -ne 0 -or $branch -ne "master") {
  throw "Check out the homepage repository's master branch before publishing."
}

& git -C $homepagePath diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  throw "The homepage repository has staged changes. Commit or unstage them before publishing."
}

Push-Location $projectRoot
try {
  & pnpm docs:build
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
if ((Test-Path -LiteralPath $destinationPath) -and -not (Get-Item -LiteralPath $destinationPath).PSIsContainer) {
  throw "HomepageRepo/MedBox exists as a file."
}

& robocopy $buildPath $destinationPath /MIR /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -gt 7) {
  throw "Could not synchronize the MedBox build into HomepageRepo/MedBox."
}

& git -C $homepagePath add -- MedBox
if ($LASTEXITCODE -ne 0) {
  throw "Could not stage the MedBox files."
}

& git -C $homepagePath diff --cached --quiet -- MedBox
if ($LASTEXITCODE -eq 0) {
  Write-Output "The homepage already has the current MedBox build."
  exit 0
}
if ($LASTEXITCODE -ne 1) {
  throw "Could not inspect the staged MedBox changes."
}

& git -C $homepagePath commit -m "docs: publish MedBox to homepage"
if ($LASTEXITCODE -ne 0) {
  throw "Could not commit the MedBox build."
}

& git -C $homepagePath push origin master
if ($LASTEXITCODE -ne 0) {
  throw "Could not push the homepage update. The local commit is preserved for retry."
}

Write-Output "MedBox was pushed to Brywmzl.github.io/MedBox."
