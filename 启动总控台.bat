@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-workbench.ps1"
if errorlevel 1 (
    echo.
    echo 启动失败，请检查上方错误信息或 .workbench-logs 目录日志。
    pause
)
