#!/bin/sh
# 业务沙箱启动器：按挂进来的启动清单（/input/launch.json）启动 Pi，清单里写什么就装什么，这里不认识任何具体技能。
# Pi 退出后容器保持运行，等受信 Worker 取回 /work 再停止。
set -eu

case "${PI_MAX_SECONDS:-}" in
  '' | *[!0-9]*) echo "plaza-sandbox-task: PI_MAX_SECONDS 必须是正整数" >&2; exit 125 ;;
esac

mkdir -p /tmp/home /tmp/pi-agent /tmp/plaza-launch

status=0
node /opt/plaza/sandbox/launch.mjs || status=$?

# Worker 从 stderr 读到 Pi 的真实退出状态；容器的退出码属于后面保活的进程
echo "PLAZA_PI_EXIT $status" >&2
exec sleep infinity
