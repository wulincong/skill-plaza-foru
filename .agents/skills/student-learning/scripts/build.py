"""Render a single course-only page from a plan and the current platform catalog."""
import argparse
from datetime import datetime
from html import escape
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
COURSE = 'https://class.foru-ai.com/talent/course/detail?id='
LIST = 'https://class.foru-ai.com/talent/course/list?extRes=false'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def text(value, label):
    require(isinstance(value, str) and value.strip(), f'缺少{label}')
    require(not re.search(r'https?://|/api/learning-materials|kb\.tringai\.cn|data:|\.(?:pdf|docx?)(?![a-z])', value, re.I),
            f'{label}请使用纯文字，课程链接由平台生成')
    return escape(value.strip())


def integer(value, minimum, maximum, label):
    require(type(value) is int and minimum <= value <= maximum, f'{label}无效')
    return value


def build_page(plan, request):
    profile = plan['profile']
    role = text(profile.get('role'), '目标岗位')
    mode = plan.get('mode')
    require(mode in ('full', 'partial', 'self'), '匹配状态无效')
    catalog = request.get('catalog', {})
    require(catalog.get('status') in ('ok', 'unavailable'), '缺少本轮课程目录查询记录')
    unavailable = catalog['status'] == 'unavailable'
    if unavailable:
        auth = plan.get('fallback_authorization')
        require(mode == 'self' and isinstance(auth, str) and auth.strip() and
                any(auth in m for m in request.get('messages', []) if isinstance(m, str)),
                '本轮平台查询失败，需先取得用户自主规划授权')
    available = {c['id']: c for c in catalog['courses']}
    courses = plan.get('courses', [])
    require(isinstance(courses, list) and bool(courses) == (mode != 'self'), '匹配状态与课程不一致')
    per_week = integer(plan.get('days_per_week'), 1, 7, '每周学习天数')
    budget = integer(plan.get('minutes_per_day'), 1, 1440, '每日学习时间')
    assumptions = plan.get('assumptions', [])
    require(isinstance(assumptions, list), '规划假设格式无效')
    if not (profile.get('availability') or '').strip():
        require(assumptions, '未提供可投入时间，需写明时间安排假设')

    selected, cards = {}, []
    for course in courses:
        cid = course['id']
        require(isinstance(cid, str) and re.fullmatch(r'[1-9]\d{0,19}', cid) and cid in available, '课程 ID 未经平台核验')
        row = available[cid]
        require(course['name'] == row['name'] and cid not in selected, '课程名称不符或重复推荐')
        selected[cid] = row
        name, access = text(row['name'], '课程名'), text(row['access'], '开放状态')
        periods = integer(row['periods'], 1, 100000, '课时数')
        label = '待开放 · 拓展参考' if access == '待开放' else access
        cards.append(f'''<article class="course"><div class="meta"><span>{label}</span>{periods} 课时</div>
<h3>{name}</h3><p>{text(course.get('reason'), '匹配理由')}</p>
<a class="cta" href="{COURSE}{cid}" aria-label="查看{name}课程详情">查看课程 <span aria-hidden="true">↗</span></a></article>''')

    require(mode != 'full' or any(row['access'] != '待开放' for row in selected.values()),
            '待开放课程只能作为拓展，请补充独立练习')
    stages, nav, used = [], [], set()
    day_no = total = 0
    require(isinstance(plan.get('stages'), list) and plan['stages'], '缺少学习阶段')
    for number, stage in enumerate(plan['stages'], 1):
        title = text(stage.get('title'), '阶段名称')
        require(isinstance(stage.get('days'), list) and stage['days'], '阶段缺少每日任务')
        days = []
        first = day_no + 1
        for day in stage['days']:
            day_no += 1
            require(isinstance(day.get('tasks'), list) and day['tasks'], '缺少每日任务')
            tasks, duration = [], 0
            for task in day['tasks']:
                minutes = integer(task.get('minutes'), 1, 1440, '任务时间')
                duration += minutes
                ids = task.get('course_ids', [])
                require(isinstance(ids, list) and 'materials' not in task, '任务只允许引用课程 ID')
                links = []
                for cid in ids:
                    require(isinstance(cid, str) and cid in selected, '任务引用未知课程')
                    row = selected[cid]
                    used.add(cid)
                    prefix = '待开放 · 拓展' if row['access'] == '待开放' else '课程'
                    links.append(f'<a class="ref" href="{COURSE}{cid}">{prefix} · {escape(row["name"])} ↗</a>')
                tasks.append(f'''<li><div class="line"><strong>{text(task.get('task'), '任务内容')}</strong>
<span>{minutes} 分钟</span></div><p>完成标准 · {text(task.get('deliverable'), '完成标准')}</p>
{"".join(links)}</li>''')
            require(duration <= budget, f'第{day_no}天任务时间超过每日可投入时间')
            total += duration
            days.append(f'<section class="day"><h4>第 {day_no} 天<small>{duration} 分钟</small></h4><ol>{"".join(tasks)}</ol></section>')
        nav.append(f'<a href="#stage-{number}">{number:02}　{title}</a>')
        stages.append(f'''<article class="stage" id="stage-{number}"><div class="kicker">阶段 {number:02}　/　第 {first}–{day_no} 天</div>
<h3>{title}</h3><p>{text(stage.get('goal'), '阶段目标')}</p>{"".join(days)}
<div class="check"><b>阶段验收</b>{text(stage.get('completion'), '阶段成果与验收')}</div></article>''')
    require(used == set(selected), '每门推荐课程都要关联到每日任务')
    facts = ''.join(f'<div><dt>{label}</dt><dd>{text(profile.get(key) or "未提供", label)}</dd></div>'
                    for key, label in [('goal', '学习目标'), ('foundation', '当前基础'), ('availability', '可投入时间')])
    notes = ''.join(f'<p>规划假设 · {text(x, "规划假设")}</p>' for x in assumptions)
    course_note = ('课程开放情况和学习权限以平台详情页为准。待开放课程仅供拓展，日常练习可独立完成。'
                   if cards else '按你的选择自主规划，本次未能访问平台核实课程。' if unavailable
                   else '平台目录中暂未匹配到合适的课程，以下为自主练习建议。')
    hours = f'{total / 60:.2f}'.rstrip('0').rstrip('.')
    source = '课程信息来自优才知路课程平台 · ' if cards else ''
    label = {'full':'平台课程', 'partial':'平台课程与自主练习', 'self':'自主规划'}[mode]
    css = (ROOT / 'assets/plan.css').read_text(encoding='utf-8')
    return f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>{role} · 个性化学习计划</title><style>{css}</style></head>
<body><header><nav><a href="#top" class="brand"><i aria-hidden="true"></i>我的学习计划</a>
<a href="#courses">推荐课程</a><a href="#route">每日任务</a></nav></header>
<main id="top"><section class="hero"><div class="kicker">个性化学习规划　/　{label}</div>
<h1>{role}</h1><p>{text(plan.get('summary'), '规划结论')}</p>
<div class="stats"><div><strong>{math.ceil(day_no / per_week)}</strong> 周<small>每周 {per_week} 天</small></div>
<div><strong>{day_no}</strong> 天<small>每天最多 {budget} 分钟</small></div>
<div><strong>{hours}</strong> 小时<small>计划总时长</small></div></div>
<details><summary>学习起点与时间安排</summary><dl>{facts}</dl>{notes}</details></section>
<section id="courses"><div class="row"><h2>推荐课程</h2><a href="{LIST}">浏览平台课程 ↗</a></div>
<p>{course_note}</p><div class="cards">{"".join(cards)}</div></section>
<section id="route"><h2>每日任务</h2><div class="jump">{"".join(nav)}</div>{"".join(stages)}</section>
<section class="adjust"><h2>如何调整进度</h2><p>{text(plan.get('adjustments'), '调整建议')}</p></section>
<footer>{source}学习顺序与任务为个性化建议</footer></main></body></html>'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan', type=Path, nargs='?')
    parser.add_argument('--out', type=Path)
    parser.add_argument('--workdir', type=Path)
    parser.add_argument('--render-stdin', action='store_true')
    args = parser.parse_args()
    try:
        if args.render_stdin:
            data = json.load(sys.stdin)
            sys.stdout.buffer.write(build_page(data['plan'], data['request']).encode())
            return 0
        require(args.plan is not None, '缺少计划文件')
        plan_file = args.plan.resolve()
        root = (args.workdir or plan_file.parent).resolve()
        require(plan_file == root / 'learning-plan.json', '请使用工作区根目录的 learning-plan.json')
        require(not root.is_relative_to(ROOT.parent), '不能把技能安装目录作为报告工作区')
        request = json.loads((root / '.learning-request.json').read_text())
        html = build_page(json.loads(plan_file.read_text()), request)
        out = (root / (args.out or Path('output/public') / ('learning-' + datetime.now().strftime('%Y%m%d-%H%M%S-%f')))).resolve()
        require(out.is_relative_to(root / 'output/public'), '报告必须在工作区 output/public 下')
        out.mkdir(parents=True, exist_ok=False)
        (out / 'index.html').write_text(html, encoding='utf-8')
        manifest = {'web': [{'name': '个性化学习计划', 'directory': out.relative_to(root).as_posix(), 'entry': 'index.html'}]}
        with tempfile.NamedTemporaryFile(mode='w', dir=root, delete=False) as scratch:
            json.dump(manifest, scratch, ensure_ascii=False)
            os.fchmod(scratch.fileno(), 0o640)
        os.replace(scratch.name, root / 'delivery.json')
        print(json.dumps(manifest, ensure_ascii=False))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(json.dumps({'status':'validation_error','message':str(exc)}, ensure_ascii=False))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
