@echo off
chcp 65001 >nul
title DSH local subagent - stop llama-server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-llama.ps1"
echo.
pause
