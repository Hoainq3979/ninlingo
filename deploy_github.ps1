<#
.SYNOPSIS
  Dong goi va day web NinLingo len GitHub Pages + tao kho Database rieng tu ninlingo-db.
#>
param(
  [string]$WebRepo = "ninlingo",
  [string]$DbRepo  = "ninlingo-db"
)

$ErrorActionPreference = "Continue"
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $AppDir

function Test-GhRepo([string]$FullName) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  gh repo view $FullName 1>$null 2>$null
  $ok = ($LASTEXITCODE -eq 0)
  $ErrorActionPreference = $prev
  return $ok
}

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  NinLingo -> GitHub Pages + GitHub Database " -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

# 1. Check GitHub CLI auth
$authCheck = gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nChua dang nhap GitHub CLI. Dang mo trinh duyet de anh dang nhap GitHub..." -ForegroundColor Yellow
  gh auth login --hostname github.com --git-protocol https --web --scopes "repo,workflow"
  if ($LASTEXITCODE -ne 0) { throw "Dang nhap GitHub that bai." }
}

$owner = (gh api user -q .login).Trim()
if (-not $owner) { throw "Khong lay duoc ten tai khoan GitHub." }
Write-Host "`n[OK] Da dang nhap GitHub: $owner" -ForegroundColor Green

# Ensure git user.name & user.email
$gName = git config user.name 2>$null
if (-not $gName) {
  $uName = (gh api user -q ".name // .login").Trim()
  git config user.name "$uName"
}
$gEmail = git config user.email 2>$null
if (-not $gEmail) {
  git config user.email "$owner@users.noreply.github.com"
}

# 2. Init git repo if needed & commit clean web package
if (-not (Test-Path (Join-Path $AppDir ".git"))) {
  git init -b main
} else {
  git branch -M main 2>$null
}

git add -A
$status = git status --porcelain
if ($status) {
  git commit -m "feat: NinLingo web app, PWA, multi-learner & GitHub Database sync"
} else {
  Write-Host "[OK] Khong co thay doi moi can commit." -ForegroundColor Gray
}

# 3. Create or update public web repo (ninlingo)
$webExists = Test-GhRepo "$owner/$WebRepo"

if (-not $webExists) {
  Write-Host "`n[1/3] Dang tao repo web cong khai: $owner/$WebRepo ..." -ForegroundColor Cyan
  gh repo create "$owner/$WebRepo" --public --description "NinLingo - Ung dung hoc tieng Trung hang ngay (HSK 1-4, 300 mau cau, Shadowing, Tu dien Pinyin)" --source="$AppDir" --remote=origin --push
  if ($LASTEXITCODE -ne 0) { throw "Tao repo $owner/$WebRepo that bai." }
} else {
  Write-Host "`n[1/3] Dang day code moi nhat len $owner/$WebRepo ..." -ForegroundColor Cyan
  $hasOrigin = git remote get-url origin 2>$null
  if (-not $hasOrigin) {
    git remote add origin "https://github.com/$owner/$WebRepo.git"
  }
  git push -u origin main
  if ($LASTEXITCODE -ne 0) { throw "Day code len $owner/$WebRepo that bai." }
}

# 4. Enable GitHub Pages (workflow build type)
Write-Host "`n[2/3] Dang bat GitHub Pages cho $owner/$WebRepo ..." -ForegroundColor Cyan
gh api --method POST "repos/$owner/$WebRepo/pages" -f build_type=workflow 1>$null 2>$null
if ($LASTEXITCODE -ne 0) {
  gh api --method PUT "repos/$owner/$WebRepo/pages" -f build_type=workflow 1>$null 2>$null
}

# 5. Create PRIVATE GitHub Database repo (ninlingo-db) & seed db/accounts_store.json
$dbExists = Test-GhRepo "$owner/$DbRepo"

if (-not $dbExists) {
  Write-Host "`n[3/3] Dang tao kho Database RIENG TU (Private): $owner/$DbRepo ..." -ForegroundColor Cyan
  gh repo create "$owner/$DbRepo" --private --description "NinLingo Private User Database (accounts, learners & learning progress)" --add-readme
  if ($LASTEXITCODE -ne 0) { throw "Tao repo $owner/$DbRepo that bai." }
  Start-Sleep -Seconds 3
  $seedJson = '{"accounts":{},"states":{}}'
  if (Test-Path (Join-Path $AppDir "data\accounts_store.json")) {
    $seedJson = Get-Content -Raw -Encoding UTF8 (Join-Path $AppDir "data\accounts_store.json")
  }
  $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($seedJson))
  gh api --method PUT "repos/$owner/$DbRepo/contents/db/accounts_store.json" `
    -f message="init: NinLingo private database" `
    -f content="$b64" `
    -f branch="main" 1>$null
  if ($LASTEXITCODE -ne 0) { throw "Khoi tao db/accounts_store.json that bai." }
  Write-Host "[OK] Da khoi tao db/accounts_store.json trong repo rieng tu $owner/$DbRepo!" -ForegroundColor Green
} else {
  Write-Host "`n[3/3] Kho Database $owner/$DbRepo da ton tai - giu nguyen du lieu hien co." -ForegroundColor Green
}

$liveUrl = "https://$owner.github.io/$WebRepo/"
Write-Host "`n=============================================" -ForegroundColor Green
Write-Host "  HOAN TAT DANG WEB NINLINGO!" -ForegroundColor Green
Write-Host "  Web URL    : $liveUrl" -ForegroundColor Yellow
Write-Host "  Database   : https://github.com/$owner/$DbRepo (Private)" -ForegroundColor Yellow
Write-Host "=============================================" -ForegroundColor Green
Write-Host "Luu y: GitHub Actions dang build trang web (~30-60 giay)." -ForegroundColor Gray
Write-Host "Sau khi mo web, vao muc 'Tai khoan & GitHub DB' de ket noi token cho repo $DbRepo." -ForegroundColor Gray
