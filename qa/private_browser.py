"""Local paired test. Build for https://localhost:8443 first. See SECURITY.md."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

site = "http://localhost:3178"
api = "https://localhost:8443/api/v1/critique/stream"
with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    context = browser.new_context(ignore_https_errors=True, service_workers="block")
    blocked, errors, statuses = [], [], []

    def local_only(route):
        if route.request.url.startswith(site + "/") or route.request.url == api:
            return route.continue_()
        blocked.append(route.request.url.split("?")[0])
        route.abort()

    context.route("**/*", local_only)
    p = context.new_page()
    p.set_default_timeout(6000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("response", lambda r: statuses.append(r.status) if r.url == api else None)
    for mode, width in (("plan", 1280), ("idea", 390)):
        p.set_viewport_size({"width": width, "height": 840})
        response = p.goto(site, wait_until="networkidle")
        assert response.headers["x-frame-options"] == "DENY"
        if mode == "idea":
            p.get_by_text("I only have an idea", exact=True).click()
        text = "Synthetic bicycle repair booking tool for local workshops."
        p.locator("textarea").first.fill(text)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        before = len(statuses)
        with p.expect_popup() as info:
            p.get_by_text("Privacy notice ↗", exact=True).click()
        notice = info.value
        notice.get_by_text("Privacy notice", exact=True).wait_for()
        assert "temporary identifier" in notice.inner_text("body")
        notice.close()
        assert len(statuses) == before
        p.get_by_role("button", name="Run critique", exact=True).click()
        p.get_by_text("Critique complete", exact=True).wait_for()
        brief = p.locator("[data-brief]").first
        brief.wait_for()
        assert brief.locator("li > span").first.evaluate("el => el.offsetHeight <= 20 || getComputedStyle(el).whiteSpace === 'nowrap'")
        assert 1 <= brief.locator("li").count() <= 3
        assert brief.evaluate("el => el.nextElementSibling.querySelectorAll('.v-lens-header').length") == 5
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if mode == "idea":
            p.get_by_placeholder("Your answer, in your own words").first.fill("No customers interviewed yet.")
            p.get_by_text("Re-run with my answers", exact=False).first.click()
            p.get_by_text("Refinement complete", exact=True).wait_for()
        with p.expect_download() as info:
            p.get_by_text("Download .md", exact=False).first.click()
        data = Path(info.value.path()).read_text()
        assert "VERIDEX" in data.upper() and "refine_token" not in data
        assert data.index("## Decision brief") < data.index("## Full analysis")
        assert ("Updated lenses only" in data) == (mode == "idea")
        for confirm in (False, True):
            p.once("dialog", lambda d: d.accept() if confirm else d.dismiss())
            p.get_by_text("Clear this review", exact=True).click()
            if not confirm:
                assert p.locator("textarea").first.input_value() == text
        p.get_by_text("Clear this review", exact=True).wait_for(state="hidden")
        assert not p.locator("textarea").first.input_value()
        assert not p.get_by_text("Export critique", exact=True).count()
        assert p.evaluate("localStorage.length + sessionStorage.length") == 0
        print(mode, "passed")
    assert statuses == [200, 200, 200], statuses
    assert not errors and not blocked, (errors, blocked)
    browser.close()
