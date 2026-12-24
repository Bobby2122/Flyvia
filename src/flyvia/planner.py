"""Compare single tickets and two-ticket stopovers using local calendar dates."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import date as Date
from datetime import datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from fast_flights import FlightQuery, Passengers, create_query

from .provider import failure, log, search

airports = set(
    [
        "JFK",
        "FOC",
        "NRT",
        "FCO",
        "DXB",
        "SIN",
        "HEL",
        "ICN",
        "HKG",
        "PVG",
        "PEK",
        "CAN",
        "TPE",
        "SFO",
        "LAX",
        "EWR",
        "LHR",
        "CDG",
        "IST",
        "BKK",
        "SYD",
        "YVR",
        "SEA",
        "HND",
        "XMN",
        "KUL",
        "AMS",
        "BOS",
        "ORD",
    ]
)
pool = ThreadPoolExecutor(max_workers=4)
cache = {}
lock = threading.Lock()


def lookup(a, b, d):
    with lock:
        hit = cache.get((a, b, d))
        if hit and hit[0] > time.monotonic():
            return hit[1]
    data = search(a, b, d)
    source = "Fast Flights"
    rows = [
        dict(t, source=source)
        for t in data
        if t["flights"]
        and isinstance(t["price"], (int, float))
        and t["price"] > 0
        and t["flights"][0]["from"] == a
        and t["flights"][-1]["to"] == b
        and t["flights"][0]["depart"][:10] == d
        and all(
            isinstance(f["duration"], int)
            and f["duration"] > 0
            and len(f["from"]) == len(f["to"]) == 3
            and f["from"].isalpha()
            and f["to"].isalpha()
            for f in t["flights"]
        )
    ]
    if data and not rows:
        raise ValueError()
    rows.sort(key=lambda t: t["price"])
    with lock:
        if len(cache) >= 200:
            cache.pop(next(iter(cache)))
        cache[a, b, d] = (time.monotonic() + 900, rows)
    return rows


ZONES = {
    code: zone
    for zone, codes in {
        "America/New_York": "JFK EWR BOS",
        "America/Los_Angeles": "SFO LAX SEA",
        "America/Chicago": "ORD",
        "America/Vancouver": "YVR",
        "Asia/Shanghai": "PEK FOC PVG CAN XMN",
        "Asia/Tokyo": "NRT HND",
        "Asia/Seoul": "ICN",
        "Asia/Hong_Kong": "HKG",
        "Asia/Taipei": "TPE",
        "Asia/Dubai": "DXB",
        "Asia/Singapore": "SIN",
        "Asia/Bangkok": "BKK",
        "Asia/Kuala_Lumpur": "KUL",
        "Australia/Sydney": "SYD",
        "Europe/London": "LHR",
        "Europe/Paris": "CDG",
        "Europe/Rome": "FCO",
        "Europe/Amsterdam": "AMS",
        "Europe/Helsinki": "HEL",
        "Europe/Istanbul": "IST",
    }.items()
    for code in codes.split()
}


def instant(f, departure):
    key, airport = ("depart", "from") if departure else ("arrive", "to")
    local = datetime.fromisoformat(f[key])
    return local.replace(tzinfo=ZoneInfo(ZONES[f[airport]])).timestamp()


def timing(legs):
    flights = [f for leg in legs for f in leg["flights"]]
    return dict(
        flying=sum(f["duration"] for f in flights),
        elapsed=round((instant(flights[-1], False) - instant(flights[0], True)) / 60),
    )


def plan(q):
    if not isinstance(q, dict):
        raise ValueError("Expected JSON object")
    a, b, d, days, via = (q[k] for k in ("a", "b", "date", "days", "via"))
    if (
        not isinstance(via, list)
        or len(via) > 16
        or type(days) is not int
        or not 1 <= days <= 30
    ):
        raise ValueError()
    codes = [a, b] + via
    if not all(isinstance(c, str) for c in [*codes, d]):
        raise ValueError("Invalid fields")
    if (
        len(set(codes)) != len(codes)
        or not set(codes) <= airports
        or Date.fromisoformat(d).isoformat() != d
    ):
        raise ValueError()
    rid = uuid4().hex[:12]

    mode = q.get("mode", "price")
    timed = mode in ("elapsed", "flying")

    def rank(legs):
        price = sum(t["price"] for t in legs)
        return (timing(legs)[mode], price) if timed else (price,)

    def options(c):
        if not c:
            rows = sorted(lookup(a, b, d), key=lambda r: rank([r]))
            return [
                {"legs": [row]}
                for direct in (True, False)
                if (
                    row := next(
                        (t for t in rows if (len(t["flights"]) == 1) == direct), None
                    )
                )
            ]
        first = lookup(a, c, d)
        if not first:
            return []
        # Each arrival date needs a distinct onward search. For a given
        # date keep the latest departure or the least time in the air.
        by_day = {}

        def first_rank(t):
            return (
                (-instant(t["flights"][0], True), t["price"])
                if mode == "elapsed"
                else rank([t])
            )

        for t in first:
            day = Date.fromisoformat(t["flights"][-1]["arrive"][:10]) + timedelta(
                days=days
            )
            if day not in by_day or first_rank(t) < first_rank(by_day[day]):
                by_day[day] = t
            if not timed:
                break
        candidates = []
        error = None
        for day, t in by_day.items():
            try:
                candidates.extend([t, u] for u in lookup(c, b, day.isoformat()))
            except Exception as exc:
                error = exc
                failure("onward_failed", request=rid, via=c, day=day.isoformat())
        if not candidates and error:
            raise error
        return [{"via": c, "legs": min(candidates, key=rank)}] if candidates else []

    jobs = {pool.submit(options, c): c or "常规航班" for c in [None] + via}
    wait(jobs, timeout=47)
    routes, errors, issues = [], [], {}
    for job, name in jobs.items():
        if not job.done():
            job.cancel()
            issues[name] = "timeout"
            log("deadline", request=rid, via=name)
            errors.append(name)
            continue
        try:
            routes.extend(job.result())
        except Exception as exc:
            issues[name] = getattr(exc, "reason", "provider_error")
            failure(
                "route_failed", request=rid, via=name, origin=a, destination=b, day=d
            )
            errors.append(name)
    for r in routes:
        r.update(timing(r["legs"]))
    routes.sort(key=lambda r: rank(r["legs"]))
    stops = [r for r in routes if "via" in r][:10]
    return dict(
        routes=[r for r in routes if "via" not in r or r in stops],
        errors=errors,
        requestId=rid,
        issues=issues,
        googleUrl=create_query(
            flights=[FlightQuery(from_airport=a, to_airport=b, date=d)],
            passengers=Passengers(adults=1),
            seat="economy",
            trip="one-way",
            currency="CNY",
            language="zh-CN",
        ).url(),
    )
