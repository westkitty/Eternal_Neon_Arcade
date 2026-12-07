import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({headless: true});
const url = process.env.ARCADE_SMOKE_URL || 'http://127.0.0.1:4173/';
const inside = async (locator, viewport, label) => {
  const box = await locator.boundingBox();
  assert(box && box.width > 0 && box.height > 0, label + ' missing');
  assert(box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, label + ' outside viewport ' + JSON.stringify(box));
  return box;
};

try {
  for (const viewport of [{width:390,height:844}, {width:853,height:384}]) {
    const context = await browser.newContext({viewport, isMobile:true, hasTouch:true, deviceScaleFactor:2.75});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Start New Arcade'}).tap();
    await page.getByRole('button',{name:'Pause simulation'}).tap();
    await page.getByRole('button',{name:'Dismiss guide'}).tap();
    const nav = page.getByRole('navigation',{name:'Arcade management menu'});
    assert.equal(await nav.getByRole('button').count(), 11);
    for (const item of await nav.getByRole('button').all()) await inside(item, viewport, 'dock action');
    const floor = page.getByTestId('arcade-floor');
    const floorBox = await inside(floor, viewport, 'floor');
    await page.waitForTimeout(180);
    assert(await floor.evaluate(c => c.width / c.clientWidth <= 1.51), 'mobile DPR budget');
    await nav.getByRole('button',{name:'Build',exact:true}).tap();
    await page.getByTestId('build-drawer').getByRole('button',{name:/Pixel Chomp/}).tap();
    assert.equal(await page.getByTestId('build-drawer').count(),0,'catalog closes for placement');
    const confirm = page.getByTestId('confirm-placement');
    assert(await confirm.isDisabled(),'confirmation initially disabled');
    const before = await page.locator('.arcade-hud-left').innerText();
    const zoom = Math.max(.55,Math.min(1.05,floorBox.width/680,floorBox.height/540));
    const tile = {x:8.5,y:12.5};
    const px = floorBox.width/2+(tile.x-tile.y)*28*zoom;
    const py = floorBox.height*.5+((tile.x+tile.y)*14-336)*zoom;
    await floor.tap({position:{x:px,y:py}});
    assert.equal(await page.locator('.arcade-hud-left').innerText(),before,'preview spent cash');
    assert(await confirm.isEnabled(),'valid tile confirmation enabled');
    await confirm.tap();
    assert.notEqual(await page.locator('.arcade-hud-left').innerText(),before,'placement did not update cash');
    await page.getByRole('button',{name:'Done',exact:true}).tap();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('eternal_arcade_autosave_v1')));
    assert.equal(saved.facilities.length,4,'single confirmed purchase saved');
    const clockwise = page.getByRole('button',{name:'Rotate view clockwise'});
    const counter = page.getByRole('button',{name:'Rotate view counterclockwise'});
    for(const direction of ['E','S','W','N']){
      await clockwise.tap();
      assert.equal(await floor.getAttribute('data-heading'),direction,'cardinal camera cycle');
    }
    await counter.tap();
    assert.equal(await floor.getAttribute('data-heading'),'W');
    await clockwise.tap();
    await clockwise.tap();
    assert.equal(await floor.getAttribute('data-heading'),'E');
    await nav.getByRole('button',{name:'Build',exact:true}).tap();
    await page.getByTestId('build-drawer').getByRole('button',{name:/Popcorn Cart/}).tap();
    // The world tile (10,12) projects into view tile (11,10) at heading E.
    const viewTile={x:11.5,y:10.5};
    await floor.tap({position:{x:floorBox.width/2+(viewTile.x-viewTile.y)*28*zoom,
      y:floorBox.height*.5+((viewTile.x+viewTile.y)*14-336)*zoom}});
    assert(await confirm.isEnabled(),'rotated popcorn placement is valid');
    await confirm.tap();
    await page.getByRole('button',{name:'Done',exact:true}).tap();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    const rotatedSave=await page.evaluate(() => JSON.parse(localStorage.getItem('eternal_arcade_autosave_v1')));
    const popcorn=rotatedSave.facilities.find(f=>f.defId==='popcorn_cart');
    assert.equal(rotatedSave.facilities.length,5,'rotated build count');
    assert(popcorn && popcorn.x===10 && popcorn.y===12,'rotation preserves authoritative world position');
    await counter.tap();
    assert.equal(await floor.getAttribute('data-heading'),'N');
    // Exercise a shooter and rhythm game with the real touch controls.
    for (const query of ['Star Vanguard','Beat Pulse']) {
      await nav.getByRole('button',{name:'47 Games',exact:true}).tap();
      await page.getByPlaceholder('Filter 47 games...').fill(query);
      await page.getByTestId('management-panel').getByRole('button',{name:'Play',exact:true}).first().tap();
      const canvas = page.getByTestId('minigame-canvas');
      const box = await inside(canvas,viewport,query+' canvas');
      assert(Math.abs(box.width/box.height-4/3)<.04,'canvas aspect ratio '+JSON.stringify(box));
      const controls = page.getByTestId('minigame-controls');
      await inside(controls,viewport,query+' controls');
      for (const button of await controls.getByRole('button').all()) {
        const b = await inside(button,viewport,query+' control');
        assert(b.height>=43, 'touch target too short');
      }
      await controls.getByRole('button').first().tap();
      await page.getByRole('button',{name:'Restart',exact:true}).tap();
      await page.getByRole('button',{name:'Exit',exact:true}).tap();
      assert.equal(await page.getByTestId('minigame-shell').count(),0,'exit restores floor');
    }
    // The five-tap shortcut is separate from the ordinary library.
    const sparkle=nav.getByTestId('cabinet-sparkle');
    for(let n=0;n<4;n++)await sparkle.tap();
    assert.equal(await page.getByTestId('dev-menu').count(),0);
    await sparkle.tap();
    const dev=page.getByTestId('dev-menu');
    await dev.waitFor();
    assert.equal(await dev.getByTestId('dev-cabinet').count(),47);
    await page.getByRole('textbox',{name:'Search test cabinets'}).fill('Meteor Salvage');
    assert.equal(await dev.getByTestId('dev-cabinet').count(),1);
    // Locked tier-2 cabinet launches at tier zero without changing cash or purchases.
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
    const devBefore=await page.evaluate(()=>localStorage.getItem('eternal_arcade_autosave_v1'));
    await dev.getByRole('button',{name:'Test Meteor Salvage'}).tap();
    await page.getByTestId('test-mode-indicator').waitFor();
    const importedCanvas=page.getByTestId('minigame-canvas');
    await inside(importedCanvas,viewport,'imported game canvas');
    await page.getByRole('button',{name:'Thrust',exact:true}).tap();
    await page.getByRole('button',{name:'Restart',exact:true}).tap();
    await page.getByRole('button',{name:'Exit',exact:true}).tap();
    await page.getByTestId('dev-menu').waitFor();
    await page.getByRole('button',{name:'Close development menu'}).tap();
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
    assert.equal(await page.evaluate(()=>localStorage.getItem('eternal_arcade_autosave_v1')),devBefore,'dev test changed paused campaign');
    console.log('PASS five-tap mobile development menu and locked cabinet launch');
    await page.reload();
    await page.getByRole('button',{name:'Continue Saved Arcade'}).tap();
    assert.equal(await floor.count(),1);
    assert.deepEqual(errors,[],'uncaught page errors');
    console.log('PASS phone '+viewport.width+'x'+viewport.height+' — dock, DPR, confirmed purchase, save, game launches, touch controls, restart, exit and resume');
    await context.close();
  }
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  await page.goto(url);
  // Original title-screen sparkle also opens the development menu with no campaign.
  const titleSparkle=page.getByTestId('cabinet-sparkle');
  const titleBefore=await page.evaluate(()=>localStorage.getItem('eternal_arcade_autosave_v1'));
  for(let n=0;n<4;n++)await titleSparkle.click();
  assert.equal(await page.getByTestId('dev-menu').count(),0);
  await titleSparkle.click();
  const dev=page.getByTestId('dev-menu');
  await dev.waitFor();
  assert.equal(await dev.getByTestId('dev-cabinet').count(),47);
  await dev.getByRole('button',{name:'Run all cabinet smoke tests'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="dev-test-summary"]')?.textContent?.startsWith('47/47'),null,{timeout:45000});
  const summary=await page.getByTestId('dev-test-summary').innerText();
  console.log('CABINET PROBE '+summary);
  if(!summary.includes('47 passed · 0 failed'))console.log(await dev.innerText());
  assert(summary.includes('47 passed · 0 failed'),summary);
  await dev.getByRole('button',{name:'Test Neon Viper',exact:true}).click();
  await page.getByTestId('test-mode-indicator').waitFor();
  await page.getByText('GAME OVER',{exact:true}).waitFor({timeout:10000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('eternal_arcade_autosave_v1')),titleBefore,'title test saved campaign data');
  await page.getByRole('button',{name:'Exit',exact:true}).first().click();
  await dev.waitFor();
  await page.getByRole('button',{name:'Close development menu'}).click();
  console.log('PASS title five-tap menu, complete 47-engine smoke suite, isolated game-over and return');
  await page.getByRole('button',{name:'Start New Arcade'}).click();
  if(await page.evaluate(()=>document.fullscreenEnabled)){
    await page.getByRole('button',{name:'Enter fullscreen',exact:true}).click();
    await page.waitForFunction(()=>Boolean(document.fullscreenElement));
    await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
    await page.waitForFunction(()=>!document.fullscreenElement);
    console.log('PASS native fullscreen round trip');
  } else {
    console.log('SKIP native fullscreen: browser does not expose the API');
  }
  await page.keyboard.press('e');
  assert.equal(await page.getByTestId('arcade-floor').getAttribute('data-heading'),'E');
  await page.keyboard.press('q');
  assert.equal(await page.getByTestId('arcade-floor').getAttribute('data-heading'),'N');
  await page.getByRole('button',{name:'Build',exact:true}).click();
  await page.getByTestId('build-drawer').getByRole('button',{name:/Pixel Chomp/}).click();
  assert.equal(await page.getByTestId('build-drawer').count(),1,'desktop build drawer unexpectedly closed');
  console.log('PASS desktop build flow retained');
  await page.close();
} finally {
  await browser.close();
}
