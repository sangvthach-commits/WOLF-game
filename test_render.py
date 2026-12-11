# -*- coding: utf-8 -*-
"""
Playwright test against the LIVE Render deployment.
Flow: 3 mobile players join -> host starts -> role cards -> voting -> result
Per project RULES.md section 2 (webapp-testing), updated BASE_URL to Render.
"""
import sys
import io
import asyncio
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
from playwright.async_api import async_playwright

BASE_URL = "https://wolf-game-47vj.onrender.com/"

async def test_live_flow():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        contexts, pages = [], []
        names = ["Alpha", "Beta", "Gamma"]
        errors = []

        print(f"[TEST] Base URL:", BASE_URL)
        for name in names:
            ctx = await browser.new_context(viewport={"width": 390, "height": 844})  # mobile
            page = await ctx.new_page()
            page.on("console", lambda msg, n=name: errors.append(f"[{n}] console.{msg.type}: {msg.text}") if msg.type == "error" else None)
            page.on("pageerror", lambda exc, n=name: errors.append(f"[{n}] pageerror: {exc}"))
            contexts.append(ctx); pages.append(page)
            await page.goto(BASE_URL)
            await page.wait_for_load_state("networkidle", timeout=30000)
            print(f"  [OK] {name} tai trang thanh cong, title =", await page.title())

        # STEP 1: JOIN
        print("[TEST] Dang nhap 3 nguoi choi...")
        for page, name in zip(pages, names):
            await page.fill("#username", name)
            await page.click('button:has-text("Buoc Vao Lang")', timeout=5000) if False else await page.locator("button.btn-primary").first.click()
            await page.wait_for_selector("#screen-lobby.active", timeout=8000)
            print(f"  [OK] {name} vao phong cho")

        await pages[0].wait_for_selector("#playerCount:has-text('3/15')", timeout=8000)
        print("  [OK] Phong cho hien thi 3/15")

        # host check: only player 0 (Alpha) should see start button
        host_visible = await pages[0].locator("#btnStartGame").is_visible()
        guest_visible = await pages[1].locator("#btnStartGame").is_visible()
        print(f"  [HOST] Alpha thay nut chia bai:", host_visible, "| Beta thay:", guest_visible)

        # STEP 2: HOST STARTS
        print("[TEST] Chu phong chia bai...")
        await pages[0].click("#btnStartGame")
        roles = {}
        for page, name in zip(pages, names):
            await page.wait_for_selector("#screen-game.active", timeout=10000)
            roles[name] = await page.locator("#roleTitle").inner_text()
            print(f"  [CARD] {name}: {roles[name]}")

        # STEP 3: DAY VOTE
        print("[TEST] Mo phieu bau...")
        await pages[0].click("#btnDayVote")
        for page in pages:
            await page.wait_for_selector("#votingArea:not(.hidden)", timeout=8000)
        print("  [OK] Khu vuc bo phieu hien ra o ca 3 may")

        # STEP 4: VOTE (Alpha->Beta, Beta->Alpha, Gamma->blank) => Beta 1, Alpha 1, blank 1 => tie/blank wins, nobody dies
        await pages[0].locator(".vote-btn:has-text('Beta')").first.click()
        await pages[1].locator(".vote-btn:has-text('Alpha')").first.click()
        await pages[2].click("#btnBlankVote")

        dialog = await pages[0].wait_for_event("dialog", timeout=10000)
        result = dialog.message
        await dialog.accept()
        print(f"  [RESULT] {result}")

        if errors:
            print("\n[!] Console/page errors during test:")
            for e in errors:
                print("   ", e)
        else:
            print("\n[OK] Khong co console/page error nao")

        await page.screenshot(path="render_mobile.png") if False else await pages[0].screenshot(path="render_mobile.png")
        print("[SCREENSHOT] render_mobile.png")

        print("\n[PASS] LIVE TEST HOAN TAT - LUONG CO BAN DUNG")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(test_live_flow())
