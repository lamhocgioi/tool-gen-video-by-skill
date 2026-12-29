@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Xuong Video Giay Cat - Explainer Studio
echo Dang khoi dong Xuong Video Giay Cat (cong 4321)...
start "" "http://localhost:4321"
node studio/server.mjs
pause
