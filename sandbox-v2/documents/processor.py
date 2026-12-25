"""One untrusted document per disposable, networkless runsc container."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys

os.environ.update(HOME='/tmp', OMP_THREAD_LIMIT='1', openin_any='p', openout_any='p')


def run(*args, timeout=8):
    return subprocess.run(args, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)


def pdf(data):
    if b'%PDF-' not in data[:1024]:
        return {'error': '文件不是有效的 PDF'}
    Path('source.pdf').write_bytes(data)
    info = run('pdfinfo', 'source.pdf')
    pages = re.search(rb'(?m)^Pages:\s+(\d+)', info.stdout)
    if not pages:
        return {'error': 'PDF 已加密，请提供未加密版本' if b'password' in info.stderr.lower() else 'PDF 损坏或无法读取'}
    count = int(pages[1])
    end = min(count, 24)
    raw = run('pdftotext', '-layout', '-f', '1', '-l', str(end), '-enc', 'UTF-8', 'source.pdf', '-')
    texts = raw.stdout.decode(errors='replace').split('\f')
    result, skipped, budget = [], [], 4
    for index in range(end):
        page = index + 1
        text = texts[index].strip() if index < len(texts) else ''
        method = 'text'
        letters = sum(c.isalnum() for c in text)
        corrupt = len(re.findall('[\ufffd\ue000-\uf8ff]', text)) > max(2, letters // 10)
        if corrupt or letters < 24:
            if corrupt:
                text = ''
            if budget:
                budget -= 1
                try:
                    img = run('pdftoppm', '-f', str(page), '-l', str(page), '-singlefile',
                              '-scale-to', '2600', '-gray', 'source.pdf', 'scan')
                    if not img.returncode:
                        ocr = run('tesseract', 'scan.pgm', 'stdout', '-l', 'chi_sim+eng', '--psm', '6')
                        candidate = ocr.stdout.decode(errors='replace').strip()
                        if not ocr.returncode and sum(c.isalnum() for c in candidate) > (0 if corrupt else letters):
                            method, text = 'ocr', candidate
                except subprocess.TimeoutExpired:
                    pass
            if not text:
                skipped.append(page)
        result.append({'page': page, 'method': method, 'text': text[:16000], 'truncated': len(text) > 16000})
    return {'pages': result, 'total': count, 'skipped': skipped, 'truncated': count > end}


def latex(data):
    Path('main.tex').write_bytes(data)
    for _ in range(2):
        proc = run('xelatex', '-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error',
                   '-file-line-error', 'main.tex', timeout=18)
        if proc.returncode:
            lines = proc.stdout.decode(errors='replace').splitlines()
            return {'error': 'XeLaTeX 编译失败 ' + next((s[:240] for s in lines if s.startswith(('!', './main.tex:'))), '请检查语法与字体')}
    file = Path('main.pdf')
    if not file.exists() or file.stat().st_size > 6 * 1024**2 or run('pdfinfo', 'main.pdf').returncode:
        return {'error': '编译未产生有效的 6 MiB 以内 PDF'}
    return {'pdf': base64.b64encode(file.read_bytes()).decode()}


try:
    print(json.dumps({'pdf': pdf, 'latex': latex}[sys.argv[1]](sys.stdin.buffer.read()), ensure_ascii=False))
except (OSError, subprocess.TimeoutExpired, ValueError):
    print(json.dumps({'error': '文档处理失败或超时'}))
