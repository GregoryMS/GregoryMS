import unittest
from urllib.parse import parse_qs, urlsplit

from bs4 import BeautifulSoup
from scripts.update_bc_ferries_advisories import read_index


def listing(*links):
    html = '<div class="service-notice"><div class="serviceNoticeSection">' + ''.join(links) + '</div></div>'
    return BeautifulSoup(html, 'html.parser')


def link(code, route, label):
    return (f'<a href="/current-conditions/service-notices?serviceNoticeCode={code}'
            f'&amp;subscriptionRoute={route}">Advisory&nbsp;-&nbsp;{label}</a>')


class FerryAdvisoryTests(unittest.TestCase):
    def test_preserves_official_three_terminal_keys_alongside_pairs(self):
        routes = {
            '8804285263624': ('CHE-THT-KPR', 'Chemainus – Thetis – Penelakut'),
            '8804285165320': ('GAM-KTS-LNG', 'Gambier – Keats – Langdale'),
            '101': ('HSB-DEP', 'Horseshoe Bay – Departure Bay'),
        }
        result = read_index(listing(*(link(code, *route) for code, route in routes.items())))
        self.assertEqual(set(result), set(routes))
        for code, (key, label) in routes.items():
            self.assertEqual(result[code]['routes'], {key: label})
            self.assertEqual(parse_qs(urlsplit(result[code]['url']).query)['subscriptionRoute'], [key])

    def test_still_rejects_malformed_route_keys_and_notice_ids(self):
        for code, route in [('101', 'CHE'), ('101', 'CHE-THT--KPR'), ('not-numeric', 'CHE-THT-KPR')]:
            with self.subTest(code=code, route=route):
                with self.assertRaisesRegex(ValueError, 'Unexpected service notice link'):
                    read_index(listing(link(code, route, 'Invalid notice')))
