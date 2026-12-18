"""Validate a role-based curriculum and render its schedule as one self-contained page."""
import argparse
from datetime import datetime
from html import escape
import json
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
COURSE = 'https://class.foru-ai.com/talent/course/detail?id='
KINDS = ('原理', '方法', '应用', '复盘')
ASSETS = ROOT / 'assets'
VENDOR = ROOT.parent / 'recharts-skill/assets/standalone/vendor'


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


def span(start, end):
    return f'第 {start} 天' if start == end else f'第 {start}–{end} 天'


def duration(minutes):
    hours, rest = divmod(minutes, 60)
    if not hours:
        return f'{rest} 分钟'
    return f'{hours} 小时' + (f' {rest} 分' if rest else '')


def items(obj, key, label):
    rows = obj.get(key)
    require(isinstance(rows, list) and rows, f'缺少{label}')
    return rows


def unique_title(obj, names, label):
    title = text(obj.get('title'), label)
    require(title not in names, f'{label}重复')
    names.add(title)
    return title


def scripts():
    # Only trusted, checked-in code. Chart data come from numeric HTML attributes.
    files = [VENDOR / 'react-globals.min.js', VENDOR / 'Recharts.js.LICENSE.txt',
             VENDOR / 'Recharts.js', ASSETS / 'plan.js']
    return ''.join('<script type="text/javascript">' + file.read_text(encoding='utf-8').replace('</script', '<\\/script')
                   + '</script>' for file in files)


def course_cards(courses, available, mode):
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
    return selected, cards


def render_day(day, index, budget, selected, matched):
    totals, tasks = [0] * len(KINDS), []
    for task in items(day, 'tasks', '学习任务'):
        minutes = integer(task.get('minutes'), 1, 1440, '任务时间')
        kind = task.get('kind')
        require(kind in KINDS, '任务类型须为原理、方法、应用或复盘')
        pos = KINDS.index(kind)
        totals[pos] += minutes
        ids = task.get('course_ids', [])
        require(isinstance(ids, list) and 'materials' not in task, '任务只允许引用课程 ID')
        links = []
        for offset, cid in enumerate(ids):
            require(isinstance(cid, str) and cid in selected, '任务引用未知课程')
            row = selected[cid]
            require(cid not in ids[:offset], '同一任务不能重复关联课程')
            matched.add(cid)
            prefix = '待开放 · 拓展' if row['access'] == '待开放' else row['access']
            links.append(f'<a class="ref" href="{COURSE}{cid}">{prefix} · {escape(row["name"])} ↗</a>')
        tasks.append(f'''<li><div class="line"><span class="kind" style="--tone:var(--c{pos})">{kind}</span>
<strong>{text(task.get('task'), '任务内容')}</strong><small>{minutes} 分钟</small></div>
<p>自查　{text(task.get('deliverable'), '完成标准')}</p>{"".join(links)}</li>''')
    minutes = sum(totals)
    require(minutes <= budget, f'第{index}天任务时间超过每日可投入时间')
    return totals, tasks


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

    selected, cards = course_cards(courses, available, mode)
    stages, path, matrix, days, weeks = [], [], [], [], []
    names, unit_names, used = set(), set(), set()
    kinds = [0] * len(KINDS)
    for number, stage in enumerate(items(plan, 'stages', '学习阶段'), 1):
        title = unique_title(stage, names, '阶段名称')
        first = len(days) + 1
        units, shortcuts = [], []
        for unit in items(stage, 'units', '学习单元'):
            topic = unique_title(unit, unit_names, '单元主题')
            begin = len(days) + 1
            unit_days, matched = [], set()
            for day in items(unit, 'days', '学习日'):
                index = len(days) + 1
                week = len(days) // per_week + 1
                if week > len(weeks):
                    weeks.append({'first': index, 'units': {}, 'totals': [0] * len(KINDS)})
                weeks[-1]['units'][topic] = begin
                totals, tasks = render_day(day, index, budget, selected, matched)
                minutes = sum(totals)
                for pos, count in enumerate(totals):
                    kinds[pos] += count
                    weeks[-1]['totals'][pos] += count
                days.append(minutes)
                shortcuts.append(f'<a href="#day-{index}" title="{topic} · {minutes} 分钟">第 {index} 天</a>')
                unit_days.append(f'''<details class="day" id="day-{index}" data-totals="{json.dumps(totals)}" {"open" if index == first else ""}>
<summary><b>第 {index} 天</b><span>第 {week} 周 · {len(tasks)} 项</span><small>{minutes} 分钟</small></summary>
<ol>{"".join(tasks)}</ol></details>''')
            used.update(matched)
            if mode == 'full':
                require(any(selected[c]['access'] != '待开放' for c in matched), '完整匹配需要每个单元均有可选课程')
            period = span(begin, len(days))
            matrix.append(f'''<tr><td data-label="岗位任务">{text(unit.get('work'), '岗位任务')}</td>
<td data-label="所需能力"><b>{text(unit.get('skill'), '所需能力')}</b></td>
<td data-label="学习起点">{text(unit.get('gap'), '个人差距或自测条件')}</td>
<td data-label="学习单元"><a href="#unit-{begin}">{topic} ↓</a><small>{period}</small></td></tr>''')
            units.append(f'''<section id="unit-{begin}" class="unit"><div class="row"><h4>{topic}</h4>
<small>{duration(sum(days[begin-1:]))}</small></div>{"".join(unit_days)}</section>''')
        tone = f'--tone:var(--c{(number-1)%len(KINDS)})'
        path.append(f'''<article class="panel" style="{tone}"><a href="#stage-{number}"><div class="step"><b>{number:02}</b>{span(first, len(days))}</div>
<h3>{title}</h3><p>{text(stage.get('goal'), '阶段目标')}</p>
<div class="pre">起点 · {text(stage.get('prerequisite'), '进入条件')}</div></a><div class="shortcuts">{"".join(shortcuts)}</div></article>''')
        stages.append(f'''<article class="stage panel" id="stage-{number}" style="{tone}">
<div class="step"><b>{number:02}</b>{span(first, len(days))}　·　{duration(sum(days[first-1:]))}</div>
<h3>{title}</h3>{"".join(units)}<div class="check"><b>阶段验收</b>{text(stage.get('completion'), '阶段验收')}</div></article>''')

    require(used == set(selected), '每门推荐课程都要关联到每日任务')
    active = [i for i, n in enumerate(kinds) if n]
    legend = ''.join(f'''<li class="key" data-index="{i}" data-kind="{KINDS[i]}" data-minutes="{kinds[i]}" style="--tone:var(--c{i})">
<i></i>{KINDS[i]}<b>{duration(kinds[i])}</b></li>''' for i in active)
    week_rows = []
    for i, week in enumerate(weeks, 1):
        start = week['first']
        end = min(len(days), i * per_week)
        topics = '、'.join(f'<a href="#unit-{start_day}">{topic}</a>' for topic, start_day in week['units'].items())
        week_rows.append(f'''<tr class="week" data-totals="{json.dumps(week['totals'])}">
<th scope="row"><a href="#day-{start}">第 {i} 周 ↓</a><small>{span(start, end)}</small></th>
<td>{topics}</td><td>{duration(sum(week['totals']))}</td></tr>''')
    total = sum(days)
    require(total == sum(kinds), '时间合计不一致')
    amount, unit_label = duration(total).split(' ', 1)
    facts = ''.join(f'<div><dt>{label}</dt><dd>{text(profile.get(key) or "未提供", label)}</dd></div>'
                    for key, label in [('goal', '学习目标'), ('foundation', '当前基础'), ('availability', '可投入时间')])
    notes = ''.join(f'<p>规划假设 · {text(x, "规划假设")}</p>' for x in assumptions)
    course_note = ('学习权限以平台详情为准。待开放课程仅供拓展，相关任务可独立完成。'
                   if cards else '按你的选择自主规划，本次未能访问平台核实课程。' if unavailable
                   else '本轮没有匹配的优才知路平台课程，可按下方单元自主学习。')
    courses_section = f'''<section id="courses"><h2>平台课程</h2><p>{course_note}</p>
<div class="cards">{"".join(cards)}</div></section>''' if cards else f'<p class="notice">{course_note}</p>'
    course_jump = '<a href="#courses">选课</a>' if cards else ''
    source = '课程信息来自优才知路课程平台 · ' if cards else ''
    key = ''.join(f'<span style="--tone:var(--c{i})"><i></i>{KINDS[i]}</span>' for i in active)
    css = (ASSETS / 'plan.css').read_text(encoding='utf-8')
    return f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><meta name="referrer" content="no-referrer"><title>{role} · 个性化学习计划</title><style>{css}</style></head>
<body><header><nav><a href="#top" class="brand"><i aria-hidden="true"></i>学习计划</a>
<a href="#path">路径</a><a href="#abilities">能力</a><a href="#schedule">周计划</a>{course_jump}<a href="#route">日程</a></nav></header>
<main id="top"><section class="hero"><div class="intro"><div class="kicker">个性化学习规划　/　岗位课程包</div>
<h1>{role}</h1><p>{text(plan.get('summary'), '规划结论')}</p>
<div class="stats"><div><strong>{len(weeks)}</strong> 周<small>每周 {per_week} 天</small></div>
<div><strong>{len(days)}</strong> 天<small>每天最多 {budget} 分钟</small></div>
<div><strong>{len(matrix)}</strong> 个单元<small>共 {len(stages)} 个阶段</small></div></div></div>
<figure class="panel mix"><figcaption>时间分配</figcaption><div class="split"><div class="dial"><div id="mix"></div>
<div class="center"><strong>{amount}</strong><small>{unit_label}</small></div></div>
<ul>{legend}</ul></div></figure></section>
<details class="profile"><summary>学习起点与时间安排</summary><dl>{facts}</dl>{notes}</details>
<section id="path"><div class="row"><h2>学习路径</h2><a class="cta" href="#day-1">开始第 1 天 ↓</a></div>
<div class="path">{"".join(path)}</div></section>
<section id="abilities"><h2>岗位能力对照</h2><p>{text(profile.get('scope'), '目标岗位的工作范围')}</p>
<div class="panel"><table class="matrix"><thead><tr><th>岗位任务</th><th>所需能力</th><th>学习起点与差距</th><th>学习单元</th></tr></thead>
<tbody>{"".join(matrix)}</tbody></table></div></section>
<section id="schedule"><h2>每周学习安排</h2><div class="calendar">
<figure class="panel load"><div class="row"><figcaption>计划用时 <small>分钟</small></figcaption>
<div class="switch" hidden><button data-period="周">按周</button><button data-period="天">按天</button></div></div>
<div class="plot"><div id="load"></div></div><div class="legend">{key}</div></figure>
<div class="panel"><table class="weekly"><thead><tr><th>周次</th><th>学习主题</th><th>用时</th></tr></thead>
<tbody>{"".join(week_rows)}</tbody></table></div></div></section>
{courses_section}
<section id="route"><div class="row"><h2>每日学习日程</h2><button id="toggle" hidden>全部展开</button></div>{"".join(stages)}</section>
<section class="adjust panel"><h2>如何调整进度</h2><p>{text(plan.get('adjustments'), '调整建议')}</p></section>
<footer>{source}岗位能力与学习安排为个性化建议</footer></main>{scripts()}</body></html>'''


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
