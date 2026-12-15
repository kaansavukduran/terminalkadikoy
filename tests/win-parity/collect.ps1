# Runs every case in real Windows shells and saves the output as JSON.
# Used by .github/workflows/win-parity.yml on windows-latest.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$cases = Get-Content (Join-Path $PSScriptRoot 'cases.json') -Raw | ConvertFrom-Json
$root = 'C:\tk'
$stamp = Get-Date -Year 2026 -Month 12 -Day 9 -Hour 7 -Minute 33 -Second 0
function New-Home($dir) {
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory $dir | Out-Null
  foreach ($d in 'Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Documents\projects') { New-Item -ItemType Directory (Join-Path $dir $d) | Out-Null }
  $files = @{
    'Documents\notes.txt' = "Terminal Kadıköy`r`nBuy bread`r`nCall Ayşe`r`nLearn the terminal`r`n"
    'Documents\todo.txt' = "Get-ChildItem`r`nSet-Location`r`nNew-Item`r`nCopy-Item`r`nMove-Item`r`nRemove-Item`r`n"
    'Documents\projects\README.md' = "# My project`r`n`r`nThis is a sample project.`r`n"
    'Downloads\photo.jpg' = 'JFIF-binary-data'
    'Music\playlist.txt' = "Barış Manço - Dönence`r`nSezen Aksu - Gidiyorum`r`nMFÖ - Ele Güne Karşı`r`n"
  }
  foreach ($k in $files.Keys) { [IO.File]::WriteAllText((Join-Path $dir $k), $files[$k], (New-Object Text.UTF8Encoding $false)) }
  Get-ChildItem $dir -Recurse | ForEach-Object { $_.LastWriteTime = $stamp }
  (Get-Item $dir).LastWriteTime = $stamp
  # the parent folder is the '..' line of dir
  (Get-Item $root).LastWriteTime = $stamp
}
function Run($exe, $argv, $dir) {
  $psi = New-Object Diagnostics.ProcessStartInfo $exe
  foreach ($a in $argv) { $psi.ArgumentList.Add($a) }
  $psi.WorkingDirectory = $dir
  if ($exe -ne 'pwsh.exe') {
    # do not leak pwsh's module path and folder into Windows PowerShell or cmd
    $psi.Environment.Remove('PSModulePath') | Out-Null
    $psi.Environment['PATH'] = (($env:PATH -split ';') | Where-Object { $_ -notmatch '\\PowerShell\\7' }) -join ';'
  }
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $o = $p.StandardOutput.ReadToEndAsync(); $e = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit(30000)) { $p.Kill(); return @{ out = $o.Result; err = 'TIMEOUT'; code = -1 } }
  return @{ out = $o.Result; err = $e.Result; code = $p.ExitCode }
}
$results = @()
$i = 0
foreach ($c in $cases.ps) {
  foreach ($host_ in @(@{ n = '7'; exe = 'pwsh.exe' }, @{ n = '5'; exe = 'powershell.exe' })) {
    $i++; $dir = "$root\$i"; New-Home $dir
    # only PowerShell 7 has $PSStyle; 5.1 gets the command alone, so error positions stay true
    $line = if ($host_.n -eq '7') { "`$PSStyle.OutputRendering='PlainText' 2>`$null; $c" } else { $c }
    $r = Run $host_.exe @('-NoLogo', '-NoProfile', '-NonInteractive', '-Command', $line) $dir
    $results += [pscustomobject]@{ shell = $host_.n; cmd = $c; dir = $dir; out = $r.out; err = $r.err; code = $r.code }
  }
}
foreach ($c in $cases.cmd) {
  $i++; $dir = "$root\$i"; New-Home $dir
  $r = Run 'cmd.exe' @('/d', '/c', $c) $dir
  $results += [pscustomobject]@{ shell = 'cmd'; cmd = $c; dir = $dir; out = $r.out; err = $r.err; code = $r.code }
}
$info = [pscustomobject]@{ pwsh = (& pwsh -NoProfile -Command '$PSVersionTable.PSVersion.ToString()'); winps = (& powershell -NoProfile -Command '$PSVersionTable.PSVersion.ToString()'); os = [Environment]::OSVersion.VersionString; user = $env:USERNAME; computer = $env:COMPUTERNAME; date = (Get-Date -Format 'yyyy-MM-dd') }
New-Item -ItemType Directory out -Force | Out-Null
[pscustomobject]@{ info = $info; results = $results } | ConvertTo-Json -Depth 4 | Set-Content out/win-parity.json -Encoding utf8
Write-Output "cases: $($results.Count)"
