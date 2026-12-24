"""Query a single one-way fare market, preserving airport-local dates."""

import json
import logging
import re
import traceback
from datetime import datetime
from importlib.metadata import version
from time import sleep
from urllib.parse import urlsplit

from fast_flights import FlightQuery, Passengers, create_query, fetch_flights_html
from fast_flights.fetcher import URL, Client
from fast_flights.integrations.base import FetchIntegration
from fast_flights.parser import parse_js
from selectolax.lexbor import LexborHTMLParser

logger = logging.getLogger(__name__)


def log(event, **values):
    logger.debug("%s", json.dumps(dict(event=event, **values), ensure_ascii=False))


def failure(stage, **values):
    trace = traceback.format_exc()
    trace = re.sub(r"https?://[^\s]+", "[url omitted]", trace)
    log(stage, stack=trace, **values)


class Observation(FetchIntegration):
    def __init__(self, report):
        self.report = report

    def fetch_html(self, q):
        # Same client options as Fast Flights 3.1, with a finite timeout.
        response = Client(
            impersonate="chrome_145",
            impersonate_os="macos",
            referer=True,
            cookie_store=True,
            timeout=12,
        ).get(URL, params=q.params())
        html = response.text
        doc = LexborHTMLParser(html)
        title = doc.css_first("title")
        path = urlsplit(str(response.url)).path
        text = title.text().strip()[:120] if title else ""
        self.report.update(
            status=response.status_code,
            path=path[:80],
            title=text,
            bytes=len(html.encode()),
            dataset=bool(doc.css_first(r"script.ds\:1")),
            verify=bool(
                re.search(
                    r"Verifying|unusual traffic|Before you continue|验证|異常流量", text, re.I
                )
            ),
            type=response.headers.get("content-type", ""),
        )
        log("google_response", **self.report)
        if response.status_code != 200:
            raise RuntimeError(f"Google HTTP {response.status_code}")
        return html


def stamp(local):
    return datetime(*local.date, *local.time).strftime("%Y-%m-%d %H:%M")


class UpstreamPage(ValueError):
    def __init__(self, reason):
        self.reason = reason
        super().__init__(reason)


def priced_results(html, report=None):
    """Adapt the two fare groups to the Fast Flights 3.1 parser.
    Its stock parser reads only group 3 and raises on unpriced cards.
    """
    script = LexborHTMLParser(html).css_first(r"script.ds\:1")
    if script is None:
        raise UpstreamPage("verification" if (report or {}).get("verify") else "missing_dataset")
    payload = json.loads(script.text().split("data:", 1)[1].rsplit(",", 1)[0])
    if report is None:
        report = {}
    rows = []
    report["payloadLength"] = len(payload) if isinstance(payload, list) else None
    if not isinstance(payload, list) or len(payload) < 4:
        title = report.get("title", "")
        generic = any(t in title for t in ("Find Cheap Flights Worldwide", "查找全球低价航班"))
        raise UpstreamPage("landing_page" if generic else "unexpected_dataset")
    report["groups"] = [len(g[0] or []) if g else None for g in payload[2:4]]
    for group in payload[2:4]:
        for row in (group and group[0]) or []:
            try:
                amount = row[1][0][1]
                if isinstance(amount, (int, float)) and amount > 0:
                    rows.append(row)
            except (IndexError, TypeError):
                continue
    report["priced"] = len(rows)
    log("fare_groups", **report)
    if not rows:
        if not payload[2] and not payload[3]:
            raise UpstreamPage("missing_fares")
        return []
    payload[3] = [rows]

    def parse(batch):
        payload[3][0] = batch
        return parse_js("data:" + json.dumps(payload) + ",")

    try:
        tickets = parse(rows)
    except (TypeError, IndexError, ValueError):
        failure("batch_parse_failed", **report)
        tickets, valid = [], []
        for row in rows:
            try:
                tickets.extend(parse([row]))
                valid.append(row)
            except (TypeError, IndexError, ValueError):
                failure("row_parse_failed", **report)
                continue
        if not tickets:
            raise ValueError("No parseable tickets")
        rows = valid
    return list(zip(tickets, rows))


def airline_for(raw, default):
    try:
        info = raw[22]
        return f"{info[3] or default} {info[0]}{info[1]}" if info[0] and info[1] else default
    except (IndexError, TypeError):
        return default


def attempt(origin, destination, date, lang, report):
    report.update(
        route=origin + "-" + destination,
        day=date,
        lang=lang,
        currency="CNY",
        version=version("fast-flights"),
    )
    query = create_query(
        flights=[FlightQuery(from_airport=origin, to_airport=destination, date=date)],
        passengers=Passengers(adults=1),
        seat="economy",
        trip="one-way",
        currency="CNY",
        language=lang,
    )
    html = fetch_flights_html(query, fetch_integration=Observation(report))
    results = priced_results(html, report)
    offers = []
    for ticket, row in results:
        try:
            carriers = list(dict.fromkeys(ticket.airlines or []))
            name = " / ".join(carriers) or "航司待确认"
            segments = [
                {
                    "from": f.from_airport.code,
                    "to": f.to_airport.code,
                    "depart": stamp(f.departure),
                    "arrive": stamp(f.arrival),
                    "airline": airline_for(raw, name),
                    "duration": f.duration,
                }
                for f, raw in zip(ticket.flights, row[0][2])
            ]
            offers.append({"price": ticket.price, "flights": segments})
        except (TypeError, ValueError, AttributeError):
            failure("segment_failed", **report)
            continue
    if results and not offers:
        raise ValueError("Unusable flight data")
    report["offers"] = len(offers)
    log("parsed", **report)
    return offers


def search(origin, destination, date):
    reasons = []
    for lang in ("zh-CN", "en"):
        report = {}
        try:
            offers = attempt(origin, destination, date, lang, report)
            if offers or lang == "en":
                return offers
        except Exception as exc:
            failure("query_failed", **report)
            reasons.append(getattr(exc, "reason", "upstream_error"))
            if lang == "en":
                raise UpstreamPage("+".join(dict.fromkeys(reasons))) from exc
        sleep(1)
