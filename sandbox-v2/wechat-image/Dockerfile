# 业务镜像：在已登记的 Pi 镜像上加入报告生成所需的 Python、中文字体、Chromium 与固定版本的技能文件。
# 技能、扩展与脚本按仓库原有的相对路径放在 /opt/plaza 下，脚本之间的相对引用保持成立。
FROM plaza-sandbox-pi:0.87.1

USER root

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv fonts-noto-cjk fontconfig chromium \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.lock /opt/plaza/build-requirements.lock
RUN python3 -m venv /opt/plaza/.agents/skills/wechat-report/.venv \
 && /opt/plaza/.agents/skills/wechat-report/.venv/bin/pip install --no-cache-dir --disable-pip-version-check -r /opt/plaza/build-requirements.lock \
 && rm -f /opt/plaza/build-requirements.lock

COPY repo/ /opt/plaza/
COPY talent-query-gateway.mjs /opt/plaza/.agents/skills/talent-data-query/scripts/query.mjs

RUN mkdir -p /opt/plaza/node_modules/@earendil-works \
 && ln -s /opt/pi/node_modules/@earendil-works/pi-ai /opt/plaza/node_modules/@earendil-works/pi-ai \
 && /opt/plaza/.agents/skills/wechat-report/.venv/bin/python -m compileall -q /opt/plaza/.agents/skills/wechat-report/scripts \
 && fc-cache -f

COPY report-fonts.conf /etc/fonts/conf.d/99-plaza-report-fonts.conf
RUN fc-cache -f

ENV WECHAT_REPORT_BROWSER=/usr/bin/chromium

COPY --chmod=0555 task-entrypoint.sh /usr/local/sbin/plaza-sandbox-task

USER 65532:65532
LABEL plaza.sandbox.role="pi" plaza.sandbox.profile="wechat-report"
ENTRYPOINT ["/usr/bin/tini", "-g", "--", "/usr/local/sbin/plaza-sandbox-task"]
CMD []
