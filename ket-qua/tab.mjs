import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const id of ['lexical','tiptap']) {
  const page = await browser.newPage();
  await page.goto('https://luan-nguyen-659.github.io/telex-lab/?sim=3', { waitUntil: 'networkidle0' });
  const sel = '[data-panel=' + id + '] [contenteditable]';
  await page.click(sel);
  await page.keyboard.type('mot'); await page.keyboard.press('Enter'); await page.keyboard.type('hai');
  await page.keyboard.press('Tab'); await new Promise(r => setTimeout(r, 200)); const d1 = await page.$eval(sel, e => e.querySelectorAll('li li').length); await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await new Promise(r => setTimeout(r, 200)); const d2 = await page.$eval(sel, e => e.querySelectorAll('li li').length); await page.click('[data-panel=' + id + '] .ind button:nth-child(2)'); await new Promise(r => setTimeout(r, 200)); const d3 = await page.$eval(sel, e => e.querySelectorAll('li li').length); console.log(id, 'nested after Tab', d1, 'after Shift-Tab', d2, 'after button', d3); await new Promise(r => setTimeout(r, 300));
  const h1 = await page.$eval(sel, e => e.innerHTML.replace(/ (class|dir|value|data-[a-z-]+)="[^"]*"/g,''));
  const act = await page.evaluate(() => document.activeElement && (document.activeElement.className || document.activeElement.tagName));
  console.log(id, 'active=', act, '\n', h1.slice(0, 400));
  await page.close();
}
await browser.close();
