"""Refresh the curated public policy corpus or check its Markdown offline."""
import argparse
from datetime import date
from hashlib import sha256
from itertools import groupby
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import urljoin
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
REFERENCES = ROOT / 'references'


def compact(value):
    return ''.join(value.split())


def table(rows):
    if not rows or any(len(row) != len(rows[0]) for row in rows):
        raise ValueError('无法对齐表格列，请核对原件')
    lines = [rows[0], ['---'] * len(rows[0]), *rows[1:]]
    return '\n'.join('| ' + ' | '.join(c.replace('|', r'\|') for c in row) + ' |' for row in lines)


def html_table(node):
    # Resolve merged cells against the full grid before emitting Markdown.
    grid = {}
    for i, tr in enumerate(node.select('tr')):
        j = 0
        for cell in tr.find_all(['td', 'th'], recursive=False):
            while (i, j) in grid:
                j += 1
            value = ' '.join(cell.stripped_strings)
            for r in range(int(cell.get('rowspan', 1))):
                for c in range(int(cell.get('colspan', 1))):
                    grid[i+r, j+c] = value
            j += int(cell.get('colspan', 1))
    if not grid:
        raise ValueError('原网页表格为空')
    height, width = max(i for i, _ in grid) + 1, max(j for _, j in grid) + 1
    return table([[grid[i, j] for j in range(width)] for i in range(height)])


def html_text(data, part):
    from bs4 import BeautifulSoup, Comment, NavigableString
    soup = BeautifulSoup(data, 'html.parser', from_encoding='utf-8')
    root = soup.select_one(part['selector'])
    if root is None:
        raise ValueError('未找到正文 ' + part['selector'])
    for node in root.select('script,style,noscript' + (',' + part['omit'] if 'omit' in part else '')):
        node.decompose()
    blocks = []

    def walk(node):
        if isinstance(node, Comment):
            return
        if isinstance(node, NavigableString):
            blocks.append(re.sub(r'\s+', ' ', str(node)))
            return
        if node.name == 'table':
            blocks.extend(['\n', html_table(node), '\n'])
            return
        if node.name == 'a' and node.get('href'):
            url = urljoin(part['url'], node['href'])
            label = node.get_text(strip=True)
            if url.startswith(('https://', 'http://')) and label:
                blocks.append(f'[{label}](<{url}>)')
                return
        block = node.name in ('div', 'p', 'br', 'li', 'h1', 'h2', 'h3', 'h4', 'section')
        if block:
            blocks.append('\n')
        for child in node.children:
            walk(child)
        if block:
            blocks.append('\n')

    walk(root)
    # A table is already Markdown. Keep its rows adjacent.
    lines = [re.sub(r'[^\S\n]+', ' ', line).strip() for line in ''.join(blocks).splitlines()]
    return paragraphs(filter(None, lines))


def paragraphs(lines):
    out = []
    prior_row = False
    for line in lines:
        is_row = line.startswith('| ')
        if out and not (prior_row and is_row):
            out.append('')
        if not is_row and len(line) < 55 and re.match(r'^(?:[一二三四五六七八九十]+、|第[一二三四五六七八九十]+章)', line):
            line = '### ' + line
        out.append(line)
        prior_row = is_row
    return '\n'.join(out)


def pdf_text(data, part):
    if not data.startswith(b'%PDF'):
        raise ValueError('下载内容不是 PDF')
    raw = subprocess.run(['pdftotext', '-layout', '-enc', 'UTF-8', '-', '-'],
                         input=data, stdout=subprocess.PIPE, check=True).stdout.decode()
    chunks = []
    for row in raw.splitlines():
        line = row.strip()
        if not line or re.fullmatch(r'(?:[—–-]\s*)?\d+(?:\s*[—–-])?', line):
            continue
        # Poppler preserves first-line indents; collapse only typesetting spaces.
        line = re.sub(r'(?<=[^\x00-\x7f])\s+|\s+(?=[^\x00-\x7f])', '', line)
        starts = row.startswith('  ') or re.match(r'^(?:第[一二三四五六七八九十]+[条章]|附件\s*\d+)', line)
        follows_heading = chunks and re.fullmatch(r'(?:[一二三四五六七八九十]+、|第[一二三四五六七八九十]+章)[^。，；：]{1,22}', chunks[-1])
        if not chunks or starts or follows_heading or chunks[-1].endswith(('。', '：', '！', '？')):
            chunks.append(line)
        else:
            chunks[-1] += line
    body = paragraphs(re.sub(r'^(第[一二三四五六七八九十百]+[条章])(?=\S)', r'\1 ', line) for line in chunks)
    if 'body_from' in part:
        letterhead, sep, continuation = body.partition(part['body_from'])
        if not sep or part['before_body'] not in compact(letterhead):
            raise ValueError('文件抬头或受文单位与红头原件不一致')
        body = sep + continuation
    return body


def word_text(data):
    with NamedTemporaryFile(suffix='.doc') as f:
        f.write(data)
        f.flush()
        xml = subprocess.check_output(['antiword', '-x', 'db', f.name])
    chapter = ElementTree.fromstring(xml).find('chapter')
    blocks = []
    for para in chapter.findall('para'):
        body = para.find('.//informaltable')
        if body is None:
            value = ' '.join(''.join(para.itertext()).split())
            if value:
                blocks.append(value)
            continue
        rows = [['<br>'.join(line.strip() for line in ''.join(cell.itertext()).strip().splitlines() if line.strip())
                 for cell in row.findall('entry')] for row in body.findall('.//row')]
        header = rows[0]
        if all(len(row) == len(header) for row in rows):
            blocks.append(table(rows))
            continue
        # The ministry's city standard splits the first-level indicator into
        # two cells for the four forms of cooperation, then merges the last
        # two columns for its negative list. Preserve all three row layouts.
        if header != ['序号', '一级指标', '二级指标', '三级指标', '观测点']:
            raise ValueError('未知 Word 表头，请核对合并单元格')
        headers = {5: header, 6: [*header[:2], '合作类别', *header[2:]], 4: header[:-1]}
        for width, group in groupby(rows[1:], len):
            blocks.append(table([headers[width], *group]))
    return '\n\n'.join(blocks)


def validate_body(body, part):
    flattened = compact(body)
    if len(flattened) < part['min_chars']:
        raise ValueError(f'正文过短（{len(flattened)} 字符）')
    for key in part['anchors']:
        if compact(key) not in flattened:
            raise ValueError('正文缺少核对词 ' + key)


def source_header(doc):
    lines = ['# ' + doc['title'], '', '- 发文单位　' + doc['issuer'], '- 文号或公布依据　' + doc['number'],
             '- 日期　' + doc['date'], '- 检索主题　' + doc['focus']]
    if 'edition' in doc:
        lines.append('- 收录范围　' + doc['edition'])
    for label, url in doc.get('related', {}).items():
        lines.append(f'- 对照来源　[{label}]({url})')
    return '\n'.join(lines)


def source_link(source, primary):
    label = source.get('credit', '采集来源')
    link = f"[{label}]({source['url']})"
    if source['url'] != primary['url']:
        link += f" · [首选来源]({primary['url']})"
    return link


def read_part(part, client, original):
    sources = [part]
    if not original and 'mirror' in part:
        sources.append({**part, **part['mirror']})
    errors = []
    for source in sources:
        try:
            if original:
                data = original.read_bytes()
            else:
                r = client.get(source['url'], timeout=(8, 35))
                r.raise_for_status()
                data = r.content
            if source['format'] == 'html':
                body = html_text(data, source)
            elif source['format'] == 'pdf':
                body = pdf_text(data, source)
            else:
                body = word_text(data)
            validate_body(body, part)
            return f"## {part['label']}\n\n{source_link(source, part)}\n\n{body}"
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            errors.append(f"{source['url']} — {error}")
    raise ValueError(f"{part['label']} — " + ' / '.join(errors))


def retrieve(doc, client, originals):
    sections = []
    for number, part in enumerate(doc['parts'], 1):
        original = originals / f"{doc['id']}-{number}.{part['format']}" if originals else None
        sections.append(read_part(part, client, original))
    body = '\n\n'.join(sections) + '\n'
    digest = sha256(body.encode()).hexdigest()
    return f'{source_header(doc)}\n- 整理日期　{date.today().isoformat()}\n- 正文 SHA-256　`{digest}`\n\n{body}'


def check_snapshot(doc, text):
    header, body = text.split('\n\n## ', 1)
    body = '## ' + body
    meta = re.fullmatch(re.escape(source_header(doc)) + r'\n- 整理日期　(\d{4}-\d{2}-\d{2})\n- 正文 SHA-256　`([0-9a-f]{64})`', header)
    if not meta or sha256(body.encode()).hexdigest() != meta[2]:
        raise ValueError('元数据或正文校验值与快照不一致')
    date.fromisoformat(meta[1])
    sections = re.split(r'^## ', body, flags=re.MULTILINE)[1:]
    for section, part in zip(sections, doc['parts'], strict=True):
        heading, body_text = section.split('\n\n', 1)
        link, content = body_text.split('\n\n', 1)
        sources = [part, part['mirror']] if 'mirror' in part else [part]
        if heading != part['label'] or link not in {source_link(s, part) for s in sources}:
            raise ValueError('来源或附件顺序有变')
        validate_body(content, part)


def catalog(docs):
    lines = ['# 政策原文目录', '', '按阅读清单编排。第 4 项的两份文件分别列为 04a 和 04b。每条可离线阅读，采集页、公布依据和收录范围见各篇页首。']
    for group, group_docs in groupby(docs, key=lambda d: d['group']):
        lines += ['', '## ' + group, '', '| 文件 | 文号或公布依据 | 查什么 |', '| --- | --- | --- |']
        for doc in group_docs:
            code = doc['id'].split('-')[0].upper()
            lines.append(f"| [{code}　{doc['title']}](policies/{doc['id']}.md) | {doc['number']} | {doc['focus']} |")
    return '\n'.join(lines) + '\n'


def replace_file(path, value):
    with NamedTemporaryFile('w', encoding='utf-8', dir=path.parent, delete=False) as f:
        try:
            f.write(value)
            f.flush()
            os.chmod(f.name, 0o644)
            os.replace(f.name, path)
        finally:
            Path(f.name).unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='离线核对目录、来源、快照校验值和正文锚点')
    mode.add_argument('--from-dir', type=Path, help='从已下载的原件目录重建，文件名为 <文件ID>-<从1开始的来源顺序>.<html/pdf/doc>')
    parser.add_argument('--id', action='append', help='选择目录中的编号或完整文件名，可重复指定')
    args = parser.parse_args()
    docs = json.loads((ROOT / 'scripts/sources.json').read_text())
    selected = docs
    if args.id:
        keys = {s.lower() for s in args.id}
        selected = [d for d in docs if {d['id'], d['id'].split('-')[0]} & keys]
        unknown = keys - {k for d in selected for k in (d['id'], d['id'].split('-')[0])}
        if unknown:
            parser.error('未知编号 ' + ', '.join(sorted(unknown)))
    index = REFERENCES / 'index.md'
    client = None
    if args.check:
        if index.read_text() != catalog(docs):
            raise ValueError('原文目录与来源清单不一致')
        if {p.stem for p in (REFERENCES / 'policies').glob('*.md')} != {d['id'] for d in docs}:
            raise ValueError('原文目录与磁盘文件集合不一致')
    elif not args.from_dir:
        import requests
        client = requests.Session()
    updates = {}
    for doc in selected:
        path = REFERENCES / 'policies' / (doc['id'] + '.md')
        try:
            text = path.read_text() if args.check else retrieve(doc, client, args.from_dir)
            check_snapshot(doc, text)
            if not args.check:
                updates[path] = text
        except Exception as error:
            raise ValueError(f"{doc['id']}: {error}") from error
    if not args.check:
        updates[index] = catalog(docs)
        for path, value in updates.items():
            if not path.exists() or path.read_text() != value:
                replace_file(path, value)
    print(f'已{"校验" if args.check else "采集"} {len(selected)} 份文件。')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
