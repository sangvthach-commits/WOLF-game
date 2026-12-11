"""
Playwright test for Werewolf Web Game.
Tests: Join -> Lobby -> Start Game -> Role Card -> Voting
"""
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
import asyncio
from playwright.async_api import async_playwright

BASE_URL = "http://localhost:3000"

async def test_werewolf_flow():
    async with async_playwright() as p:
        # Launch 3 browser contexts (simulating 3 players)
        browser = await p.chromium.launch(headless=False, slow_mo=500)
        
        contexts = []
        pages = []
        player_names = ["Alpha", "Beta", "Gamma"]
        
        print("[TEST] Khoi tao 3 nguoi choi...")
        for name in player_names:
            ctx = await browser.new_context(viewport={"width": 390, "height": 844})  # Mobile size
            page = await ctx.new_page()
            contexts.append(ctx)
            pages.append(page)
            await page.goto(BASE_URL)
            await page.wait_for_load_state("networkidle")
        
        # === STEP 1: JOIN GAME ===
        print("[TEST] Dang dang nhap 3 nguoi choi...")
        for i, (page, name) in enumerate(zip(pages, player_names)):
            await page.fill("#username", name)
            await page.click('button:has-text("Bước Vào Làng")')
            await page.wait_for_selector("#screen-lobby.active", timeout=5000)
            print(f"  [OK] {name} da vao phong")
        
        # Verify player list on all clients
        await pages[0].wait_for_selector("#playerCount:has-text('3/15')", timeout=3000)
        print("  [OK] Phong cho hien thi 3/15 nguoi choi")
        
        # === STEP 2: HOST STARTS GAME ===
        print("[TEST] Chu phong (Alpha) bat dau tro choi...")
        await pages[0].click("#btnStartGame")
        
        # Wait for role cards on all clients
        for i, (page, name) in enumerate(zip(pages, player_names)):
            await page.wait_for_selector("#screen-game.active", timeout=5000)
            role_title = await page.locator("#roleTitle").inner_text()
            role_badge = await page.locator("#roleBadge").inner_text()
            print(f"  [CARD] {name} nhan vai: {role_title} ({role_badge})")
            
            # Verify role card animation classes
            card_classes = await page.locator("#roleCard").get_attribute("class")
            print(f"     Card classes: {card_classes}")
        
        # === STEP 3: OPEN VOTING ===
        print("[TEST] Mo bo phieu ban ngay...")
        await pages[0].click("#btnDayVote")
        
        # Wait for voting area on all clients
        for page in pages:
            await page.wait_for_selector("#votingArea:not(.hidden)", timeout=3000)
        
        print("  [OK] Khu vuc bo phieu da hien ra")
        
        # === STEP 4: VOTE ===
        print("[TEST] Thuc hien bo phieu: Alpha->Beta, Beta->Alpha, Gamma->Alpha")
        
        # Alpha votes for Beta
        await pages[0].locator(".vote-btn:has-text('Beta')").first.click()
        
        # Beta votes for Alpha
        await pages[1].locator(".vote-btn:has-text('Alpha')").first.click()
        
        # Gamma votes for Alpha
        await pages[2].locator(".vote-btn:has-text('Alpha')").first.click()
        
        # Wait for result alert on first page
        dialog = await pages[0].wait_for_event("dialog", timeout=5000)
        print(f"  [RESULT] {dialog.message}")
        await dialog.accept()
        
        print("\n[PASS] TEST HOAN TAT - TOAN BO LUONG HOAT DONG CHUAN XAC!")
        
        # Keep browser open for 3 seconds to observe
        await asyncio.sleep(3)
        await browser.close()

if __name__ == "__main__":
    asyncio.run(test_werewolf_flow())