#!/usr/bin/env python3
"""Drive the ORIGINAL Easement Yard workbench in headless Chromium.

Performs the real operations required by the handover:
  1. Survey track, one moved station from West -> Survey PNG + Station CSV + run JSON
  2. Survey track, one moved station from East  -> Survey PNG + Station CSV + run JSON
  3. Lane change 2/.19/West: two stations -> Save run (partial, separately);
     reopen that saved file through the Open control; continue to stations 3,4;
     export complete CSV / Run PNG / Survey plate / complete run JSON.
  4. Sweep all 21 legal lane fixtures through the live panel metrics.
  5. Exercise receiver.html: empty = 待补, card a=0 accepted, card a=+.08 rejected,
     clear returns to 待补 without reusing the prior verdict.

All downloads are the app's own exported files (renamed to stable artifact names).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, "/opt/pointwise-env/site-packages")
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = "http://localhost:8000/"
ROOT = Path("/workspace")
HO = ROOT / "handover"
SURVEY_DIR = HO / "survey"
RUN_DIR = HO / "run-lane-2x019-west"
ROUTE_DIR = HO / "route"
REC_DIR = HO / "receiver"
for d in (SURVEY_DIR, RUN_DIR, ROUTE_DIR, REC_DIR, HO / "verify"):
    d.mkdir(parents=True, exist_ok=True)

BIN = "/opt/pointwise-env/browsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
log = {"events": [], "readings": {}}
console_errors = []


def note(msg):
    print(f"[drive] {msg}", flush=True)
    log["events"].append(msg)


def read_panel(page):
    return {
        "station": page.text_content("#station").strip(),
        "arc": page.text_content("#arc").strip(),
        "position": page.text_content("#position").strip(),
        "heading": page.text_content("#heading").strip(),
        "curvature": page.text_content("#curvature").strip(),
        "status": page.text_content("#status").strip(),
        "gate": page.text_content("#gate").strip(),
        "length": page.text_content("#length").strip(),
        "offset": page.text_content("#offset").strip(),
        "peak": page.text_content("#peak").strip(),
        "stepDisabled": page.is_disabled("#step"),
    }


def download_click(page, selector, dest):
    with page.expect_download(timeout=20000) as di:
        page.click(selector)
    dl = di.value
    dl.save_as(str(dest))
    note(f"download {selector} -> {dest.relative_to(ROOT)} ({dest.stat().st_size} bytes, suggested={dl.suggested_filename})")
    return dest


def survey_walk(page, end):
    note(f"--- Survey one-station walk from {end} ---")
    page.goto(BASE)
    page.wait_for_selector("#track")
    page.select_option("#track", "survey")
    page.select_option("#entry", end)
    page.click("#set")
    page.wait_for_function("() => document.getElementById('station').textContent === '0'")
    log["readings"][f"survey-{end}-setout"] = read_panel(page)
    page.click("#step")
    page.wait_for_function("() => document.getElementById('station').textContent === '1'")
    r = read_panel(page)
    log["readings"][f"survey-{end}-station1"] = r
    note(f"survey {end} station1: {json.dumps(r, ensure_ascii=False)}")
    page.screenshot(path=str(SURVEY_DIR / f"survey-{end}-station1-screen.png"), full_page=False)
    download_click(page, "#survey-png", SURVEY_DIR / f"survey-{end}-station1.png")
    download_click(page, "#csv", SURVEY_DIR / f"survey-{end}-station1.csv")
    download_click(page, "#run-png", SURVEY_DIR / f"survey-{end}-station1-run.png")
    download_click(page, "#save", SURVEY_DIR / f"survey-{end}-station1.run.json")


def lane_full_walk(page):
    note("--- Lane 2/.19 west: walk two segments, save separately, reopen, finish ---")
    page.goto(BASE)
    page.wait_for_selector("#track")
    page.select_option("#track", "lane")
    page.wait_for_selector("#segment:not([disabled])")
    page.select_option("#entry", "west")
    page.select_option("#segment", "2")
    page.select_option("#bend", "0.19")
    page.click("#set")
    page.wait_for_function("() => document.getElementById('station').textContent === '0'")
    log["readings"]["lane-2-019-setout"] = read_panel(page)
    note(f"lane setout panel: {json.dumps(log['readings']['lane-2-019-setout'], ensure_ascii=False)}")
    assert log["readings"]["lane-2-019-setout"]["gate"] == "Within gate"

    page.click("#step")
    page.wait_for_function("() => document.getElementById('station').textContent === '1'")
    page.click("#step")
    page.wait_for_function("() => document.getElementById('station').textContent === '2'")
    at2 = read_panel(page)
    log["readings"]["lane-2-019-at-station2"] = at2
    note(f"at two segments: {json.dumps(at2, ensure_ascii=False)}")
    page.screenshot(path=str(RUN_DIR / "evidence-station2-partial.png"))
    partial = RUN_DIR / "lane-2x0.19-west-at-2-segments.run.json"
    download_click(page, "#save", partial)

    # Reopen the partial save through the original Open-run control.
    page.set_input_files("#open", str(partial))
    page.wait_for_function("() => document.getElementById('status').textContent === 'Run opened.'")
    page.wait_for_function("() => document.getElementById('station').textContent === '2'")
    reopened = read_panel(page)
    log["readings"]["lane-2-019-reopened-station2"] = reopened
    note(f"reopened at: {json.dumps(reopened, ensure_ascii=False)}")
    assert reopened["station"] == "2", "reopen must restore exactly station 2"
    page.screenshot(path=str(RUN_DIR / "evidence-reopened-at-station2.png"))

    # Actually continue to the third and fourth real stations.
    page.click("#step")
    page.wait_for_function("() => document.getElementById('station').textContent === '3'")
    log["readings"]["lane-2-019-at-station3"] = read_panel(page)
    note(f"station3: {json.dumps(log['readings']['lane-2-019-at-station3'], ensure_ascii=False)}")
    page.click("#step")
    page.wait_for_function("() => document.getElementById('station').textContent === '4'")
    page.wait_for_function("() => document.getElementById('step').disabled === true")
    done = read_panel(page)
    log["readings"]["lane-2-019-complete"] = done
    note(f"complete: {json.dumps(done, ensure_ascii=False)}")
    assert done["stepDisabled"] is True
    assert done["gate"] == "Within gate"
    page.screenshot(path=str(RUN_DIR / "lane-2x0.19-west-complete-screen.png"))

    download_click(page, "#csv", RUN_DIR / "lane-2x0.19-west-complete.csv")
    download_click(page, "#run-png", RUN_DIR / "lane-2x0.19-west-complete-run.png")
    download_click(page, "#survey-png", RUN_DIR / "lane-2x0.19-west-plate.png")
    complete = RUN_DIR / "lane-2x0.19-west-complete.run.json"
    download_click(page, "#save", complete)
    return partial, complete


def sweep_live_panel(page):
    note("--- Live panel sweep of all 21 legal lane fixtures ---")
    page.goto(BASE)
    page.wait_for_selector("#track")
    page.select_option("#track", "lane")
    page.wait_for_selector("#segment:not([disabled])")
    metrics = []
    for length in ("2", "3", "4"):
        for peak in ("0.05", "0.08", "0.09", "0.18", "0.19", "0.2", "0.21"):
            page.select_option("#entry", "west")
            page.select_option("#segment", length)
            page.select_option("#bend", peak)
            page.click("#set")
            page.wait_for_function("() => document.getElementById('station').textContent === '0'")
            r = read_panel(page)
            metrics.append({"length": int(length), "peak": float(peak),
                            "lengthDisplay": r["length"], "offsetDisplay": r["offset"],
                            "peakRateDisplay": r["peak"], "gate": r["gate"]})
    (ROUTE_DIR / "live-panel-metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False) + "\n")
    note(f"swept {len(metrics)} fixtures -> route/live-panel-metrics.json")


def receiver_page_checks(page):
    note("--- receiver.html empty state and the two required cards ---")
    page.goto(BASE + "receiver.html")
    page.wait_for_selector("#reading")
    page.wait_for_selector('#reading [data-reading-state="pending"]')
    pending_text = page.text_content("#reading")
    assert "待补" in pending_text, "initial receiver reading must show 待补"
    page.screenshot(path=str(REC_DIR / "receiver-empty-daibu.png"))
    ledger = page.text_content("#ledger")
    assert "RX-472-A0" in ledger and "RX-472-AP08" in ledger
    tags = page.locator("#ledger .tag")
    assert tags.nth(0).inner_text() == "接收"
    assert tags.nth(1).inner_text() == "退件"
    note("ledger: A0 接收 / AP08 退件 (live in-page recompute)")

    # Manual submit of card A0 (defaults already v0=1.5 a=0 limit=.5).
    page.click("#card-form button.primary")
    page.wait_for_selector('#reading .verdict-banner.accept')
    body = page.text_content("#reading")
    assert "0.320625" in body and "接收" in body
    page.screenshot(path=str(REC_DIR / "receiver-card-a0-accept.png"))
    note("manual card a=0 -> accept with 0.320625")

    # Switch to empty: must return to 待补, no reused verdict banner.
    page.click("#clear-card")
    page.wait_for_selector('#reading [data-reading-state="pending"]')
    assert page.locator('#reading .verdict-banner.accept, #reading .verdict-banner.reject').count() == 0
    note("clear -> 待补 with no prior verdict banner")

    # Submit the a=+.08 card.
    page.fill("#a", "0.08")
    page.click("#card-form button.primary")
    page.wait_for_selector('#reading .verdict-banner.reject')
    body = page.text_content("#reading")
    assert "0.630065" in body and "退件" in body and "s = 8.000000" in body
    page.screenshot(path=str(REC_DIR / "receiver-card-ap08-reject.png"))
    note("manual card a=+.08 -> reject with tightest 0.630065 at s=8")

    # Clearing again must not keep the reject judgment.
    page.click("#clear-card")
    page.wait_for_selector('#reading [data-reading-state="pending"]')
    assert "待补" in page.text_content("#reading")
    note("second clear -> 待补")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=BIN,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = context.new_page()
        page.on("console", lambda msg: console_errors.append(f"{msg.type}: {msg.text}") if msg.type == "error" else None)
        page.on("pageerror", lambda err: console_errors.append(f"pageerror: {err}"))

        survey_walk(page, "west")
        survey_walk(page, "east")
        lane_full_walk(page)
        sweep_live_panel(page)
        receiver_page_checks(page)

        (HO / "drive-log.json").write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n")
        if console_errors:
            note("CONSOLE ERRORS:\n" + "\n".join(console_errors))
            (HO / "console-errors.log").write_text("\n".join(console_errors) + "\n")
        else:
            note("no console/page errors")
        browser.close()
    note("DRIVE_OK")


if __name__ == "__main__":
    main()
