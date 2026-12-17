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

    def test_refresh_identifies_itself_and_retries_the_operator_when_mirror_is_down(self):
        from unittest.mock import patch
        from urllib.error import HTTPError
        from io import BytesIO
        from scripts.update_bc_ferries_advisories import SOURCE, download

        page = str(listing(link('101', 'HSB-DEP', 'Nanaimo'))).encode()
        with patch('scripts.update_bc_ferries_advisories.time.sleep'), \
             patch('scripts.update_bc_ferries_advisories.urlopen', side_effect=[
                 HTTPError(SOURCE, 503, 'Unavailable', {}, None), BytesIO(page)
             ]) as request:
            self.assertIn('101', download(SOURCE, read_index))
        mirror, direct = [call.args[0] for call in request.call_args_list]
        self.assertTrue(mirror.full_url.endswith('/notices'))
        self.assertEqual(direct.full_url, SOURCE)
        for req in [mirror, direct]:
            self.assertIn('maps.gregle.uk', req.get_header('User-agent'))
