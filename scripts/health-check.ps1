param(
    [string]$StudioRoot = $(if ($env:AIGC_STUDIO_ROOT) { $env:AIGC_STUDIO_ROOT } elseif ($env:STUDIO_ROOT) { $env:STUDIO_ROOT } else { Join-Path (Split-Path -Parent $PSScriptRoot) "demo_studio" }),
    [int]$WebPort = $(if ($env:WORKBENCH_WEB_PORT) { [int]$env:WORKBENCH_WEB_PORT } else { 17372 }),
    [int]$BridgePort = $(if ($env:WORKBENCH_BRIDGE_PORT) { [int]$env:WORKBENCH_BRIDGE_PORT } elseif ($env:STUDIO_BRIDGE_PORT) { [int]$env:STUDIO_BRIDGE_PORT } else { 17373 }),
    [int]$AgentPort = $(if ($env:WORKBENCH_AGENT_PORT) { [int]$env:WORKBENCH_AGENT_PORT } else { 17371 }),
    [string]$EngineUrl = $(if ($env:H3_ENGINE_URL) { $env:H3_ENGINE_URL } else { "http://127.0.0.1:8199" }),
    [string]$EngineDir = $(if ($env:H3_ENGINE_DIR) { $env:H3_ENGINE_DIR } else { "" }),
    [string]$EnginePython = $(if ($env:H3_ENGINE_PYTHON) { $env:H3_ENGINE_PYTHON } else { "" }),
    [switch]$Offline
)

$ErrorActionPreference = 'Stop'

function Test-LocalPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        return $client.ConnectAsync('127.0.0.1', $Port).Wait(1200) -and $client.Connected
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

$Root = Split-Path -Parent $PSScriptRoot
$failed = $false

Write-Host '=== AIGC Director Workbench 全链路体检与隔离回归测试 ===' -ForegroundColor Cyan

# 1. Runtime toolchain
try {
    $nodeVer = (& node --version).Trim()
    Write-Host "[OK] Node.js: $nodeVer" -ForegroundColor Green
} catch {
    Write-Host '[FAIL] Node.js 不可用（需要 Node 22.18+ / Node 24+）' -ForegroundColor Red
    $failed = $true
}

if ($EnginePython -and (Test-Path -LiteralPath $EnginePython -PathType Leaf)) {
    $pyVer = (& $EnginePython --version 2>&1).ToString().Trim()
    Write-Host "[OK] H3 Engine Python: $pyVer" -ForegroundColor Green
} else {
    Write-Host '[SKIP] 未配置 H3_ENGINE_PYTHON（仅本地 H3 引擎联调时需要）' -ForegroundColor Yellow
}

# 2. Studio source of truth
$studioJson = Join-Path $StudioRoot 'studio.json'
if (Test-Path -LiteralPath $studioJson -PathType Leaf) {
    $cfg = Get-Content -LiteralPath $studioJson -Raw | ConvertFrom-Json
    Write-Host "[OK] Studio 真源: $StudioRoot (active_project=$($cfg.active_project))" -ForegroundColor Green
} else {
    Write-Host "[INFO] 未检测到 $studioJson（首次启动或新建项目时将自动创建，不阻塞离线测试）" -ForegroundColor Yellow
}

# 3. Live local services (non-destructive identity probes)
if (-not $Offline) {
    if (Test-LocalPort $BridgePort) {
        try {
            $health = Invoke-RestMethod -Uri "http://127.0.0.1:$BridgePort/api/health" -TimeoutSec 3
            if ($health.ok -eq $true -and ($health.service -eq 'aigc-studio-bridge' -or $health.service -eq 'studio-bridge')) {
                Write-Host "[OK] Studio Bridge :$BridgePort 在线 (active=$($health.activeProject), engineHealthy=$($health.engineHealthy))" -ForegroundColor Green
            } else {
                Write-Host "[FAIL] :$BridgePort 响应体不是 Studio Bridge" -ForegroundColor Red
                $failed = $true
            }
        } catch {
            Write-Host "[FAIL] :$BridgePort 健康检查失败: $($_.Exception.Message)" -ForegroundColor Red
            $failed = $true
        }
    } else {
        Write-Host "[SKIP] Studio Bridge :$BridgePort 当前未启动" -ForegroundColor Yellow
    }

    if (Test-LocalPort $WebPort) {
        try {
            $res = Invoke-WebRequest -Uri "http://127.0.0.1:$WebPort/src/studio-ext/api.ts" -UseBasicParsing -TimeoutSec 3
            if ($res.StatusCode -eq 200 -and $res.Content -match 'studioBridgeUrl') {
                Write-Host "[OK] Workbench Web :$WebPort 在线 -> http://127.0.0.1:$WebPort/projects" -ForegroundColor Green
            } else {
                Write-Host "[FAIL] :$WebPort 返回的不是 Director Workbench 前端（可能被其他 Vite 进程占用）" -ForegroundColor Red
                $failed = $true
            }
        } catch {
            Write-Host "[FAIL] :$WebPort 身份校验失败: $($_.Exception.Message)" -ForegroundColor Red
            $failed = $true
        }
    } else {
        Write-Host "[SKIP] Workbench Web :$WebPort 当前未启动" -ForegroundColor Yellow
    }

    if (Test-LocalPort $AgentPort) {
        try {
            $agentCfg = Invoke-RestMethod -Uri "http://127.0.0.1:$AgentPort/config" -TimeoutSec 3
            $agentHealth = Invoke-RestMethod -Uri "http://127.0.0.1:$AgentPort/health" -TimeoutSec 3
            if ($agentCfg.ok -eq $true -and $agentHealth.ok -eq $true -and [int]$agentCfg.protocolVersion -ge 6) {
                $convStatus = $agentHealth.conversation.status
                $mcpSummary = if ($agentHealth.conversation.mcpStatuses) {
                    ($agentHealth.conversation.mcpStatuses.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value.status)" }) -join ", "
                } else { "" }
                Write-Host "[OK] Canvas Agent :$AgentPort 在线 (protocol=v$($agentCfg.protocolVersion), conv=$convStatus$(if ($mcpSummary) { ", mcp=[$mcpSummary]" }))" -ForegroundColor Green
            } else {
                Write-Host "[FAIL] :$AgentPort 响应体不是 Canvas Agent" -ForegroundColor Red
                $failed = $true
            }
        } catch {
            Write-Host "[FAIL] :$AgentPort 健康检查失败: $($_.Exception.Message)" -ForegroundColor Red
            $failed = $true
        }
    } else {
        Write-Host "[SKIP] Canvas Agent :$AgentPort 当前未启动" -ForegroundColor Yellow
    }

    try {
        $null = Invoke-RestMethod -Uri "$($EngineUrl.TrimEnd('/'))/api/health" -TimeoutSec 2
        Write-Host "[OK] H3 Engine 在线 ($EngineUrl)" -ForegroundColor Green
    } catch {
        Write-Host "[INFO] H3 Engine 当前离线 ($EngineUrl) — 不阻塞项目管理/画布/云端渠道；本地拍片前请启动 H3 Engine" -ForegroundColor Yellow
    }
} else {
    Write-Host '[INFO] Offline 模式：已跳过活服务端口探测' -ForegroundColor Yellow
}

# 4. Isolated automated test suites (fixture + fake engine stub only)
Write-Host "`n--- [1/4] Studio Bridge 契约与 E2E 纵向旅程测试 ---" -ForegroundColor Cyan
& node --test (Join-Path $Root 'bridge\tests\bridge.test.ts') (Join-Path $Root 'bridge\tests\e2e-journey.test.ts')
if ($LASTEXITCODE -eq 0) { Write-Host '[OK] bridge tests' -ForegroundColor Green }
else { Write-Host '[FAIL] bridge tests' -ForegroundColor Red; $failed = $true }

Write-Host "`n--- [2/4] 前端 Studio-Ext 规则与 Schema 单测 ---" -ForegroundColor Cyan
$studioExtTests = @(Get-ChildItem -LiteralPath (Join-Path $Root 'web\tests\studio-ext') -Filter '*.test.ts' -File | Sort-Object Name | ForEach-Object { $_.FullName })
& node --test @studioExtTests
if ($LASTEXITCODE -eq 0) { Write-Host '[OK] web studio-ext tests' -ForegroundColor Green }
else { Write-Host '[FAIL] web studio-ext tests' -ForegroundColor Red; $failed = $true }

Write-Host "`n--- [3/4] 可选：外部 H3 Engine 与 Canvas Agent 测试 ---" -ForegroundColor Cyan
if ($EnginePython -and $EngineDir -and (Test-Path -LiteralPath $EnginePython -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $EngineDir 'tests') -PathType Container)) {
    & $EnginePython -m unittest discover -s (Join-Path $EngineDir 'tests') -v
    if ($LASTEXITCODE -eq 0) { Write-Host '[OK] h3-engine tests' -ForegroundColor Green }
    else { Write-Host '[FAIL] h3-engine tests' -ForegroundColor Red; $failed = $true }
} else {
    Write-Host '[SKIP] 未配置本地 H3_ENGINE_DIR/H3_ENGINE_PYTHON，跳过外部 H3 引擎单测' -ForegroundColor Yellow
}

if (Test-Path -LiteralPath (Join-Path $Root 'canvas-agent\node_modules') -PathType Container) {
    & npm --prefix (Join-Path $Root 'canvas-agent') test
    if ($LASTEXITCODE -eq 0) { Write-Host '[OK] canvas-agent tests' -ForegroundColor Green }
    else { Write-Host '[FAIL] canvas-agent tests' -ForegroundColor Red; $failed = $true }
} else {
    Write-Host '[SKIP] canvas-agent 尚未安装 node_modules，跳过其单测' -ForegroundColor Yellow
}

Write-Host "`n--- [4/4] 仓库卫生与脱敏门禁扫描 ---" -ForegroundColor Cyan
$hygieneScript = Join-Path $Root 'scripts\check_hygiene.py'
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pyCmd) { $pyCmd = Get-Command python3 -ErrorAction SilentlyContinue }
if ($pyCmd -and (Test-Path -LiteralPath $hygieneScript -PathType Leaf)) {
    & $pyCmd.Source $hygieneScript --root $Root
    if ($LASTEXITCODE -eq 0) { Write-Host '[OK] check_hygiene.py' -ForegroundColor Green }
    else { Write-Host '[FAIL] check_hygiene.py' -ForegroundColor Red; $failed = $true }
} else {
    Write-Host '[SKIP] 未检测到 python 或 scripts/check_hygiene.py' -ForegroundColor Yellow
}

Write-Host ''
if ($failed) {
    Write-Host '=== 体检结论：存在失败项，请检查上方红字 ===' -ForegroundColor Red
    exit 1
}
Write-Host '=== 体检结论：全部通过 ===' -ForegroundColor Green
exit 0
