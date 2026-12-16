# dsh-gpt-sop 更新脚本
#
# 用途：把插件源目录（本目录）的最新文件同步到 DSH profile，并做一次基本校验。
# 和 install.ps1 的区别：install 只装一次（含首次写 cordis.patch.yml），
# update 用于日常迭代：改完 client.js / index.js 后跑一遍，重启 DSH 即可生效。
#
# 用法：
#   .\update.ps1            # 只同步，不改版本号
#   .\update.ps1 -Bump      # 先把 patch 版本 +1（0.1.0 -> 0.1.1）再同步
#
# 不修改 GPTSOP 任何文件；不碰 profile 里其它插件配置。

param([switch]$Bump)

$ErrorActionPreference = 'Stop'
$PluginSrc  = Split-Path -Parent $MyInvocation.MyCommand.Path
$PluginName = 'dsh-gpt-sop'
$ProfileDir = Join-Path $env:USERPROFILE '.dsh\profiles\web'
$NodeModules = Join-Path $ProfileDir 'node_modules'
$Target     = Join-Path $NodeModules $PluginName
$PatchFile  = Join-Path $ProfileDir 'cordis.patch.yml'
$PkgFile    = Join-Path $PluginSrc 'package.json'

Write-Host ''
Write-Host '=== dsh-gpt-sop 更新 ===' -ForegroundColor Cyan

if (-not (Test-Path $ProfileDir)) {
  Write-Host "✘ 找不到 profile 目录：$ProfileDir（先启动一次 DSH）" -ForegroundColor Red
  exit 1
}
if (-not (Test-Path $PkgFile)) {
  Write-Host "✘ 找不到 $PkgFile" -ForegroundColor Red
  exit 1
}

# --- 1. 读取当前版本，必要时升 patch ---
$pkg = Get-Content $PkgFile -Raw -Encoding UTF8 | ConvertFrom-Json
$oldVersion = [string]$pkg.version
$newVersion = $oldVersion
if ($Bump) {
  $parts = $oldVersion.Split('.')
  if ($parts.Length -ne 3) {
    Write-Host "✘ 版本号不是 x.y.z 形式：$oldVersion" -ForegroundColor Red
    exit 1
  }
  $parts[2] = [string]([int]$parts[2] + 1)
  $newVersion = $parts -join '.'
  $raw = Get-Content $PkgFile -Raw -Encoding UTF8
  $raw = $raw -replace ('"version"\s*:\s*"' + [regex]::Escape($oldVersion) + '"'), ('"version": "' + $newVersion + '"')
  Set-Content -Path $PkgFile -Value $raw -Encoding UTF8 -NoNewline
  Write-Host "[1/3] 版本 $oldVersion -> $newVersion（已写回 package.json）" -ForegroundColor Green
} else {
  Write-Host "[1/3] 版本 $oldVersion（未升版本，需要的话加 -Bump）" -ForegroundColor Yellow
}

# --- 2. 同步到 profile node_modules ---
if (Test-Path $Target) {
  Remove-Item -Recurse -Force $Target
}
New-Item -ItemType Directory -Path $Target -Force | Out-Null

$copyList = @('index.js', 'client.js', 'package.json', 'cordis.patch.yml')
if (Test-Path (Join-Path $PluginSrc 'README.md')) { $copyList += 'README.md' }
foreach ($f in $copyList) {
  $src = Join-Path $PluginSrc $f
  if (Test-Path $src) {
    Copy-Item $src -Destination (Join-Path $Target $f) -Force
  } else {
    Write-Host "  ⚠ 缺少文件：$f" -ForegroundColor Yellow
  }
}
Write-Host "[2/3] 已同步到 $Target" -ForegroundColor Green

# --- 3. 确认 patch 行还在，并校验已装版本 ---
if (-not (Test-Path $PatchFile)) {
  Write-Host "⚠ 找不到 $PatchFile，请先跑一次 install.ps1" -ForegroundColor Yellow
} elseif (-not ((Get-Content $PatchFile -Raw -Encoding UTF8) -match 'name:\s*dsh-gpt-sop')) {
  Write-Host "⚠ cordis.patch.yml 里没有本插件行，请先跑一次 install.ps1" -ForegroundColor Yellow
} else {
  Write-Host '[3/3] cordis.patch.yml 中插件行存在' -ForegroundColor Green
}

$installedPkg = Join-Path $Target 'package.json'
if (Test-Path $installedPkg) {
  $installedVersion = (Get-Content $installedPkg -Raw -Encoding UTF8 | ConvertFrom-Json).version
  Write-Host ''
  Write-Host "已装版本 : $installedVersion" -ForegroundColor Cyan
  Write-Host '生效方式 : 完全退出并重启 DSH（刷新页面不够）' -ForegroundColor Cyan
}
Write-Host ''
