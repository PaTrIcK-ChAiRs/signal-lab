@echo off
chcp 65001 > nul
title 信号实验室 · 本地服务
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  双击这个文件就能打开《信号实验室》。
rem
rem  为什么不走 npm run dev：
rem    vite dev server 带文件监听和 esbuild 子进程，终端一关就一起退出，
rem    这正是「每次开机网页都打不开」的原因。这里跑的是纯静态服务器，
rem    只读 dist/ 里的成品，没有子进程，稳定得多。
rem ---------------------------------------------------------------------------

set "NODE_EXE="
where node >nul 2>nul && set "NODE_EXE=node"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
rem DSH 自带的 node 目录名带版本号，写死 dsh-primary-runtime 会在升级后失效，所以枚举
if not defined NODE_EXE for /d %%D in ("%USERPROFILE%\.dsh\dsh-runtimes\*") do if not defined NODE_EXE if exist "%%~fD\dependencies\node\bin\node.exe" set "NODE_EXE=%%~fD\dependencies\node\bin\node.exe"

if not defined NODE_EXE (
  echo.
  echo   找不到 node.exe，无法启动。
  echo   也可以直接双击 signal-lab.html，那个文件不需要任何环境。
  echo.
  pause
  exit /b 1
)

if not exist "dist\index.html" (
  echo.
  echo   还没有构建产物，先构建一次……
  echo.
  call "scripts\build.cmd"
  if not exist "dist\index.html" (
    echo   构建失败，请把上面的报错发给我。
    pause
    exit /b 1
  )
)

"%NODE_EXE%" "scripts\serve.mjs"
if errorlevel 1 (
  echo.
  echo   服务启动失败。若只是想看内容，可直接双击 signal-lab.html。
  echo.
  pause
)
