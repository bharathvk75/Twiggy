"""Run against a disposable local DB. Uses Python Playwright with installed Chrome."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path(".runtime")
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.getenv("BROWSER_CHANNEL", "chrome"), headless=True)
    for width in [1366, 390]:
        context = browser.new_context(viewport={"width": width, "height": 850}, locale="en-IN")
        page = context.new_page()
        page.set_default_timeout(7000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:" + str(int(os.getenv("PORT", "3000"))))
        def shot(name):
            page.screenshot(path=out/f"{name}-{width}.png", full_page=True)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
        def ready():
            expect(page.locator("main")).not_to_have_attribute("aria-busy","true")
            expect(page.locator("#notice")).to_be_empty()
        def button(name):
            ready()
            page.get_by_role("button",name=name,exact=True).click()
        try:
            expect(page.locator("#demo")).to_be_visible()
            shot("welcome")
            page.locator("#demo").click()
            expect(page.locator("#dashboard")).to_be_visible()
            ready()
            shot("dashboard")
            page.locator('nav button[data-page="chat"]').click()
            expect(page.locator("#prompts")).to_be_visible()
            ready()
            shot("start")
            page.locator("#prompts").get_by_text("Add D0001").click()
            expect(page.locator("#consent")).to_be_visible()
            expect(page.locator("#messages .message").last.locator("details .trace-chip")).to_have_count(5)
            ready()
            page.fill("#message","make it two")
            page.press("#message","Enter")
            expect(page.locator("#messages")).to_contain_text("686")
            ready()
            shot("preview")
            button("Yes, confirm")
            expect(page.locator("#messages")).to_contain_text("PLACED")
            expect(page.locator("#messages .live-order")).to_contain_text("Live status")
            button("View orders")
            expect(page.locator("#updates")).to_contain_text("Live updates on")
            button("Track order")
            button("Cancel order")
            button("Confirm cancel")
            expect(page.locator("#history")).to_contain_text("Cancelled")
            page.locator('nav button[data-page="explore"]').click()
            ready()
            page.fill('#search [name=query]',"D0001")
            page.press('#search [name=query]',"Enter")
            page.locator('#results .card-cta').first.click()
            ready()
            page.locator('#results .card-cta.lime').first.click()
            ready()
            if width <= 820:
                page.locator("#cart-tab").click()
            elif not page.evaluate("document.querySelector('.desk-body').classList.contains('drawer-open')"):
                page.locator("#cart-drawer-btn").click()
            expect(page.locator("#cart")).to_contain_text("343")
            ready()
            page.locator("#rescue-toggle").click()
            page.fill("#rescue-budget","300")
            page.locator("#find-swaps").click()
            swap = page.locator("#rescue-results .apply-swap").first
            expect(swap).to_be_visible()
            ready()
            shot("rescue")
            swap.click()
            expect(page.locator("#rescue-status")).to_contain_text("Swapped")
            ready()
            page.locator("#preview").click()
            expect(page.locator("#consent")).to_be_visible()
            button("No, stop")
            ready()
            acct = "#account-mobile" if width <= 820 else "#account"
            page.locator(acct).click()
            page.fill('#settings [name=budget]',"400")
            page.locator('#settings [name=budget]').press("Enter")
            expect(page.locator("#profile-modal")).not_to_be_visible()
            ready()
            page.reload()
            expect(page.locator(acct)).to_be_visible()
            ready()
            page.locator(acct).click()
            page.locator("#logout").click()
            expect(page.locator("#demo")).to_be_visible()
            assert not errors, errors
            print(f"{width}px incognito: demo, preview, edit, yes, track, cancel, explore, rescue, re-preview, decline, profile, reload, logout passed")
        except Exception:
            page.screenshot(path=out/"failure.png", full_page=True)
            print("UI errors", errors, page.locator("#notice").inner_text())
            raise
        finally:
            context.close()
    browser.close()
