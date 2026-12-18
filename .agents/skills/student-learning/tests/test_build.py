import json
from copy import deepcopy
import re
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build import build_page


class Markup(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.scripts, self.stylesheets = [], [], []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.links.append(dict(attrs)['href'])
        if tag == 'script':
            self.scripts.append(dict(attrs))
        if tag == 'link' and dict(attrs).get('rel') == 'stylesheet':
            self.stylesheets.append(dict(attrs))


class PlanTest(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((ROOT / 'references/plan-format.md').read_text().split('```json')[1].split('```')[0])
        self.unit = self.plan['stages'][0]['units'][0]
        self.task = self.unit['days'][0]['tasks'][1]
        self.request = {'catalog': {'status': 'ok', 'courses': [
            dict(self.plan['courses'][0], access='待开放', periods=5)
        ]}, 'messages': ['我同意自主规划']}

    def render(self):
        return build_page(self.plan, self.request)

    def test_zero4_theme_is_embedded_without_external_assets(self):
        head = self.render().split('</head>')[0]
        tokens = (ROOT.parent / 'zero4-ui/assets/tokens.css').read_text(encoding='utf-8')
        self.assertIn(tokens, head)
        styles = head.split(tokens, 1)[1]
        for token in ('glass-blur-nav', 'shadow-card', 'radius-pill', 'color-chart-1', 'font-heading'):
            self.assertIn(f'var(--{token})', styles)
        self.assertEqual(Markup(head).stylesheets, [])
        self.assertNotRegex(head, r'@import|url\(')

    def test_approved_links_and_exact_string_id(self):
        self.plan['profile']['role'] = '<script>alert(1)</script>'
        html = self.render()
        self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', html)
        self.assertEqual(Markup(html).scripts, [{'type':'text/javascript'}]*4)
        self.assertIn('待开放 · 拓展参考', html)
        self.assertIn('5 课时', html)
        self.assertEqual(html.count('https://class.foru-ai.com/talent/course/detail?id=2084547103303217153"'), 2)
        self.assertNotRegex(html.split('<script')[0], 'learning-materials|download|preview|[.]pdf')
        self.assertIn('40 分钟', html)
        self.assertIn('<h2 id="path-heading">学习路径图</h2>', html)
        self.assertIn('aria-label="第 1 天，统计粒度与可加性"', html)
        self.assertEqual(html.count('class="activity"'), 2)
        self.assertEqual(html.count('class="outcome"'), 2)

    def test_finished_page_has_no_process_notes(self):
        self.task['task'] = '用平台课程《大数据行业案例实训》复核分组结果。'
        self.plan['profile'].update(availability='', foundation='未提供')
        self.plan['assumptions'] = ['按用户授权暂定每日 45 分钟。']
        body = self.render().split('<script')[0]
        self.assertIn('<h2>推荐课程</h2>', body)
        self.assertIn('用《大数据行业案例实训》复核分组结果。', body)
        self.assertIn('建议每周 1 天', body)
        self.assertIn(self.plan['profile']['preparation'], body)
        self.assertNotRegex(body, '平台|优才知路|未提供|授权|规划假设|<footer|<details|<summary|全部展开|岗位课程包')

    def test_unmatched_plan_skips_course_section(self):
        self.plan.update(mode='self', courses=[])
        self.task['course_ids'] = []
        body = self.render().split('<script')[0]
        self.assertNotRegex(body, '推荐课程|#courses|id="courses"|没有匹配|平台|未能访问')
        self.assertIn(self.task['task'], body)

    def test_budget_and_usage(self):
        self.task['minutes'] = 46
        with self.assertRaisesRegex(ValueError, '超过'):
            self.render()
        self.task['minutes'] = 30
        self.task['course_ids'] = []
        with self.assertRaisesRegex(ValueError, '关联'):
            self.render()
        self.task['course_ids'] = ['100']
        with self.assertRaisesRegex(ValueError, '未知'):
            self.render()

    def test_pending_cannot_cover_whole_plan(self):
        self.plan['mode'] = 'full'
        with self.assertRaisesRegex(ValueError, '待开放'):
            self.render()

    def test_wrong_course(self):
        for key, value in [('id', 2084547103303217153), ('id', '1'), ('name', '另一门课程')]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.plan['courses'][0][key] = value
                self.render()
            self.plan['courses'][0][key] = self.request['catalog']['courses'][0][key]

    def test_no_materials(self):
        for label in ['https://example.test/down', '教材.PDF下载', '/api/learning-materials/token/preview', 'data:application/pdf']:
            with self.subTest(label=label), self.assertRaises(ValueError):
                self.task['task'] = label
                self.render()
        self.task.update(task='自主练习', materials=['doc'])
        with self.assertRaises(ValueError):
            self.render()

    def test_no_results_vs_catalog_failure(self):
        self.request['catalog']['courses'] = []
        self.plan.update(mode='self', courses=[])
        self.task['course_ids'] = []
        self.assertTrue(all(url.startswith('#') for url in Markup(self.render()).links))
        self.request['catalog']['status'] = 'unavailable'
        for value in [None, '不存在的授权']:
            self.plan['fallback_authorization'] = value
            with self.assertRaisesRegex(ValueError, '授权'):
                self.render()
        self.plan['fallback_authorization'] = '我同意自主规划'
        body = self.render().split('<script')[0]
        self.assertNotRegex(body, '本次未能|课程目录|平台|授权|推荐课程|#courses|id="courses"')
        self.assertIn('每日学习安排', body)
        del self.request['catalog']
        with self.assertRaisesRegex(ValueError, '缺少'):
            self.render()

    def test_path_uses_the_same_stages_units_and_days_as_the_schedule(self):
        self.plan['days_per_week'] = 2
        self.unit['days'] *= 3
        extra = dict(self.unit, title='按季度汇总', days=[{'tasks': [dict(self.task, minutes=15)]}])
        self.plan['stages'][0]['units'].append(extra)
        self.plan['stages'].append(dict(self.plan['stages'][0], title='核对总额',
                                       units=[dict(extra, title='异常值核对')]))
        html = self.render()
        path = html.split('<section id="path">')[1].split('</section>')[0]
        self.assertEqual(Markup(path).links, [
            '#stage-1', '#unit-1', '#day-1', '#day-2', '#day-3', '#unit-4', '#day-4',
            '#stage-2', '#unit-5', '#day-5',
        ])
        for link in Markup(path).links:
            self.assertEqual(html.count(f'id="{link[1:]}"'), 1)
        self.assertIn('第 1–4 天　·　2 小时 15 分', path)
        self.assertIn('第 5 天　·　15 分钟', path)
        self.assertIn(self.plan['stages'][0]['prerequisite'], path)
        self.assertIn(self.plan['stages'][0]['goal'], path)

    def test_path_supports_short_and_long_plans_and_escapes_labels(self):
        stage = self.plan['stages'][0]
        for count in (1, 3, 5, 7):
            with self.subTest(stages=count):
                self.plan['stages'] = [dict(stage, title=f'<阶段 {n}>',
                                            units=[dict(self.unit, title=f'单元 {n} & 核对')])
                                       for n in range(count)]
                path = self.render().split('<section id="path">')[1].split('</section>')[0]
                self.assertIn(f'data-stages="{count}"', path)
                self.assertEqual(path.count('class="milestone"'), count)
                self.assertEqual(path.count('class="branches"'), count)
                self.assertIn('&lt;阶段 0&gt;', path)
                self.assertIn('单元 0 &amp; 核对', path)
                self.assertNotIn('<阶段', path)

    def test_week_boundaries_and_mixed_coverage(self):
        self.plan['days_per_week'] = 2
        other = deepcopy(self.unit)
        other['title'] = '一个独立的理论单元'
        other['days'] = [{'tasks': [dict(self.task, minutes=30, kind='复盘', course_ids=[])]}]*2
        self.plan['stages'].append(dict(self.plan['stages'][0], title='统计推断', units=[other]))
        html = self.render()
        self.assertEqual(re.findall(r'class="week" data-totals="([^"]+)"',html), ['[15, 0, 25, 30]', '[0, 0, 0, 30]'])
        self.assertIn('第 2–3 天',html)
        self.assertIn('一个独立的理论单元',html)
        self.assertEqual(html.count('class="day"'),3)
        self.assertIn('#day-3', Markup(html).links)
        self.assertNotIn('course/list',html)
        self.assertEqual(html.count('href="https://'),2)
        self.plan['mode'] = 'full'
        self.request['catalog']['courses'][0]['access'] = '免费'
        with self.assertRaisesRegex(ValueError,'每个单元'):
            self.render()

    def test_multiday_units_span_partial_weeks(self):
        self.plan['days_per_week'] = 5
        self.unit['days'] *= 38
        html = self.render()
        self.assertEqual(html.count('class="week"'), 8)
        self.assertEqual(html.count('class="day"'), 38)
        self.assertIn('第 36–38 天', html)
        self.assertIn('data-minutes="570"', html)
        self.assertIn('data-minutes="950"', html)
        self.assertNotRegex(html.split('<script')[0], r'<details|<summary|全部展开|全部收起|max-height:')
        self.assertEqual(html.count('<h5>第 '), 38)
        links = Markup(html).links
        self.assertTrue(all(f'#day-{i}' in links for i in range(1,39)))

    def test_unit_and_path_contract(self):
        self.unit['days'][0]['tasks'][0]['kind'] = '未分类'
        with self.assertRaisesRegex(ValueError,'类型'):
            self.render()
        self.unit['days'][0]['tasks'][0]['kind'] = '方法'
        self.plan['stages'][0]['units'].append(self.unit)
        with self.assertRaisesRegex(ValueError,'重复'):
            self.render()
        self.unit['gap'] = ''
        with self.assertRaisesRegex(ValueError,'差距'):
            self.render()

    def test_cli_replaces_old_manifest_and_publishes_one_page(self):
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            plan = work / 'learning-plan.json'
            plan.write_text(json.dumps(self.plan))
            (work / '.learning-request.json').write_text(json.dumps(self.request))
            (work / 'delivery.json').write_text('{"files":[{"path":"old.pdf"}]}')
            subprocess.run([sys.executable, ROOT / 'scripts/build.py', plan], cwd=ROOT, check=True, capture_output=True)
            manifest = json.loads((work / 'delivery.json').read_text())
            self.assertEqual(list(manifest), ['web'])
            page, = manifest['web']
            folder = work / page['directory']
            self.assertEqual(list(folder.iterdir()), [folder / 'index.html'])
            self.assertEqual((folder / 'index.html').read_text(), self.render())
