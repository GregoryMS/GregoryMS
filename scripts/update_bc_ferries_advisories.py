"""Publish the service notices currently listed by BC Ferries."""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import time
from urllib.error import URLError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup, NavigableString


SOURCE = "https://www.bcferries.com/current-conditions/service-notices"
OUTPUT = Path(__file__).resolve().parents[1] / "data/bc-ferries-advisories.json"


def clean(value):
    return " ".join(value.split())


def read_index(soup):
    listing = soup.select_one(".service-notice")
    if listing is None or listing.select_one(".serviceNoticeSection") is None:
        raise ValueError("BC Ferries service notices index is missing")
    notices = {}
    for link in listing.select('a[href*="serviceNoticeCode="]'):
        url = urljoin(SOURCE, link["href"])
        parts = urlsplit(url)
        if parts._replace(query="", fragment="").geturl() != SOURCE:
            continue
        params = parse_qs(parts.query)
        code = params.get("serviceNoticeCode", [""])[0]
        route = params.get("subscriptionRoute", [""])[0]
        if not re.fullmatch(r"\d+", code) or not re.fullmatch(r"[A-Z]{3}(?:-[A-Z]{3})+", route):
            raise ValueError(f"Unexpected service notice link: {link['href']}")
        notice = notices.setdefault(code, {"url": url, "routes": {}})
        route_label = link.get_text().partition("\xa0-\xa0")[2]
        notice["routes"][route] = clean(route_label) or route
    if not notices and "No service notices at this time" not in listing.get_text():
        raise ValueError("BC Ferries did not confirm an empty service notices index")
    return notices


def read_notice(soup):
    panel = soup.select_one(".service-notice .row > div")
    heading = panel.select_one("h2.title") if panel else None
    if heading is None:
        raise ValueError("BC Ferries service notice details are missing")
    title = re.sub(r"^Service notice\s*-\s*", "", clean(heading.get_text().replace("&nbsp", " ")), flags=re.I)
    posted = panel.select_one("h3.service-region")
    if posted:
        posted.extract()
    heading.extract()
    for node in panel.select("script, style"):
        node.decompose()

    # Preserve paragraphs, line breaks, list items and table rows as plain text.
    for node in panel.select("p, li, tr, h3, h4"):
        node.append(NavigableString("\n"))
    for node in panel.select("td, th"):
        node.append(NavigableString("   "))
    for node in panel.select("br"):
        node.replace_with(NavigableString("\n"))
    body = [clean(line) for line in panel.get_text().splitlines() if clean(line)]
    if not title or not body:
        raise ValueError("BC Ferries returned an empty service notice")
    return {"title": title, "body": body}


def download(url, parse):
    mirror = "https://gregle-bc-ferries.square-rain-5ded.workers.dev/notices" + url[len(SOURCE):]
    for attempt, endpoint in enumerate((mirror, url, mirror)):
        try:
            request = Request(endpoint, headers={
                "User-Agent": "GregleMaps/1.0 (+https://maps.gregle.uk/)",
                "Accept": "text/html,text/plain",
            })
            with urlopen(request, timeout=25) as response:
                return parse(BeautifulSoup(response.read(), "html.parser"))
        except (URLError, TimeoutError, ValueError) as error:
            if attempt == 2:
                raise RuntimeError(f"Could not read {url}: {error}") from error
            time.sleep(2 ** attempt)


def main():
    index = download(SOURCE, read_index)

    def fetch_notice(item):
        code, entry = item
        details = download(entry["url"], read_notice)
        routes = [{"code": route, "label": label} for route, label in sorted(entry["routes"].items())]
        return {"id": code, **details, "routes": routes}

    with ThreadPoolExecutor(max_workers=3) as pool:
        notices = list(pool.map(fetch_notice, sorted(index.items(), reverse=True)))
    content = json.dumps({"notices": notices}, ensure_ascii=False, separators=(",", ":")) + "\n"
    if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != content:
        OUTPUT.write_text(content, encoding="utf-8")
    print(f"Read {len(notices)} BC Ferries service notices.")


if __name__ == "__main__":
    main()
