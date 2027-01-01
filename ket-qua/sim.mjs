import puppeteer from 'puppeteer-core';
const URL = 'https://luan-nguyen-659.github.io/telex-lab/?sim=1';
const TARGET = 'Hôm nay tôi mua cổ phiếu FPT, đường dài thì ổn; nghĩ kỹ rồi hãy quyết định. Người già ở Huế ăn bưởi, phở, chè. Thuở ấy Ưu và Đạt thức khuya';
const HINT = 'Hoomf nay tooi mua coor phieeus FPT, dduwowngf daif thif oonr; nghix kyx roofi hayx quyeets ddinhj. Nguwowif giaf owr Huees awn buwowir, phowr, chef. Thuowr aays Uwu vaf DDatj thuwcs khuya';
const tw = TARGET.split(' '), hw = HINT.split(' ');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const out = {};
for (const id of ['textarea','input','ce','lexical','tiptap','raw']) {
  const page = await browser.newPage();
  await page.goto(URL + '#focus=' + id, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 700));
  const sel = '[data-panel=' + id + '] [data-edit], [data-panel=' + id + '] [contenteditable]';
  await page.click(sel);
  const cdp = await page.createCDPSession();
  for (let i = 0; i < tw.length; i++) {
    const m = tw[i].match(/^(.*?)([,;.]?)$/); const word = m[1], punct = m[2];
    const keys = hw[i].replace(/[,;.]$/, '');
    const plain = word === keys;
    if (plain) { await cdp.send('Input.insertText', { text: word }); }
    else {
      for (let k = 1; k < keys.length; k++) { const s = keys.slice(0, k); await cdp.send('Input.imeSetComposition', { text: s, selectionStart: s.length, selectionEnd: s.length }); }
      await cdp.send('Input.imeSetComposition', { text: word, selectionStart: word.length, selectionEnd: word.length });
      await cdp.send('Input.insertText', { text: word }); // commit
    }
    if (punct) await cdp.send('Input.insertText', { text: punct });
    if (i < tw.length - 1) await cdp.send('Input.insertText', { text: ' ' });
  }
  await new Promise(r => setTimeout(r, 400));
  const rep = JSON.parse(await page.evaluate(() => window.__telexReport()));
  const res = rep.results[id] || {};
  // undo test
  const before = res.len;
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await new Promise(r => setTimeout(r, 300));
  const rep2 = JSON.parse(await page.evaluate(() => window.__telexReport()));
  out[id] = { pass: res.nfcPass, len: res.len, lost: res.lost, extra: res.extra, dup: res.dup, form: res.form, diff: res.diff, text: res.text && res.text.slice(0,80), afterUndoLen: rep2.results[id] && rep2.results[id].len, lenBeforeUndo: before };
  if (id === 'lexical' || id === 'tiptap') {
    await page.keyboard.press('End'); await page.keyboard.press('Enter');
    await cdp.send('Input.imeSetComposition', { text: 'dongf', selectionStart: 5, selectionEnd: 5 });
    await cdp.send('Input.insertText', { text: 'dòng' });
    await page.keyboard.press('Tab'); await new Promise(r => setTimeout(r, 300));
    const rep3 = JSON.parse(await page.evaluate(() => window.__telexReport()));
    out[id].depthAfterTab = rep3.results[id] && rep3.results[id].depth;
    await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await new Promise(r => setTimeout(r, 300));
    const rep4 = JSON.parse(await page.evaluate(() => window.__telexReport()));
    out[id].depthAfterShiftTab = rep4.results[id] && rep4.results[id].depth;
  }
  await page.close();
}
console.log(JSON.stringify(out, null, 1));
console.log(await browser.version());
await browser.close();
