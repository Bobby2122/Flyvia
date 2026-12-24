"""Compare single tickets and two-ticket stopovers using local calendar dates."""

import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import date as Date
from datetime import timedelta
from uuid import uuid4

from fast_flights import FlightQuery, Passengers, create_query

from .provider import failure, log, search

airports = set(
    "JFK FOC NRT FCO DXB SIN HEL ICN HKG PVG PEK CAN TPE SFO LAX EWR LHR CDG IST BKK SYD YVR SEA HND XMN KUL AMS BOS ORD".split()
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


def plan(q):
    if not isinstance(q, dict):
        raise ValueError("Expected JSON object")
    a, b, d, days, via = (q[k] for k in ("a", "b", "date", "days", "via"))
    if not isinstance(via, list) or len(via) > 16 or type(days) is not int or not 1 <= days <= 30:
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

    def options(c):
        if not c:
            rows = lookup(a, b, d)
            return [
                {"legs": [row]}
                for direct in (True, False)
                if (row := next((t for t in rows if (len(t["flights"]) == 1) == direct), None))
            ]
        first = lookup(a, c, d)
        if not first:
            return []
        day = Date.fromisoformat(first[0]["flights"][-1]["arrive"][:10]) + timedelta(days=days)
        second = lookup(c, b, day.isoformat())
        return [{"via": c, "legs": [first[0], second[0]]}] if second else []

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
            failure("route_failed", request=rid, via=name, origin=a, destination=b, day=d)
            errors.append(name)
    routes.sort(key=lambda r: sum(t["price"] for t in r["legs"]))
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
