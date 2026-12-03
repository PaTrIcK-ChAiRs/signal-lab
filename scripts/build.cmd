@echo off
chcp 65001 > nul
title 信号实验室 · 构建
cd /d "%~dp0.."

rem ---------------------------------------------------------------------------
rem  重新构建 dist/ 并刷新单文件 signal-lab.html。
rem
rem  两个坑写死在这里，别改回去：
rem    1. esbuild 默认把临时文件写进 %TEMP%，受限环境下报 Access is denied，
rem       必须把 TEMP/TMP 指到工作区里。
rem    2. 构建成功时 vite 也可能返回非零退出码，不能只看 errorlevel，
rem       要看 dist\index.html 有没有产出。
rem ---------------------------------------------------------------------------

set "NODE_EXE="
where node >nul 2>nul && set "NODE_EXE=node"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
rem DSH 自带的 node 目录名带版本号，写死 dsh-primary-runtime 会在升级后失效，所以枚举
if not defined NODE_EXE for /d %%D in ("%USERPROFILE%\.dsh\dsh-runtimes\*") do if not defined NODE_EXE if exist "%%~fD\dependencies\node\bin\node.exe" set "NODE_EXE=%%~fD\dependencies\node\bin\node.exe"

if not defined NODE_EXE (
  echo   找不到 node.exe，无法构建。
  pause
  exit /b 1
)

if not exist ".tmp-esbuild" mkdir ".tmp-esbuild"
set "TEMP=%CD%\.tmp-esbuild"
set "TMP=%CD%\.tmp-esbuild"
if exist "dist\index.html" del /q "dist\index.html"

"%NODE_EXE%" "node_modules\vite\bin\vite.js" build
if not exist "dist\index.html" (
  echo.
  echo   构建没有产出 dist\index.html，失败。
  pause
  exit /b 1
)

"%NODE_EXE%" "scripts\share.mjs"
echo.
echo   构建完成：dist\ 已更新，signal-lab.html 已重新打包。
