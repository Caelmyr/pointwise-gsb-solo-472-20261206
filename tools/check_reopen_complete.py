#!/usr/bin/env python3
"""Prove the previously COMPLETED test-run sheet can still be opened and viewed
after the controls have been changed (换档): set a different lane gear in the
original workbench, then Open run the saved 4-move completion file and verify
the restored directed run, controls, finished station and its CSV export."""
import sys
from pathlib import Path

sys.path.insert(0, "/opt/pointwise-env/site-packages")
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = "http://localhost:8000/"
ROOT = Path("/workspace")
RUN_DIR = ROOT / "handover/run-lane-2x019-west"
COMPLETE = RUN_DIR / "lane-2x0.19-west-complete.run.json"
BIN = "/opt/pointwise-env/browsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=BIN,
                                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(BASE)
    page.wait_for_selector("#track")

    # 换档：先改成另一档可装路线（lane 4 / .05）并 Set out，制造“换档后”的当前设置。
    page.select_option("#track", "lane")
    page.wait_for_selector("#segment:not([disabled])")
    page.select_option("#entry", "west")
    page.select_option("#segment", "4")
    page.select_option("#bend", "0.05")
    page.click("#set")
    page.wait_for_function("() => document.getElementById('station').textContent === '0'")
    assert page.text_content("#offset").strip() == "1.59308", page.text_content("#offset")
    print("[reopen] gear switched to lane 4/.05, panel offset =", page.text_content("#offset").strip())

    # Now open the earlier COMPLETED 2/.19 sheet.
    page.set_input_files("#open", str(COMPLETE))
    page.wait_for_function("() => document.getElementById('status').textContent === 'Run opened.'")
    page.wait_for_function("() => document.getElementById('station').textContent === '4'")

    controls = page.evaluate("""() => ({
        track: document.getElementById('track').value,
        entry: document.getElementById('entry').value,
        segment: document.getElementById('segment').value,
        bend: document.getElementById('bend').value,
        station: document.getElementById('station').textContent.trim(),
        arc: document.getElementById('arc').textContent.trim(),
        position: document.getElementById('position').textContent.trim(),
        heading: document.getElementById('heading').textContent.trim(),
        curvature: document.getElementById('curvature').textContent.trim(),
        gate: document.getElementById('gate').textContent.trim(),
        stepDisabled: document.getElementById('step').disabled,
    })""")
    print("[reopen] restored:", controls)
    assert controls["track"] == "lane"
    assert controls["entry"] == "west"
    assert controls["segment"] == "2"
    assert controls["bend"] == "0.19"
    assert controls["station"] == "4"
    assert controls["stepDisabled"] is True
    assert controls["gate"] == "Within gate"
    assert controls["curvature"] == "0.00000"

    page.screenshot(path=str(RUN_DIR / "evidence-reopen-completed-after-gear-change.png"))

    # The reopened completed sheet still exports its real five-station CSV.
    with page.expect_download(timeout=20000) as di:
        page.click("#csv")
    dl = di.value
    out_csv = RUN_DIR / "reopened-complete-stations.csv"
    dl.save_as(str(out_csv))
    text = out_csv.read_text()
    assert text.splitlines()[0].startswith("track,entry,station")
    assert len(text.strip().splitlines()) == 6, "completed sheet must export header + 5 stations"
    assert "lane,west,4,8.000000000,7.780579629,1.496359810,0.000000000,0.000000000,0.095000000," in text
    print("[reopen] reopened CSV rows:", len(text.strip().splitlines()) - 1, "->", out_csv.name)

    assert not errors, errors
    browser.close()
print("REOPEN_OK")
