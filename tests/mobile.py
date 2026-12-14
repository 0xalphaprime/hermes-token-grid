"""Run with Playwright Chromium and WebKit installed: python tests/mobile.py [demo URL]."""

import os
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1] if len(sys.argv) > 1 else (Path(__file__).resolve().parents[1] / 'docs/index.html').as_uri()


def check(engine, width):
    browser = engine.launch(executable_path=os.getenv(engine.name.upper() + '_BIN'))
    page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(URL, timeout=30000)
    root = page.locator('main:visible')
    stage = root.locator('#stage')
    track = root.locator('.track')
    play = root.locator('[data-key=play]')
    play.tap()
    page.wait_for_timeout(450)
    start = int(track.input_value())
    if engine.name == 'chromium':
        # A vertical finger drag starting inside the moving skyline.
        session = page.context.new_cdp_session(page)
        top = stage.bounding_box()['y']
        for i in range(19):
            session.send('Input.dispatchTouchEvent', {
                'type': 'touchMove' if i else 'touchStart',
                'touchPoints': [{'x': width // 2, 'y': top + 265 - 23 * i}],
            })
            page.wait_for_timeout(22)
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_timeout(280)
        assert page.evaluate('scrollY') > 240
    # Mobile WebKit does not expose swipe injection. Check the actual redraw bug:
    # moving down while playing must stick across frames, not snap back to zero.
    root.locator('#moments').evaluate("el => el.scrollIntoView({block: 'start'})")
    page.wait_for_timeout(80)
    y = page.evaluate('scrollY')
    assert y > 250, y
    page.wait_for_timeout(620)
    after = page.evaluate('scrollY')
    assert abs(after - y) < 50, (engine.name, width, y, after)
    assert int(track.input_value()) > start and 'Pause' in play.text_content()
    for selector in ['#history summary', '#eras .river']:
        box = root.locator(selector).bounding_box()
        assert 0 < box['y'] + box['height'] / 2 < 844, (selector, box)
    root.locator('#history summary').tap()
    page.wait_for_timeout(280)
    assert root.locator('.pin-list').is_visible() and 'Pause' in play.text_content()
    assert page.evaluate('scrollY') > 250
    page.reload(timeout=30000)
    stage.locator('[data-city]').first.wait_for()
    page.wait_for_function("document.querySelector('#city').shadowRoot.querySelector('main').classList.contains('compact')")
    assert stage.locator('[data-city]').count() == 6
    assert stage.evaluate('e => e.scrollWidth <= e.clientWidth')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    root.get_by_role('button', name='By Model', exact=True).tap()
    more = root.locator('#tower-nav')
    assert more.is_visible() and 'Swipe' in more.inner_text()
    next_button = more.get_by_role('button', name='Next towers')
    if engine.name == 'chromium':
        box = stage.bounding_box()
        for i in range(15):
            session.send('Input.dispatchTouchEvent', {
                'type': 'touchMove' if i else 'touchStart',
                'touchPoints': [{'x': width - 50 - 13 * i, 'y': box['y'] + 180}],
            })
            page.wait_for_timeout(22)
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        page.wait_for_timeout(350)
        assert stage.evaluate('e => e.scrollLeft > 100')
    for _ in range(20):
        if next_button.is_disabled():
            break
        next_button.tap()
        page.wait_for_timeout(100)
    assert stage.evaluate('e => e.scrollLeft > 0 && e.scrollLeft + e.clientWidth >= e.scrollWidth - 1')
    more.get_by_role('button', name='Previous towers').tap()
    expect(next_button).to_be_enabled()
    root.get_by_role('button', name='By Lab', exact=True).tap()
    assert not more.is_visible() and stage.evaluate('e => e.scrollLeft === 0')
    assert not errors, errors
    print(engine.name, width, 'scroll', y, '→', after, 'PASS playback, milestones, eras, labs, model navigation')
    browser.close()


with sync_playwright() as pw:
    for engine in [pw.webkit, pw.chromium]:
        for width in [390, 320, 430]:
            check(engine, width)
