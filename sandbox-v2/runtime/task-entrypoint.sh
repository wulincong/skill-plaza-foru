#!/bin/sh
# 业务沙箱启动器：按固定技能档案启动 Pi。Pi 退出后容器保持运行，等受信 Worker 取回 /work 再停止。
set -eu

case "${PI_MAX_SECONDS:-}" in
  '' | *[!0-9]*) echo "plaza-sandbox-task: PI_MAX_SECONDS 必须是正整数" >&2; exit 125 ;;
esac

skill="${PLAZA_SKILL:-}"
case "$skill" in
  wechat-report)
    profile_args="
      --extension /opt/plaza/sandbox/provider-gateway.js
      --extension /opt/plaza/web/server/pi/tool-purpose.js
      --extension /opt/plaza/web/server/pi/report-workflow.js
      --skill /opt/plaza/.agents/skills/wechat-report
      --skill /opt/plaza/.agents/skills/talent-data-query
      --append-system-prompt /opt/plaza/sandbox/wechat-instructions.md"
    model_args="--model youcai/youcai --thinking ${PLAZA_THINKING:?未指定思考档位}"
    ;;
  *)
    echo "plaza-sandbox-task: 没有名为 $skill 的技能档案" >&2
    exit 125
    ;;
esac

mkdir -p /tmp/home /tmp/pi-agent

status=0
timeout --signal=TERM --kill-after=10 "$PI_MAX_SECONDS" \
  node /opt/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js \
    --mode rpc --offline \
    --no-extensions --no-skills --no-prompt-templates --no-themes --no-context-files --no-approve \
    --session-dir "${PI_SESSION_DIR:-/work/.pi-sessions}" \
    --name "${PI_SESSION_NAME:-sandbox}" \
    $model_args $profile_args || status=$?

# Worker 从 stderr 读到 Pi 的真实退出状态；容器的退出码属于后面保活的进程
echo "PLAZA_PI_EXIT $status" >&2
exec sleep infinity
