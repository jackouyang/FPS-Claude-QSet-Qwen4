@echo off
title BLACK HORIZON - keep this window open while playing
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if errorlevel 1 pause
