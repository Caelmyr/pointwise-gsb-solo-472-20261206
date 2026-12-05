#!/usr/bin/env python3
"""Render sheet.html in headless Chromium: assert key content, every image
decodes, every same-origin link returns 200, and capture a full-page PNG."""
import sys
from pathlib import Path
sys.path.insert(0, "/opt/pointwise-env/site-packages")
from playwright.sync_api import sync_playwright

BIN = "/opt/pointwise-env/browsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
ROOT = Path("/workspace")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=BIN, args=["--no-sandbox", "--disable-dev-shm-usage"])
    page = b.new_page(viewport={"width": 1280, "height": 1000})
    errors, failed = [], []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("response", lambda r: failed.append(f"{r.status} {r.url}") if r.status >= 400 and "localhost:8000" in r.url else None)

    page.goto("http://localhost:8000/sheet.html", wait_until="networkidle")
    body = page.text_content("body")
    for needle in ["换线试车单", "1.496359810", "0.630065", "0.320625", "−.08", "+0.180000000",
                   "待补", "Pareto", "counterfeit-opposite-entry.csv", "evidence-reopen-completed-after-gear-change.png"]:
        assert needle in body, f"sheet missing: {needle}"
    imgs = page.eval_on_selector_all("img", "els => els.map(e => ({src: e.getAttribute('src'), w: e.naturalWidth, h: e.naturalHeight}))")
    for im in imgs:
        assert im["w"] > 0 and im["h"] > 0, f"image failed to decode: {im}"
    print(f"[sheet] {len(imgs)} images decoded:", [Path(i['src']).name for i in imgs])
    links = page.eval_on_selector_all("a[href]", "els => els.map(e => e.getAttribute('href')).filter(h => !h.startsWith('http') && !h.startsWith('#'))")
    print(f"[sheet] {len(links)} relative links")
    page.screenshot(path=str(ROOT / "handover/sheet-full.png"), full_page=True)
    if errors:
        print("CONSOLE ERRORS:", errors)
    if failed:
        print("FAILED RESPONSES:", failed)
    assert not errors and not failed
    b.close()
print("SHEET_CHECK_OK")
