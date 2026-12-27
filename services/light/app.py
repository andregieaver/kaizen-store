"""The light tracer on Modal (D1080). The store posts a room; a graphics card in the EU works out its light in a few minutes and puts the files
in the store's own file store, `done.json` last. Nothing runs, and nothing is paid, between two rooms.

Nobody can have a room traced but the store: a job names where its files go by addresses the store signed (`showroom-light` in its own file
store, each good for one file and for two hours), and the first of them is written to before a graphics card is asked for. So the service holds
no key of the store's, and the store none of the service's. Installed by `.github/workflows/light.yml`."""
import json
import os
import time

import modal

app = modal.App("kaizen-light")

# The only place files are put: the store's own file store.
STORAGE = "https://ybsozesfuxuitoacntfo.supabase.co/storage/v1/object/upload/sign/showroom-light/"
FILES = ("started.json", "room.json", *(f"{group}{part}.webp" for group in ("sky", "sun", "spots", "strips", "halo") for part in ("", "-low")), "done.json", "failed.json")
SAMPLES = 256
MOST_BYTES = 3_000_000

HERE = os.path.dirname(os.path.abspath(__file__))
tracer = (
    modal.Image.debian_slim(python_version="3.13")
    # What Blender asks of the system, though it draws nothing on a screen.
    .apt_install("libx11-6", "libxrender1", "libxfixes3", "libxi6", "libxkbcommon0", "libsm6", "libice6", "libgl1", "libxext6")
    .pip_install("bpy==5.3.1", "numpy==2.5.5", "pillow==13.0.0")
    .add_local_file(os.path.join(HERE, "trace.py"), "/light/trace.py")
    .add_local_file(os.path.join(HERE, "pack.py"), "/light/pack.py")
    .add_local_file(os.path.join(HERE, "sky.hdr"), "/light/sky.hdr")
)
front = modal.Image.debian_slim(python_version="3.13").pip_install("fastapi[standard]==0.168.4")


def put(address, body, kind):
    """One file to an address the store signed. True when it was taken."""
    import urllib.error
    import urllib.request

    ask = urllib.request.Request(address, data=body, method="PUT", headers={"content-type": kind, "cache-control": "max-age=31536000", "x-upsert": "false"})
    try:
        with urllib.request.urlopen(ask, timeout=60) as answer:
            return answer.status == 200
    except urllib.error.HTTPError as error:
        print(f"A file was refused: {error.code}")
        return False


def lit(job, samples):
    """The room's files, by name, and what it took."""
    import sys

    sys.path.insert(0, "/light")
    import numpy as np
    from pack import packed
    from trace import felt, trace

    light, ids, took, where = trace(job, "GPU", samples)
    started = time.time()
    files, off = {"room.json": json.dumps(job["room"], separators=(",", ":")).encode()}, {}
    for group, a in light.items():
        small, full, middle, most = packed(a.astype(np.float32), ids)
        files[f"{group}-low.webp"], files[f"{group}.webp"] = small, full
        off[group] = [round(middle, 4), round(most, 4)]
    took["packing"] = time.time() - started
    return files, {"felt": felt(job["room"], light), "where": where, "samples": samples, "seconds": {k: round(v, 1) for k, v in took.items()}, "off": off, "bytes": sum(len(f) for f in files.values())}


# Where a function runs and the way its jobs are sent there are two settings, and the second can only be given when a function is first made:
# both are in the EU (Dublin is the only way in there is).
EU = {"region": "eu", "routing_region": "eu-west"}


@app.function(image=tracer, gpu=["L4", "A10"], timeout=900, max_containers=8, scaledown_window=20, cpu=4, memory=16384, **EU)
def trace_room(job, to=None, samples=SAMPLES):
    try:
        files, told = lit(job, samples)
    except Exception as error:
        if to:
            put(to["failed.json"], json.dumps({"problem": type(error).__name__}).encode(), "application/json")
        raise
    print(told)
    if not to:
        return files, told
    for name, body in files.items():
        if not put(to[name], body, "application/json" if name.endswith(".json") else "image/webp"):
            raise RuntimeError(f"{name} was not taken")
    put(to["done.json"], json.dumps(told).encode(), "application/json")


def problem_of(job):
    """What is wrong with a job, or None. Numbers and the names of materials are all there is in one."""
    import math

    def numbers(row, least, most):
        return isinstance(row, list) and least <= len(row) <= most and all(isinstance(v, (int, float)) and math.isfinite(v) and abs(v) < 1e5 for v in row)

    room, to = job.get("room"), job.get("to")
    if not isinstance(room, dict) or not isinstance(to, dict):
        return "no room"
    if set(to) != set(FILES) or not all(isinstance(a, str) and a.startswith(STORAGE) and ".." not in a for a in to.values()):
        return "not the store's own addresses"
    if room.get("size") not in (512, 1024, 2048) or not isinstance(room.get("stuffs"), list) or not all(isinstance(s, str) and len(s) < 20 for s in room["stuffs"]):
        return "not a room"
    for name, least, most, count in (("pieces", 16, 20, 12000), ("shut", 9, 9, 400), ("touches", 9, 9, 800), ("spots", 13, 15, 110), ("strips", 13, 13, 600)):
        rows = room.get(name)
        if not isinstance(rows, list) or len(rows) > count or not all(numbers(row, least, most) for row in rows):
            return f"{name} are not as they should be"
    if not all(isinstance(r[0], int) and 0 <= r[0] < len(room["stuffs"]) for r in room["pieces"]):
        return "a piece of nothing"
    # What each stuff throws back and, of a cloth, what it lets through.
    for colours in (job.get("colours"), job.get("through", {})):
        if not isinstance(colours, dict) or not all(c in room["stuffs"] and numbers(v, 3, 3) and all(0 <= p <= 1 for p in v) for c, v in colours.items()):
            return "colours are not as they should be"
    outside = job.get("outside", [])
    if not isinstance(outside, list) or len(outside) > 400 or not all(numbers(row, 12, 12) and all(0 <= p <= 1 for p in row[:3]) for row in outside):
        return "what lies outside is not as it should be"
    mirrors = job.get("mirrors", {})
    if not isinstance(mirrors, dict) or not all(k in ("floor", "ceiling") and numbers(v, 3, 3) and all(0 <= p <= 1 for p in v) for k, v in mirrors.items()):
        return "mirrors are not as they should be"
    coated = job.get("coated", {"mirrors": 0, "stone": 0})
    if not isinstance(coated, dict) or set(coated) != {"mirrors", "stone"} or not numbers(list(coated.values()), 2, 2) or not all(0 <= v <= 1 for v in coated.values()):
        return "the floor's coat is not as it should be"
    baked = job.get("baked", [])
    if not isinstance(baked, list) or len(baked) > 400 or not all(type(i) is int and 0 <= i < len(room["pieces"]) for i in baked):
        return "the passage's walls are not as they should be"
    return None


# A door is held open while its room is traced: a job sent by way of the EU is waited for by whoever sent it.
@app.function(image=front, timeout=1200, max_containers=3, **EU)
@modal.concurrent(max_inputs=20)
@modal.asgi_app(label="kaizen-room-light")
def door():
    from fastapi import FastAPI, Request
    from fastapi.responses import JSONResponse
    from starlette.background import BackgroundTask

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @api.post("/")
    async def ask(request: Request):
        body = b""
        async for part in request.stream():
            body += part
            if len(body) > MOST_BYTES:
                return JSONResponse({"problem": "too large"}, 413)
        try:
            job = json.loads(body)
        except ValueError:
            return JSONResponse({"problem": "not a job"}, 400)
        wrong = problem_of(job) if isinstance(job, dict) else "not a job"
        if wrong:
            return JSONResponse({"problem": wrong}, 400)
        # Only the store can have signed an address this file is taken at, and each is good for one file.
        import asyncio

        if not await asyncio.to_thread(put, job["to"]["started.json"], b"{}", "application/json"):
            return JSONResponse({"problem": "the addresses are not good"}, 403)
        return JSONResponse({"ok": True}, 202, background=BackgroundTask(trace_room.remote.aio, {part: job[part] for part in ("room", "colours", "outside", "through", "mirrors", "coated", "baked") if part in job}, job["to"]))

    return api


@app.local_entrypoint()
def sample(rooms: str, out: str = "light-sample", samples: int = SAMPLES):
    """Traces some rooms ({name: job}, made by `jobs.ts` from a list like `looks.json`) and writes their files here, a folder for each: run after an install, to see that a
    card is found, how long a room takes and what comes out."""
    with open(rooms) as f:
        jobs = json.load(f)
    began, all_told = time.time(), {}
    for name, (files, told) in zip(jobs, trace_room.starmap([(job, None, samples) for job in jobs.values()])):
        os.makedirs(os.path.join(out, name), exist_ok=True)
        for file, body in {**files, "done.json": json.dumps(told).encode()}.items():
            with open(os.path.join(out, name, file), "wb") as f:
                f.write(body)
        all_told[name] = told
    print(json.dumps({"whole": round(time.time() - began, 1), **all_told}, indent=1))
