#!/bin/bash
cd "$(dirname "$0")"
PORT=8765
echo "正在启动流光星语圣诞树本地满血服务: http://127.0.0.1:${PORT}"
if command -v python3 >/dev/null 2>&1; then
  (sleep 1 && open "http://127.0.0.1:${PORT}/") &
  python3 -m http.server "${PORT}" --bind 127.0.0.1
else
  echo "未检测到 python3，将直接打开离线页面（摄像头手势需本地服务或 HTTPS 网址）。"
  open "./index.html"
fi
