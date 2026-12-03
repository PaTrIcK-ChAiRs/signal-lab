# -*- coding: utf-8 -*-
"""把两个 .cmd 启动脚本写成「UTF-8（无 BOM）+ CRLF + 开头 chcp 65001」。

为什么要这个脚本：
  .cmd 由 cmd.exe 解析，有两个不讲道理的地方：
    1. 只认 CRLF。用普通写文件工具写出 LF-only 的批处理，cmd 会逐行错位，
       实测报 "'----' is not recognized as an internal or external command"。
    2. 解码跟随当前代码页。中文 Windows 默认是 936（GBK），UTF-8 的中文会变乱码。
       所以第一行必须是 `chcp 65001 > nul`，让后续行按 UTF-8 读。
  两个条件缺一不可，普通的 write 工具满足不了，所以留这个生成脚本。
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

LAUNCH = """@echo off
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
if not defined NODE_EXE if exist "%ProgramFiles%\\nodejs\\node.exe" set "NODE_EXE=%ProgramFiles%\\nodejs\\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\\nodejs\\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\\nodejs\\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\\Programs\\nodejs\\node.exe" set "NODE_EXE=%LOCALAPPDATA%\\Programs\\nodejs\\node.exe"
rem DSH 自带的 node 目录名带版本号，写死 dsh-primary-runtime 会在升级后失效，所以枚举
if not defined NODE_EXE for /d %%D in ("%USERPROFILE%\\.dsh\\dsh-runtimes\\*") do if not defined NODE_EXE if exist "%%~fD\\dependencies\\node\\bin\\node.exe" set "NODE_EXE=%%~fD\\dependencies\\node\\bin\\node.exe"

if not defined NODE_EXE (
  echo.
  echo   找不到 node.exe，无法启动。
  echo   也可以直接双击 signal-lab.html，那个文件不需要任何环境。
  echo.
  pause
  exit /b 1
)

if not exist "dist\\index.html" (
  echo.
  echo   还没有构建产物，先构建一次……
  echo.
  call "scripts\\build.cmd"
  if not exist "dist\\index.html" (
    echo   构建失败，请把上面的报错发给我。
    pause
    exit /b 1
  )
)

"%NODE_EXE%" "scripts\\serve.mjs"
if errorlevel 1 (
  echo.
  echo   服务启动失败。若只是想看内容，可直接双击 signal-lab.html。
  echo.
  pause
)
"""

BUILD = """@echo off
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
rem       要看 dist\\index.html 有没有产出。
rem ---------------------------------------------------------------------------

set "NODE_EXE="
where node >nul 2>nul && set "NODE_EXE=node"
if not defined NODE_EXE if exist "%ProgramFiles%\\nodejs\\node.exe" set "NODE_EXE=%ProgramFiles%\\nodejs\\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\\nodejs\\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\\nodejs\\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\\Programs\\nodejs\\node.exe" set "NODE_EXE=%LOCALAPPDATA%\\Programs\\nodejs\\node.exe"
rem DSH 自带的 node 目录名带版本号，写死 dsh-primary-runtime 会在升级后失效，所以枚举
if not defined NODE_EXE for /d %%D in ("%USERPROFILE%\\.dsh\\dsh-runtimes\\*") do if not defined NODE_EXE if exist "%%~fD\\dependencies\\node\\bin\\node.exe" set "NODE_EXE=%%~fD\\dependencies\\node\\bin\\node.exe"

if not defined NODE_EXE (
  echo   找不到 node.exe，无法构建。
  pause
  exit /b 1
)

if not exist ".tmp-esbuild" mkdir ".tmp-esbuild"
set "TEMP=%CD%\\.tmp-esbuild"
set "TMP=%CD%\\.tmp-esbuild"
if exist "dist\\index.html" del /q "dist\\index.html"

"%NODE_EXE%" "node_modules\\vite\\bin\\vite.js" build
if not exist "dist\\index.html" (
  echo.
  echo   构建没有产出 dist\\index.html，失败。
  pause
  exit /b 1
)

"%NODE_EXE%" "scripts\\share.mjs"
echo.
echo   构建完成：dist\\ 已更新，signal-lab.html 已重新打包。
"""

for name, text in [("打开信号实验室.cmd", LAUNCH), ("scripts/build.cmd", BUILD)]:
    path = ROOT / name
    path.write_bytes(text.replace("\n", "\r\n").encode("utf-8"))
    print(f"{name}: {path.stat().st_size} bytes, utf-8 no bom + crlf")
