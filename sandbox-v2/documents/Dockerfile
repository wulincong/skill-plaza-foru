FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends python3 poppler-utils poppler-data tesseract-ocr tesseract-ocr-chi-sim && rm -rf /var/lib/apt/lists/*
USER 65532:65532
WORKDIR /tmp
ENTRYPOINT ["python3","-I","/processor.py"]
FROM base AS reader
COPY processor.py /processor.py
FROM base AS latex
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends texlive-xetex texlive-lang-chinese fonts-noto-cjk fonts-wqy-zenhei && rm -rf /var/lib/apt/lists/* && fc-cache -f
USER 65532:65532
COPY processor.py /processor.py
