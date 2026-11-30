ARG RUNTIME_PARENT=plaza-sandbox-wechat:0.87.1
FROM ${RUNTIME_PARENT} AS render-runtime
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3-gi gir1.2-rsvg-2.0 gjs poppler-utils mupdf-tools fonts-wqy-zenhei fonts-liberation \
    && rm -rf /var/lib/apt/lists/* && fc-cache -f
FROM render-runtime
RUN apt-get update && apt-get install -y --no-install-recommends python3-markdown-it \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -c 'from markdown_it import MarkdownIt; MarkdownIt("commonmark").enable("table")'
COPY repo/ /opt/plaza/
COPY --chmod=0555 task-entrypoint.sh /usr/local/sbin/plaza-sandbox-task
USER 65532:65532
LABEL plaza.sandbox.profile="skills"
