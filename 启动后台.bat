@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ====================================================
echo   正在启动 happiars 的 Blog Studio 本地专属后台...
echo ====================================================
echo.
start "" "http://127.0.0.1:4321/"
node studio/server.mjs
pause
