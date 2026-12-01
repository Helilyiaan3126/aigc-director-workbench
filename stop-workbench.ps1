$ErrorActionPreference = "SilentlyContinue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RuntimeFile = Join-Path $Root ".workbench-runtime.json"

if (-not (Test-Path $RuntimeFile)) {
    Write-Host "未发现运行中的 AIGC-Workbench 记录文件 (.workbench-runtime.json)。" -ForegroundColor Yellow
    exit 0
}

$runtime = Get-Content -Path $RuntimeFile -Raw | ConvertFrom-Json
foreach ($entry in @(
    @{ Name = "Workbench Web"; Pid = $runtime.webPid },
    @{ Name = "Studio Bridge"; Pid = $runtime.bridgePid },
    @{ Name = "Canvas Agent"; Pid = $runtime.agentPid },
    @{ Name = "H3 Engine"; Pid = $runtime.enginePid }
)) {
    if ($entry.Pid) {
        $proc = Get-Process -Id ([int]$entry.Pid) -ErrorAction SilentlyContinue
        if ($proc) {
            Stop-Process -Id $proc.Id -Force
            Write-Host "已停止 $($entry.Name) (PID $($entry.Pid))" -ForegroundColor Green
        } else {
            Write-Host "$($entry.Name) (PID $($entry.Pid)) 已退出" -ForegroundColor DarkGray
        }
    }
}

Remove-Item -Path $RuntimeFile -Force -ErrorAction SilentlyContinue
Write-Host "AIGC-Workbench 已停止（未影响浏览器窗口及 ComfyUI）。" -ForegroundColor Cyan
