#!/usr/bin/env python3
"""将 SQLite 与它引用的公众号成品及检查点复制到新的可恢复目录。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import stat
import tempfile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def checked_copy(source, target):
    require(source.is_dir() and source.resolve() == source, '引用目录不存在或含链接')
    target.mkdir(parents=True, mode=0o700)
    result = {}
    for entry in source.rglob('*'):
        dest = target / entry.relative_to(source)
        info = entry.lstat()
        if stat.S_ISDIR(info.st_mode):
            dest.mkdir(mode=0o700, exist_ok=True)
        else:
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, '存储中发现非常规文件')
            with entry.open('rb') as inp, dest.open('xb') as out:
                shutil.copyfileobj(inp, out)
            digest = sha(dest)
            require(dest.stat().st_size == info.st_size and sha(entry) == digest, '文件复制校验失败')
            result[entry.relative_to(source).as_posix()] = digest
    return result


def backup(source, parent):
    source = source.resolve(strict=True)
    parent = parent.resolve(strict=True)
    require(not parent.is_relative_to(source), '备份目录必须位于原状态目录之外')
    dbfile = source / 'queue.sqlite'
    require(dbfile.is_file() and dbfile.resolve() == dbfile, '缺少任务库')
    target = Path(tempfile.mkdtemp(prefix='plaza-restore-', dir=parent))
    try:
        with sqlite3.connect(dbfile.as_uri() + '?mode=ro', uri=True) as live, sqlite3.connect(target / 'queue.sqlite') as clone:
            live.backup(clone)
            clone.row_factory = sqlite3.Row
            require(clone.execute('PRAGMA integrity_check').fetchone()[0] == 'ok', '任务库完整性检查失败')
            require(not clone.execute('PRAGMA foreign_key_check').fetchall(), '任务库引用校验失败')
            require(not clone.execute('SELECT 1 FROM worker_lease').fetchone(), '请待在途任务收尾并停止当前 Worker 后重试')
            rows = list(clone.execute('SELECT * FROM task'))
            deliveries = set()
            checkpoints = {}
            for row in rows:
                require(row['status'] not in ('running', 'pausing', 'cancel_requested'), '原任务尚有未对账的执行')
                result = json.loads(row['result']) if row['result'] else {}
                if row['status'] == 'succeeded' and result.get('delivery'):
                    deliveries.add(result['delivery']['id'])
                if 'checkpoint_ref' in row.keys() and row['checkpoint_ref']:
                    ref = json.loads(row['checkpoint_ref'])
                    require(ref['taskId'] == row['id'] and ref['ownerId'] == row['owner_id'], '检查点归属不符')
                    checkpoints[ref['id']] = ref
            files = 0
            for folder, ids in [('deliveries', deliveries), ('checkpoints', checkpoints)]:
                for key in ids:
                    require(re.fullmatch(r'[0-9a-f]{32}', key), '存储引用格式无效')
                    path = Path(folder) / key
                    hashed = checked_copy(source / path, target / path)
                    files += len(hashed)
                    if folder == 'checkpoints':
                        require(hashed.get('manifest.json') == checkpoints[key]['digest'], '检查点清单不匹配')
                        manifest = json.loads((target / path / 'manifest.json').read_bytes())
                        require(all(hashed.get('files/' + f['path']) == f['sha256'] for f in manifest['files']), '检查点文件不匹配')
        receipt = dict(tasks=len(rows), deliveries=len(deliveries), checkpoints=len(checkpoints), files=files)
        (target / 'backup.json').write_text(json.dumps(receipt) + '\n')
        return target
    except BaseException:
        shutil.rmtree(target)
        raise


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='原任务状态目录')
    parser.add_argument('parent', type=Path, help='已有的备份父目录')
    args = parser.parse_args()
    try:
        print(backup(args.source, args.parent))
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, str(exc) + '\n')
