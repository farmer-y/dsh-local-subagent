@echo off
chcp 65001 >nul
title DSH local subagent - start llama-server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-llama.ps1"
echo.
pause
