from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    pg = browser.new_page()
    pg.goto('http://localhost:3000')
    pg.wait_for_load_state('networkidle')
    time.sleep(1)
    # Wait for avatar buttons
    pg.locator('#avatarGrid button').first.click()
    pg.fill('#username', 'Tester')
    pg.click('button:has-text("Bước Vào Làng")')
    time.sleep(2)
    # Start game as host
    pg.click('#btnStartGame')
    time.sleep(2)
    btns = pg.locator('button:has-text("Bỏ qua đêm")').all()
    print(f'Skip night buttons found: {len(btns)}')
    for b in btns:
        print(f'  - "{b.text_content()}"')
    pg.screenshot(path='test-results/skip_night.png', full_page=True)
    browser.close()
