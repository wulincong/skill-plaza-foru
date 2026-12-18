import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build import build_page


class PlanTest(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((ROOT / 'references/plan-format.md').read_text().split('```json')[1].split('```')[0])
        self.task = self.plan['stages'][0]['days'][0]['tasks'][0]
        self.request = {'catalog': {'status': 'ok', 'courses': [
            dict(self.plan['courses'][0], access='待开放', periods=5)
        ]}, 'messages': ['我同意自主规划']}

    def render(self):
        return build_page(self.plan, self.request)

    def test_approved_links_and_exact_string_id(self):
        self.plan['profile']['role'] = '<script>alert(1)</script>'
        html = self.render()
        self.assertNotIn('<script>', html)
        self.assertIn('待开放 · 拓展参考', html)
        self.assertIn('5 课时', html)
        self.assertEqual(html.count('https://class.foru-ai.com/talent/course/detail?id=2084547103303217153"'), 2)
        self.assertNotRegex(html, 'learning-materials|download|preview|[.]pdf')
        self.assertIn('40 分钟', html)

    def test_budget_and_usage(self):
        self.task['minutes'] = 46
        with self.assertRaisesRegex(ValueError, '超过'):
            self.render()
        self.task['minutes'] = 45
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
        self.assertNotIn('detail?id=', self.render())
        self.request['catalog']['status'] = 'unavailable'
        for value in [None, '不存在的授权']:
            self.plan['fallback_authorization'] = value
            with self.assertRaisesRegex(ValueError, '授权'):
                self.render()
        self.plan['fallback_authorization'] = '我同意自主规划'
        self.assertIn('本次未能访问平台', self.render())
        del self.request['catalog']
        with self.assertRaisesRegex(ValueError, '缺少'):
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
