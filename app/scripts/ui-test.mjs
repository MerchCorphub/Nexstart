import puppeteer from 'puppeteer-core';
const B = process.env.BASE_URL || 'http://localhost:4173'; // run `npm run build && npx vite preview` first
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
const shot = (n) => page.screenshot({ path: `/tmp/shots/${n}.png`, fullPage: false });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const login = async (email) => { await page.goto(B + '/login'); await page.waitForSelector('input[type=email]'); await page.evaluate(() => localStorage.removeItem('nexstart_demo_session')); await page.goto(B + '/login'); await page.type('input[type=email]', email); await page.type('input[type=password]', 'demo1234'); await page.click('form button.btn-primary'); await wait(900); };
const text = () => page.evaluate(() => document.body.innerText);

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(B); await wait(800); await shot('01-landing-mobile');
for (const w of [320, 390, 480]) { await page.setViewport({ width: w, height: 800 }); await page.goto(B); await wait(500); console.log(`landing overflow @${w}:`, await overflow()); }
await page.setViewport({ width: 1366, height: 900 }); await page.goto(B); await wait(700); await shot('02-landing-desktop');

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await login('jordan@demo.nexstart.app'); console.log('jordan url', page.url()); await shot('03-athlete-dashboard');
console.log('dash overflow @390', await overflow());
await page.setViewport({ width: 320, height: 700 }); await wait(300); console.log('dash overflow @320', await overflow());
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
// Open published report
await page.goto(B + '/app/nexfit'); await wait(600);
const caseLink = await page.$$eval('a[href^="/app/nexfit/"]', (as) => as.map((a) => a.getAttribute('href')).filter((h) => !h.endsWith('new')));
console.log('cases', caseLink);
for (const h of caseLink) { await page.goto(B + h); await wait(500); if ((await text()).includes('View report')) { await page.goto(B + h + '/report'); await wait(900); await shot('04-report-mobile'); console.log('report has index:', (await text()).includes('PROGRAM FIT') || (await text()).includes('Compatibility')); break; } }
// New assessment flow: Program Match
await page.goto(B + '/app/nexfit/new'); await wait(600); await shot('05-new-step1');
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Basketball')).click()); await wait(300);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('NexFit Program Match')).click()); await wait(300);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Start questionnaire')).click()); await wait(900);
console.log('new case url', page.url()); await shot('06-questionnaire');
await page.goto(page.url()); await wait(600);
const caseUrl = page.url();
// Fill questionnaire via UI: iterate sections, fill required fields
for (let s = 0; s < 6; s++) {
  await page.evaluate(() => {
    const setVal = (el, v) => { const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
    document.querySelectorAll('[id^=q_]').forEach((el) => { if (el.value) return; if (el.tagName === 'SELECT') setVal(el, el.options[1].value); else if (el.type === 'number') setVal(el, '6'); else setVal(el, 'Test answer'); });
  });
  await wait(200);
  if (s < 5) await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Next').click());
  await wait(200);
}
await wait(1200); console.log('autosave:', (await text()).includes('All changes saved'));
await shot('07-questionnaire-done');
// Film
await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText.includes('Game film')).click()); await wait(300);
const fill = async (sel, v) => { await page.type(sel, v); };
await fill('input[type=url]', 'https://example.com/game');
await page.$eval('input[type=date]', (el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '2026-11-20'); el.dispatchEvent(new Event('input', { bubbles: true })); });
const inputs = await page.$$('form input:not([type]), form input[type=text]');
for (const [i, v] of ['Riverside', '3', 'Point Guard', '22'].entries()) await inputs[i].type(v);
await page.click('form input[type=checkbox]'); await shot('08-film-form');
console.log('invalid fields:', await page.evaluate(() => [...document.querySelectorAll('form :invalid')].map((e) => e.outerHTML.slice(0, 90))));
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Add video')).click()); await wait(900);
await shot('08b-after-add'); console.log('film added:', (await text()).includes('All 1 required'), (await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((a) => a.innerText))));
const tabNow = await page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]').innerText); console.log('tab after add:', tabNow);
await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText.includes('Review')).click()); await wait(300);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Continue to checkout')).click()); await wait(900);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.startsWith('Pay')).click()); await wait(400); await shot('09-checkout');
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Confirm simulated')).click()); await wait(1200);
console.log('after pay:', (await text()).match(/Submitted|Awaiting payment|Draft/)?.[0]); await shot('10-status');
const newCaseId = caseUrl.split('/').pop();

// Minor pending consent
await login('maya@demo.nexstart.app'); console.log('maya url', page.url()); await shot('11-pending-consent');
await page.goto(B + '/app/nexfit/new'); await wait(600); console.log('maya blocked from app:', page.url());

// Analyst 2 cannot access assigned case of analyst 1
await login('analyst2@demo.nexstart.app'); await page.goto(B + '/analyst'); await wait(500); console.log('analyst2 queue empty:', (await text()).includes('No open cases'));

// Admin assigns new case to Ellis
await page.setViewport({ width: 1366, height: 900 });
await login('admin@demo.nexstart.app'); await wait(500); await shot('12-admin-dashboard');
await page.goto(B + '/admin/cases/' + newCaseId); await wait(900);
await page.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.text.includes('Ellis'))); const v = [...s.options].find((o) => o.text.includes('Ellis')).value; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); });
await wait(200);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Assign analyst')).click()); await wait(900);
console.log('assigned:', (await text()).includes('Analyst assigned'));

// Analyst 2 still cannot open it
await login('analyst2@demo.nexstart.app'); await page.goto(B + '/analyst/case/' + newCaseId); await wait(700); console.log('analyst2 blocked:', (await text()).includes('Case not available'));

// Ellis reviews
await login('analyst@demo.nexstart.app'); await page.goto(B + '/analyst/case/' + newCaseId); await wait(900);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Start review')).click()); await wait(900);
await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText === 'Scoring').click()); await wait(300);
await page.evaluate(() => {
  const setVal = (el, v) => { const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  document.querySelectorAll('input[type=number][aria-label$="score"]').forEach((el, i) => setVal(el, String(70 + i * 3)));
});
await wait(200);
await page.evaluate(() => {
  const setVal = (el, v) => { const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  document.querySelectorAll('select').forEach((el) => [...el.options].some((o) => o.value === 'high') && setVal(el, 'high'));
  document.querySelectorAll('textarea[aria-label$="notes"]').forEach((el) => setVal(el, 'Evidence at 12:42'));
});
await wait(300); await shot('13-analyst-scoring');
await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText.includes('Recommendations')).click()); await wait(300);
await page.evaluate(() => {
  const setVal = (el, v) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  [...document.querySelectorAll('label')].find((l) => l.innerText.startsWith('DEVELOP')).querySelector('input').click();
  document.querySelectorAll('textarea').forEach((el) => !el.value && setVal(el, 'Analyst text.'));
});
await wait(300);
const calc = await page.evaluate(() => document.querySelector('aside').innerText.split('\n').slice(0, 4).join(' | '));
console.log('calculator:', calc);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Submit draft report')).click()); await wait(1300);
console.log('submitted:', (await text()).includes('locked for quality review'));

// Admin approves
await login('admin@demo.nexstart.app'); await page.goto(B + '/admin/cases/' + newCaseId); await wait(900);
await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText.includes('Report')).click()); await wait(500);
await shot('14-admin-qa');
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Approve & publish')).click()); await wait(1000);
console.log('published:', (await text()).includes('Report published'));

// Athlete views & downloads PDF
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await login('jordan@demo.nexstart.app');
const client = await page.createCDPSession(); await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/shots' });
await page.goto(B + `/app/nexfit/${newCaseId}/report`); await wait(1200); await shot('15-athlete-report');
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Download PDF')).click()); await wait(2500);
await page.goto(B + '/app/profile'); await wait(700); await shot('16-nexid');
await page.goto(B + '/register'); await page.evaluate(() => localStorage.removeItem('nexstart_demo_session')); await page.goto(B + '/register'); await wait(600); await shot('17-register');
console.log('ERRORS:', errs.length ? errs : 'none');
await browser.close();
