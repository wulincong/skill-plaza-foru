"""Cross-check the frozen image site and its download before admitting a delivery."""

import hashlib
import json
import sys
import zipfile
from html.parser import HTMLParser
from pathlib import Path


class ReportPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []
        self.covers = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "img":
            self.images.append(values.get("src"))
        if tag == "meta" and values.get("property") == "og:image":
            self.covers.append(values.get("content"))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify(records, site, download):
    report = records / "wechat-report"
    build = report / "output/report"
    receipt = json.loads((build / "build_receipt.json").read_bytes())
    manifest = json.loads((build / "manifest.json").read_bytes())
    pages = manifest["pages"]
    require(0 < len(pages) <= 2000, "图片页数超出范围")
    require(digest(report / "report_data.json") == receipt["reportDataSha256"], "报告数据与构建回执不符")
    urls = [f"assets/page_{i:02d}.png" for i in range(1, len(pages) + 1)]
    cover = "assets/share-cover.png"
    require({p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
            == {"index.html", cover, *urls}, "交付网页目录与图片清单不符")
    require(digest(site / cover) == receipt["shareCoverSha256"], "封面与构建回执不符")
    page = ReportPage()
    page.feed((site / "index.html").read_text(encoding="utf-8"))
    require(page.images == urls and page.covers == [cover], "网页图片顺序或封面引用不符")
    folder = receipt["deliveryManifest"]["files"][0]["name"]
    require(isinstance(folder, str) and folder not in ("", ".", "..") and "/" not in folder and "\\" not in folder,
            "图片包目录名无效")
    with zipfile.ZipFile(download) as archive:
        members = archive.infolist()
        require(len(members) == len(pages), "图片包页数不符")
        for index, (url, item, expected) in enumerate(zip(urls, members, pages)):
            image = site / url
            require(expected["index"] == index, "构建清单页码不连续")
            require(item.filename == f"{folder}/{image.name}" and item.compress_type == zipfile.ZIP_STORED
                    and item.file_size == item.compress_size == image.stat().st_size, "图片包条目与网页不符")
            sha = digest(image)
            require(sha == expected["sha256"], "网页图片与构建清单不符")
            with archive.open(item) as stream:
                require(hashlib.file_digest(stream, "sha256").hexdigest() == sha, "下载图片与网页不符")


if __name__ == "__main__":
    verify(*(Path(arg) for arg in sys.argv[1:]))
