@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PORT=8765"
echo.
echo ====================================================
echo   流光星语圣诞树 - 满血手势本地服务启动器
echo ====================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  echo [启动] 正在启动本地服务 http://127.0.0.1:%PORT% ...
  echo [提示] 浏览完成后关闭此窗口即可停止服务。
  start "" "http://127.0.0.1:%PORT%/"
  python -m http.server %PORT% --bind 127.0.0.1
  goto :end
)

where py >nul 2>nul
if %errorlevel%==0 (
  echo [启动] 正在启动本地服务 http://127.0.0.1:%PORT% ...
  echo [提示] 浏览完成后关闭此窗口即可停止服务。
  start "" "http://127.0.0.1:%PORT%/"
  py -3 -m http.server %PORT% --bind 127.0.0.1
  goto :end
)

where npx >nul 2>nul
if %errorlevel%==0 (
  echo [启动] 正在通过 Node 启动本地服务 http://127.0.0.1:%PORT% ...
  start "" "http://127.0.0.1:%PORT%/"
  npx --yes http-server . -a 127.0.0.1 -p %PORT% -c-1
  goto :end
)

echo [提示] 当前电脑未检测到 Python 或 Node，将直接打开离线页面（摄像头手势需本地服务或 HTTPS 网址）。
start "" "%~dp0index.html"
pause

:end
endlocal
