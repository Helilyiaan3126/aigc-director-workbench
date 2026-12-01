param(
    [switch]$NoBrowser,
    [switch]$Restart,
    [string]$StudioRoot = $(if ($env:AIGC_STUDIO_ROOT) { $env:AIGC_STUDIO_ROOT } elseif ($env:STUDIO_ROOT) { $env:STUDIO_ROOT } else { Join-Path $PSScriptRoot "demo_studio" }),
    [int]$WebPort = $(if ($env:WORKBENCH_WEB_PORT) { [int]$env:WORKBENCH_WEB_PORT } else { 17372 }),
    [int]$BridgePort = $(if ($env:WORKBENCH_BRIDGE_PORT) { [int]$env:WORKBENCH_BRIDGE_PORT } elseif ($env:STUDIO_BRIDGE_PORT) { [int]$env:STUDIO_BRIDGE_PORT } else { 17373 }),
    [int]$AgentPort = $(if ($env:WORKBENCH_AGENT_PORT) { [int]$env:WORKBENCH_AGENT_PORT } else { 17371 }),
    [string]$EngineUrl = $(if ($env:H3_ENGINE_URL) { $env:H3_ENGINE_URL } else { "http://127.0.0.1:8199" }),
    [string]$EngineDir = $(if ($env:H3_ENGINE_DIR) { $env:H3_ENGINE_DIR } else { "" }),
    [string]$EnginePython = $(if ($env:H3_ENGINE_PYTHON) { $env:H3_ENGINE_PYTHON } else { "" }),
    [switch]$SkipEngine,
    [switch]$SkipAgent
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogsDir = Join-Path $Root ".workbench-logs"
$RuntimeFile = Join-Path $Root ".workbench-runtime.json"
New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null

# Ensure StudioRoot/projects exists for first-time demo runs
if ($StudioRoot) {
    $projectsDir = Join-Path $StudioRoot "projects"
    if (-not (Test-Path -LiteralPath $projectsDir)) {
        New-Item -ItemType Directory -Force -Path $projectsDir | Out-Null
    }
}

function Test-TcpPort {
    param([string]$TargetHost, [int]$Port)
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $iar = $client.BeginConnect($TargetHost, $Port, $null, $null)
        $ok = $iar.AsyncWaitHandle.WaitOne(400, $false)
        if ($ok -and $client.Connected) {
            $client.EndConnect($iar)
            $client.Close()
            return $true
        }
        $client.Close()
        return $false
    } catch {
        return $false
    }
}

function Get-PortOwner {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $conn) { return $null }
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($conn.OwningProcess)" -ErrorAction SilentlyContinue
    return [pscustomobject]@{
        Pid = [int]$conn.OwningProcess
        Name = $proc.Name
        CommandLine = $proc.CommandLine
    }
}

function Test-IsStudioBridge {
    param([int]$Port)
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
        return ($res.ok -eq $true -and ($res.service -eq "aigc-studio-bridge" -or $res.service -eq "studio-bridge"))
    } catch {
        return $false
    }
}

function Test-IsWorkbenchWeb {
    param([int]$Port)
    try {
        $res = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/src/studio-ext/api.ts" -UseBasicParsing -TimeoutSec 3
        return ($res.StatusCode -eq 200 -and $res.Content -match "studioBridgeUrl")
    } catch {
        return $false
    }
}

function Get-LocalH3EnginePort {
    param([string]$Url)
    $uri = $null
    if ([uri]::TryCreate($Url, [UriKind]::Absolute, [ref]$uri) -and $uri.Host -in @("127.0.0.1", "localhost")) {
        return $uri.Port
    }
    return 0
}

function Test-IsH3Engine {
    try {
        $res = Invoke-RestMethod -Uri "$($EngineUrl.TrimEnd('/'))/api/health" -TimeoutSec 2
        return ($res.ok -eq $true -and $res.engine -eq "h3-engine")
    } catch {
        return $false
    }
}

function Test-IsCanvasAgent {
    param([int]$Port)
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/config" -TimeoutSec 2
        return ($res.ok -eq $true -and [int]$res.protocolVersion -ge 6)
    } catch {
        return $false
    }
}

function Stop-ConflictingProcessIfAllowed {
    param(
        [int]$Port,
        [string]$Label,
        [switch]$ForceRestart,
        [string]$TargetHost = "127.0.0.1"
    )
    $owner = Get-PortOwner -Port $Port
    if (-not $owner) { return }
    $isViteOrBridge = ($owner.Name -eq "node.exe") -and (
        $owner.CommandLine -match "vite" -or
        $owner.CommandLine -match "bridge[\\/]src[\\/]index\.ts"
    )
    $isOwnedService = if ($Label -eq "H3 Engine") {
        $owner.CommandLine -match 'h3-engine[\\/]src[\\/]server\.py'
    } elseif ($Label -eq "Canvas Agent") {
        ($owner.Name -eq "node.exe") -and ($owner.CommandLine -match 'canvas-agent[\\/](dist|src)[\\/]index\.(js|ts)')
    } else {
        $isViteOrBridge
    }
    if ($ForceRestart -or $isOwnedService) {
        Write-Host "[$Label] 端口 $Port 被旧进程占用 (PID $($owner.Pid))，正在清理..." -ForegroundColor Yellow
        Stop-Process -Id $owner.Pid -Force -ErrorAction Stop
        for ($i = 0; $i -lt 20; $i++) {
            if (-not (Test-TcpPort -TargetHost $TargetHost -Port $Port)) { break }
            Start-Sleep -Milliseconds 150
        }
    } else {
        throw "[$Label] 端口 $Port 已被其他程序占用 (PID $($owner.Pid), $($owner.Name))，请先释放端口或通过环境变量修改端口后再启动。"
    }
}

if ($Restart) {
    $stopScript = Join-Path $Root "stop-workbench.ps1"
    if (Test-Path $stopScript) {
        & $stopScript
    }
}

$runtime = [ordered]@{
    startedAt = (Get-Date).ToString("o")
    bridgePid = $null
    webPid = $null
    agentPid = $null
    enginePid = $null
    bridgePort = $BridgePort
    webPort = $WebPort
    agentPort = $AgentPort
}

if (Test-TcpPort -TargetHost "127.0.0.1" -Port $BridgePort) {
    if ((Test-IsStudioBridge -Port $BridgePort) -and (-not $Restart)) {
        Write-Host "[Studio Bridge] 已在运行: http://127.0.0.1:$BridgePort" -ForegroundColor Yellow
    } else {
        Stop-ConflictingProcessIfAllowed -Port $BridgePort -Label "Studio Bridge" -ForceRestart:$Restart
    }
}

if (-not (Test-TcpPort -TargetHost "127.0.0.1" -Port $BridgePort)) {
    $bridgeOut = Join-Path $LogsDir "bridge.out.log"
    $bridgeErr = Join-Path $LogsDir "bridge.err.log"
    $env:AIGC_STUDIO_ROOT = $StudioRoot
    $env:STUDIO_ROOT = $StudioRoot
    $env:WORKBENCH_BRIDGE_PORT = "$BridgePort"
    $env:STUDIO_BRIDGE_PORT = "$BridgePort"
    $env:STUDIO_BRIDGE_HOST = "127.0.0.1"
    $env:H3_ENGINE_URL = $EngineUrl
    $bridgeProc = Start-Process -FilePath "node" `
        -ArgumentList @("bridge/src/index.ts") `
        -WorkingDirectory $Root `
        -WindowStyle Hidden `
        -RedirectStandardOutput $bridgeOut `
        -RedirectStandardError $bridgeErr `
        -PassThru
    $runtime.bridgePid = $bridgeProc.Id
    Write-Host "[Studio Bridge] 启动中 (PID $($bridgeProc.Id)) -> http://127.0.0.1:$BridgePort" -ForegroundColor Cyan
}

if (Test-TcpPort -TargetHost "127.0.0.1" -Port $WebPort) {
    if ((Test-IsWorkbenchWeb -Port $WebPort) -and (-not $Restart)) {
        Write-Host "[Workbench Web] 已在运行: http://127.0.0.1:$WebPort" -ForegroundColor Yellow
    } else {
        Stop-ConflictingProcessIfAllowed -Port $WebPort -Label "Workbench Web" -ForceRestart:$Restart
    }
}

if (-not (Test-TcpPort -TargetHost "127.0.0.1" -Port $WebPort)) {
    $webOut = Join-Path $LogsDir "web.out.log"
    $webErr = Join-Path $LogsDir "web.err.log"
    $webDir = Join-Path $Root "web"
    $viteBin = Join-Path $webDir "node_modules\vite\bin\vite.js"
    if (-not (Test-Path -LiteralPath $viteBin -PathType Leaf)) {
        throw "[Workbench Web] 未找到 $viteBin，请先在 web/ 目录执行 bun install 或 npm install。"
    }
    $prevBridgeUrl = $env:VITE_STUDIO_BRIDGE_URL
    try {
        $env:VITE_STUDIO_BRIDGE_URL = "http://127.0.0.1:$BridgePort"
        $webProc = Start-Process -FilePath "node" `
            -ArgumentList @($viteBin, "--host", "127.0.0.1", "--port", "$WebPort", "--strictPort") `
            -WorkingDirectory $webDir `
            -WindowStyle Hidden `
            -RedirectStandardOutput $webOut `
            -RedirectStandardError $webErr `
            -PassThru
    } finally {
        $env:VITE_STUDIO_BRIDGE_URL = $prevBridgeUrl
    }
    $runtime.webPid = $webProc.Id
    Write-Host "[Workbench Web] 启动中 (PID $($webProc.Id)) -> http://127.0.0.1:$WebPort" -ForegroundColor Cyan
}

$enginePort = Get-LocalH3EnginePort -Url $EngineUrl
$engineHost = "127.0.0.1"
$engineReady = $false
$engineProc = $null
if (-not $SkipEngine -and $enginePort -gt 0 -and $EngineDir -and $EnginePython) {
    $engineServer = Join-Path $EngineDir "src\server.py"
    if ((Test-Path -LiteralPath $EnginePython -PathType Leaf) -and (Test-Path -LiteralPath $engineServer -PathType Leaf)) {
        $engineHost = ([uri]$EngineUrl).Host
        try {
            if ($enginePort -in @($BridgePort, $WebPort)) {
                throw "端口 $enginePort 已分配给工作台。"
            }
            if (Test-TcpPort -TargetHost $engineHost -Port $enginePort) {
                if ((Test-IsH3Engine) -and (-not $Restart)) {
                    $engineReady = $true
                } else {
                    Stop-ConflictingProcessIfAllowed -Port $enginePort -Label "H3 Engine" -ForceRestart:$Restart -TargetHost $engineHost
                }
            }
            if (-not $engineReady -and -not (Test-TcpPort -TargetHost $engineHost -Port $enginePort)) {
                $engineConfigPath = Join-Path $EngineDir "engine_config.json"
                if (Test-Path -LiteralPath $engineConfigPath -PathType Leaf) {
                    $engineConfig = Get-Content -LiteralPath $engineConfigPath -Raw | ConvertFrom-Json
                    $configuredPort = 8199
                    if ($engineConfig.port) { $configuredPort = [int]$engineConfig.port }
                    if ($enginePort -ne $configuredPort) {
                        throw "请求端口 $enginePort 与 H3 Engine 配置端口 $configuredPort 不一致。"
                    }
                }
                $engineLogs = Join-Path $EngineDir "logs"
                New-Item -ItemType Directory -Force -Path $engineLogs | Out-Null
                $engineProc = Start-Process -FilePath $EnginePython `
                    -ArgumentList @($engineServer) `
                    -WorkingDirectory $EngineDir `
                    -WindowStyle Hidden `
                    -RedirectStandardOutput (Join-Path $engineLogs "h3-engine.out.log") `
                    -RedirectStandardError (Join-Path $engineLogs "h3-engine.err.log") `
                    -PassThru
                $runtime.enginePid = $engineProc.Id
                Write-Host "[H3 Engine] 启动中 (PID $($engineProc.Id)) -> $EngineUrl" -ForegroundColor Cyan
            }
        } catch {
            Write-Warning "[H3 Engine] $($_.Exception.Message)"
        }
    }
}

$agentEntry = Join-Path $Root "canvas-agent\dist\index.js"
$agentReady = $false
$agentProc = $null
$defaultAgentModel = if ($env:CANVAS_AGENT_DEFAULT_MODEL) { $env:CANVAS_AGENT_DEFAULT_MODEL } else { "gpt-6.2-astra" }
$defaultAgentEffort = if ($env:CANVAS_AGENT_DEFAULT_EFFORT) { $env:CANVAS_AGENT_DEFAULT_EFFORT } else { "medium" }
if (-not $SkipAgent) {
    try {
        if ($AgentPort -in @($BridgePort, $WebPort)) {
            throw "端口 $AgentPort 已分配给工作台。"
        }
        if (Test-TcpPort -TargetHost "127.0.0.1" -Port $AgentPort) {
            if ((Test-IsCanvasAgent -Port $AgentPort) -and (-not $Restart)) {
                $agentReady = $true
                Write-Host "[Canvas Agent] 已在运行: http://127.0.0.1:$AgentPort" -ForegroundColor Yellow
            } else {
                Stop-ConflictingProcessIfAllowed -Port $AgentPort -Label "Canvas Agent" -ForceRestart:$Restart
            }
        }
        if (-not $agentReady -and -not (Test-TcpPort -TargetHost "127.0.0.1" -Port $AgentPort)) {
            if (Test-Path -LiteralPath $agentEntry -PathType Leaf) {
                $agentOut = Join-Path $LogsDir "agent.out.log"
                $agentErr = Join-Path $LogsDir "agent.err.log"
                $prevPort = $env:PORT
                $prevTrustedOrigins = $env:CANVAS_AGENT_TRUSTED_ORIGINS
                $prevDefaultModel = $env:CANVAS_AGENT_DEFAULT_MODEL
                $prevDefaultEffort = $env:CANVAS_AGENT_DEFAULT_EFFORT
                try {
                    $env:PORT = "$AgentPort"
                    $env:CANVAS_AGENT_TRUSTED_ORIGINS = "http://127.0.0.1:$WebPort,http://localhost:$WebPort"
                    $env:CANVAS_AGENT_DEFAULT_MODEL = $defaultAgentModel
                    $env:CANVAS_AGENT_DEFAULT_EFFORT = $defaultAgentEffort
                    $agentProc = Start-Process -FilePath "node" `
                        -ArgumentList @("canvas-agent/dist/index.js") `
                        -WorkingDirectory $Root `
                        -WindowStyle Hidden `
                        -RedirectStandardOutput $agentOut `
                        -RedirectStandardError $agentErr `
                        -PassThru
                } finally {
                    $env:PORT = $prevPort
                    $env:CANVAS_AGENT_TRUSTED_ORIGINS = $prevTrustedOrigins
                    $env:CANVAS_AGENT_DEFAULT_MODEL = $prevDefaultModel
                    $env:CANVAS_AGENT_DEFAULT_EFFORT = $prevDefaultEffort
                }
                $runtime.agentPid = $agentProc.Id
                Write-Host "[Canvas Agent] 启动中 (PID $($agentProc.Id)) -> http://127.0.0.1:$AgentPort" -ForegroundColor Cyan
            } else {
                Write-Warning "[Canvas Agent] 未找到构建产物 ($agentEntry)，如需本地 Agent 请先在 canvas-agent 目录执行 npm install && npm run build。"
            }
        }
    } catch {
        Write-Warning "[Canvas Agent] $($_.Exception.Message)"
    }
}

$runtime | ConvertTo-Json | Set-Content -Path $RuntimeFile -Encoding UTF8

# Wait for Bridge, Web, Canvas Agent, and H3 Engine identity readiness
$bridgeReady = $false
$webReady = $false
for ($i = 0; $i -lt 40; $i++) {
    if (-not $bridgeReady) { $bridgeReady = Test-IsStudioBridge -Port $BridgePort }
    if (-not $webReady) { $webReady = Test-IsWorkbenchWeb -Port $WebPort }
    if (-not $SkipAgent -and -not $agentReady -and (Test-TcpPort -TargetHost "127.0.0.1" -Port $AgentPort)) {
        $agentReady = Test-IsCanvasAgent -Port $AgentPort
    }
    if ($runtime.enginePid -and -not $engineReady -and (Test-TcpPort -TargetHost $engineHost -Port $enginePort)) {
        $engineReady = Test-IsH3Engine
    }
    $agentDone = $SkipAgent -or (-not $runtime.agentPid) -or $agentReady -or ($agentProc -and $agentProc.HasExited)
    $engineDone = (-not $runtime.enginePid) -or $engineReady -or ($engineProc -and $engineProc.HasExited)
    if ($bridgeReady -and $webReady -and $agentDone -and $engineDone) { break }
    Start-Sleep -Milliseconds 300
}

if ($bridgeReady) {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$BridgePort/api/health" -TimeoutSec 2
    Write-Host "[Studio Bridge] 就绪 (studioRoot=$StudioRoot, active_project=$($health.activeProject))" -ForegroundColor Green
} else {
    Write-Host "[Studio Bridge] 警告：未通过健康检查，请查看 .workbench-logs\bridge.err.log" -ForegroundColor Red
}

if ($webReady) {
    Write-Host "[Workbench Web] 就绪 -> http://127.0.0.1:$WebPort/projects" -ForegroundColor Green
} else {
    Write-Host "[Workbench Web] 警告：前端未通过模块校验，请查看 .workbench-logs\web.err.log" -ForegroundColor Red
}

if (-not $SkipAgent) {
    if ($agentReady -or (Test-IsCanvasAgent -Port $AgentPort)) {
        Write-Host "[Canvas Agent] 就绪 -> http://127.0.0.1:$AgentPort (默认模型: $defaultAgentModel / $defaultAgentEffort)" -ForegroundColor Green
    } else {
        Write-Warning "[Canvas Agent] 当前未就绪 (http://127.0.0.1:$AgentPort)，请查看 .workbench-logs\agent.err.log"
    }
}

if ($engineReady -or (Test-IsH3Engine)) {
    Write-Host "[H3 Engine] 在线 ($EngineUrl)" -ForegroundColor Green
} else {
    Write-Warning "[H3 Engine] 当前离线 ($EngineUrl) — 不影响项目管理、画布与云端渠道；如需本地出片请启动 H3 Engine 或配置 H3_ENGINE_DIR / H3_ENGINE_PYTHON。"
}

$targetUrl = "http://127.0.0.1:$WebPort/projects"
Write-Host "总控台地址: $targetUrl" -ForegroundColor Green
Write-Host "停止服务请运行: .\stop-workbench.ps1" -ForegroundColor DarkGray

if (-not $NoBrowser) {
    if ($bridgeReady -and $webReady) {
        Start-Process $targetUrl | Out-Null
    } else {
        throw "AIGC-Workbench 启动未完全就绪，请检查上方日志提示。"
    }
}
