# dsh-gpt-sop 安装 / 卸载脚本
#
# 做的事只有三件，全部可逆：
#   1. 把本插件目录复制进 DSH profile 的 node_modules（不建符号链接，避免 Windows 权限问题）
#   2. 在 profile 的 cordis.patch.yml 里确认有本插件那一行（幂等，已存在就跳过）
#   3. 打印后续手动步骤
#
# 不修改 GPTSOP 任何文件；不碰 profile 里已有的其它插件配置。

$ErrorActionPreference = 'Stop'
$PluginSrc  = Split-Path -Parent $MyInvocation.MyCommand.Path
$PluginName = 'dsh-gpt-sop'
$ProfileDir = Join-Path $env:USERPROFILE '.dsh\profiles\web'
$NodeModules = Join-Path $ProfileDir 'node_modules'
$Target     = Join-Path $NodeModules $PluginName
$PatchFile  = Join-Path $ProfileDir 'cordis.patch.yml'

Write-Host ''
Write-Host '=== dsh-gpt-sop 安装 ===' -ForegroundColor Cyan
Write-Host "插件源目录 : $PluginSrc"
Write-Host "目标 profile: $ProfileDir"
Write-Host ''

# --- 0. 前置检查 ---
if (-not (Test-Path $ProfileDir)) {
  Write-Host "✘ 找不到 profile 目录：$ProfileDir" -ForegroundColor Red
  Write-Host '  请先至少启动过一次 DSH（会生成 ~/.dsh/profiles/web）。'
  exit 1
}
if (-not (Test-Path $PatchFile)) {
  Write-Host "✘ 找不到 $PatchFile" -ForegroundColor Red
  exit 1
}

# --- 1. 复制插件到 node_modules ---
# 先删旧副本，保证升级时不会残留旧文件；只删我们自己的目录
if (Test-Path $Target) {
  Write-Host "[1/3] 发现已安装版本，先移除旧副本"
  Remove-Item -Recurse -Force $Target
}
New-Item -ItemType Directory -Path $Target -Force | Out-Null

# 只复制运行必需的文件，不带 .git / node_modules / 临时文件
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
Write-Host "[1/3] 已复制插件到 $Target" -ForegroundColor Green

# --- 2. 校验 patch 里是否有本插件那一行 ---
$patchText = Get-Content $PatchFile -Raw -Encoding UTF8
if ($patchText -match 'name:\s*dsh-gpt-sop') {
  Write-Host "[2/3] cordis.patch.yml 里已有本插件行，跳过" -ForegroundColor Green
} else {
  # 追加到文件末尾：一个 insert 块只放本插件，避免破坏已有结构
  $block = @"

# dsh-gpt-sop：左侧栏 GPTSOP 入口 + 主面板内嵌
- insert:
    - id: gpt-sop
      name: dsh-gpt-sop
      config:
        staticDir: 'C:/Users/admin/Videos/gpt_image_playground/dist'
"@
  Add-Content -Path $PatchFile -Value $block -Encoding UTF8
  Write-Host "[2/3] 已把本插件行追加到 cordis.patch.yml" -ForegroundColor Green
}

# --- 3. 提示后续步骤 ---
Write-Host "[3/3] 安装完成" -ForegroundColor Green
Write-Host ''
Write-Host '接下来要做的事：' -ForegroundColor Cyan
Write-Host '  1) 确认 GPTSOP 前端已构建：'
Write-Host '       cd C:\Users\admin\Videos\gpt_image_playground'
Write-Host '       npm run build'
Write-Host '     （已存在 dist 可跳过；目录不同就改 cordis.patch.yml 里的 staticDir）'
Write-Host '  2) 完全退出并重启 DSH（不是刷新页面，需要重启宿主进程）'
Write-Host '  3) 左侧栏应出现「GptSop」图标，点开主区域即显示 GPTSOP 界面'
Write-Host ''
Write-Host '如果没出现，按顺序排查：' -ForegroundColor Cyan
Write-Host '  - 面板空白：访问 http://127.0.0.1:3080/gpt-sop/ 看是否 200'
Write-Host '  - 该地址 404：staticDir 指错了，或 dist 没构建'
Write-Host '  - 图标都没出现：插件没被加载，看 DSH 启动日志里是否有 [dsh-gpt-sop]'
Write-Host ''
