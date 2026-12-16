# dsh-gpt-sop 卸载脚本
#
# 只移除本插件自己加的东西，不碰 profile 里其它插件：
#   1. 删掉 node_modules/dsh-gpt-sop 目录
#   2. 从 cordis.patch.yml 里摘掉本插件那一块（按注释标记定位）
#   3. 备份原 patch 文件

$ErrorActionPreference = 'Stop'
$PluginName  = 'dsh-gpt-sop'
$ProfileDir  = Join-Path $env:USERPROFILE '.dsh\profiles\web'
$Target      = Join-Path $ProfileDir 'node_modules\$PluginName'
$PatchFile   = Join-Path $ProfileDir 'cordis.patch.yml'

Write-Host ''
Write-Host '=== dsh-gpt-sop 卸载 ===' -ForegroundColor Cyan
Write-Host ''

# --- 1. 删除插件目录 ---
if (Test-Path $Target) {
  Remove-Item -Recurse -Force $Target
  Write-Host "[1/2] 已删除 $Target" -ForegroundColor Green
} else {
  Write-Host "[1/2] 插件目录不存在，跳过" -ForegroundColor Yellow
}

# --- 2. 从 patch 里摘掉本插件块 ---
if (Test-Path $PatchFile) {
  $backup = "$PatchFile.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  Copy-Item $PatchFile $backup -Force
  Write-Host "  已备份原配置到 $backup" -ForegroundColor DarkGray

  $text = Get-Content $PatchFile -Raw -Encoding UTF8

  # 匹配「# dsh-gpt-sop ...」注释开头，直到该 insert 块的 config 行结束
  $pattern = '(?ms)^\s*#\s*dsh-gpt-sop[^\r\n]*\r?\n- insert:\s*\r?\n\s*- id:\s*gpt-sop\r?\n\s*name:\s*dsh-gpt-sop\r?\n\s*config:\s*\r?\n\s*staticDir:[^\r\n]*\r?\n?'
  $new = [regex]::Replace($text, $pattern, '')

  # 如果自动匹配失败，退化为按行过滤：删掉 id: gpt-sop 那三行 + 注释
  if ($new -eq $text) {
    $lines = Get-Content $PatchFile -Encoding UTF8
    $kept = @()
    $skip = 0
    for ($i = 0; $i -lt $lines.Count; $i++) {
      $line = $lines[$i]
      if ($line -match '#\s*dsh-gpt-sop') {
        # 往上如果上一个保留行是 `- insert:` 且本块只有我们这一项，也一并去掉
        if ($kept.Count -gt 0 -and $kept[-1] -match '^- insert:\s*$') { $kept.RemoveAt($kept.Count - 1) }
        $skip = 4
        continue
      }
      if ($skip -gt 0) {
        if ($line -match '^\s*-\s*id:\s*gpt-sop' -or $line -match '^\s*name:\s*dsh-gpt-sop' -or
            $line -match '^\s*config:\s*$' -or $line -match '^\s*staticDir:') {
          continue
        }
        $skip = 0
      }
      $kept += $line
    }
    $new = ($kept -join "`r`n")
  }

  Set-Content -Path $PatchFile -Value $new -Encoding UTF8 -NoNewline
  Write-Host "[2/2] 已从 cordis.patch.yml 移除本插件配置" -ForegroundColor Green
} else {
  Write-Host "[2/2] 找不到 cordis.patch.yml，跳过" -ForegroundColor Yellow
}

Write-Host ''
Write-Host '卸载完成。重启 DSH 后左侧栏入口消失。' -ForegroundColor Cyan
Write-Host '如需彻底复原配置，用上面备份的 .bak-时间戳 文件覆盖 cordis.patch.yml。'
Write-Host ''
