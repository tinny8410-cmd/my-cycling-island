// 端對端冒煙測試：npm run build && npm run preview（另一個終端機），再執行 npm run test:e2e
// 以真實瀏覽器操作本機模式的完整流程。
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // 使用全域或專案內安裝的 playwright
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.SHOTS ?? 'test-results';
mkdirSync(OUT, { recursive: true });
const errors = [];
async function dismissCelebrations(p) {
  for (let i = 0; i < 20; i++) {
    const b = p.getByRole('button', { name: /太棒了|去看看我的島嶼/ });
    if (!(await b.count())) { await p.waitForTimeout(300); if (!(await b.count())) return; }
    await b.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(400);
  }
}
const step = (m) => console.log('•', m);
const ok = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); };

process.on('unhandledRejection', async (e) => { console.error(e.message.split('\n')[0]); try { await page.screenshot({ path: `${OUT}/FAIL.png`, fullPage: true }); } catch {} process.exit(1); });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/tiles|openfreemap|elevation-tiles|Failed to load resource|fonts\.g|ERR_|AJAXError|net::/i.test(m.text())) errors.push('console: ' + m.text()); });

step('首頁空狀態');
await page.goto(BASE + '/');
await page.getByText('你的島嶼還是一片荒地').waitFor();
await page.screenshot({ path: `${OUT}/01-empty.png` });

step('載入示範資料 → 島嶼成長');
await page.getByText('或先載入示範資料看看').click();
await page.getByText(/已載入 \d+ 筆示範紀錄/).waitFor({ timeout: 20000 });
await page.getByText('島嶼一口氣長大了！').waitFor();
await page.screenshot({ path: `${OUT}/02a-celebration.png` });
await page.getByRole('button', { name: '去看看我的島嶼' }).click();
await page.waitForTimeout(2500);
ok(await page.locator('canvas').count() > 0, '3D canvas rendered');
await page.screenshot({ path: `${OUT}/02-island-3d.png` });
const kmText = await page.locator('text=累積里程').first().locator('..').innerText();
step('  首頁統計：' + kmText.replace(/\n/g, ' '));

step('點擊里程碑 → 地標資訊卡');
await page.getByRole('button', { name: /自行車站/ }).first().click();
await page.getByText('美堤河濱 · 島嶼成長地標').waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/03-landmark-selected.png` });

step('雙北景點分頁 → 景點資訊卡');
await page.getByRole('tab', { name: /雙北景點/ }).click();
await page.getByRole('button', { name: /關渡大橋/ }).click();
await page.getByText('北投區、八里區 · 雙北景點').waitFor();
ok(await page.getByText('景點已解鎖').count() > 0, 'demo data unlocks 關渡大橋');
await page.getByRole('button', { name: /台北101/ }).click();
await page.getByText('解鎖條件：在 信義區 留下一筆騎乘紀錄').waitFor();
await page.getByRole('tab', { name: /島嶼成長/ }).click();

step('點擊島嶼 3D 場景（行政區）');
const box = await page.locator('canvas').first().boundingBox();
await page.getByLabel('回到雙北').click();
await page.waitForTimeout(2500);
await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
await page.waitForTimeout(800);
const panel = (await page.locator('.paper:has(button[aria-label="關閉"]) .font-display').first().innerText().catch(() => '(無)')).trim();
step('  選取面板：' + panel);
ok(/區$/.test(panel.trim()), 'clicking the terrain selects a 雙北 district');

step('看全台灣');
await page.getByLabel('看全台灣').click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/04b-taiwan.png` });
await page.getByLabel('回到雙北').click();
await page.waitForTimeout(1500);

step('拖曳旋轉 + 滾輪縮放');
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2 + 30, { steps: 10 }); await page.mouse.up();
await page.mouse.wheel(0, -400);
await page.waitForTimeout(1000);
await page.screenshot({ path: `${OUT}/04-rotated.png` });

step('2D 替代模式');
await page.getByLabel('切換 2D 地圖').click();
await page.waitForTimeout(600);
await page.locator('svg[aria-label="2D 雙北單車地圖"] path[role=button]').first().waitFor();
ok(await page.locator('svg[aria-label="2D 雙北單車地圖"] path[role=button]').count() === 41, '2D map shows 41 districts');
await page.locator('svg[aria-label="2D 雙北單車地圖"] path[aria-label^="大同區"]').focus();
await page.keyboard.press('Enter');
await page.locator('.paper:has(button[aria-label="關閉"]) .font-display', { hasText: '大同區' }).waitFor();
ok(await page.getByRole('button', { name: /大稻埕碼頭/ }).count() > 0, 'district card lists its spots');
await page.screenshot({ path: `${OUT}/05-island-2d.png` });
await page.getByLabel('切換 3D 島嶼').click();

step('手動新增騎乘（驗證錯誤 → 成功）');
await page.goto(BASE + '/rides/new');
await page.getByRole('button', { name: '儲存紀錄' }).click();
await page.getByText('請輸入騎乘名稱').waitFor();
await page.getByPlaceholder('例如：河濱晨騎、風櫃嘴挑戰').fill('E2E 測試騎乘');
await page.getByPlaceholder('25.4').fill('42.5');
await page.getByPlaceholder('1:30:00').fill('1:45:00');
await page.getByRole('button', { name: /爬坡登山/ }).click();
await page.getByRole('button', { name: /超開心/ }).click();
await page.getByPlaceholder('今天的風、路上的風景、遇到的人…').fill('端對端測試的心得。');
// 照片上傳
const img = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 640, height: 480 } });
writeFileSync(`${OUT}/upload.png`, img);
await page.locator('input[type=file][accept="image/*"]').setInputFiles(`${OUT}/upload.png`);
await page.getByText('待上傳').waitFor();
await page.getByPlaceholder('照片說明…').fill('測試照片');
await page.getByRole('button', { name: '儲存紀錄' }).click();
await page.waitForURL(/\/rides\/[0-9a-f-]+$/);
await page.getByRole('heading', { name: 'E2E 測試騎乘' }).waitFor();
ok(await page.getByText('24.3').count() > 0, 'avg speed auto-computed 42.5/1.75h = 24.3');
ok(await page.locator('img[alt="測試照片"]').count() > 0, 'photo shown');
await page.screenshot({ path: `${OUT}/06-ride-detail.png`, fullPage: true });
const rideUrl = page.url();

step('起訖點自動算距離（模擬地點搜尋與路線服務）');
await page.route(/nominatim\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ name: '淡水老街', display_name: '淡水老街, 淡水區, 新北市, 臺灣', lon: '121.4390', lat: '25.1700' }]) }));
await page.route(/brouter\.de/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { 'track-length': '24816', 'filtered ascend': '12' }, geometry: { type: 'LineString', coordinates: [[121.5083, 25.0563, 5], [121.5115, 25.075, 5], [121.483, 25.105, 4], [121.4655, 25.117, 4], [121.439, 25.17, 6]] } }] }) }));
await page.route(/routing\.openstreetmap\.de/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 'Ok', routes: [{ distance: 21480, geometry: { coordinates: [[121.5083, 25.0563], [121.4800, 25.0900], [121.4587, 25.1175], [121.4390, 25.1700]] } }] }) }));
await page.goto(BASE + '/rides/new');
await page.getByLabel('起點', { exact: true }).fill('大稻埕');
await page.getByLabel('搜尋起點').click();
await page.getByRole('option', { name: /大稻埕碼頭/ }).click();
await page.getByLabel('終點', { exact: true }).fill('淡水老街');
await page.getByLabel('搜尋終點').click();
await page.getByRole('option', { name: /淡水老街/ }).first().click();
await page.getByRole('button', { name: '🧭 自動計算距離' }).click();
await page.getByText(/河濱優先路線約 24\.8 km/).waitFor();
ok(await page.getByPlaceholder('25.4').inputValue() === '24.8', 'riverside distance auto-filled');
ok(await page.locator('[data-field="elev"] input').inputValue() === '12', 'ascent auto-filled');
await page.getByLabel('🌊 河濱優先').uncheck();
ok(await page.getByText(/路線約/).count() === 0, 'toggle clears result');
await page.getByRole('button', { name: '🧭 自動計算距離' }).click();
await page.getByText(/自行車路線約 21\.5 km/).waitFor();
ok(await page.getByPlaceholder('25.4').inputValue() === '21.5', 'distance auto-filled');
await page.getByLabel('🌊 河濱優先').check();
ok(await page.getByRole('button', { name: '大同區 ✕' }).count() === 1, 'areas auto-filled');
await page.getByLabel('原路來回').check();
ok(await page.getByText(/自行車路線約/).count() === 0, 'changing stops clears old result');
await page.screenshot({ path: `${OUT}/06b-route-planner.png`, fullPage: true });
await page.unroute(/nominatim\.openstreetmap\.org/);
await page.unroute(/routing\.openstreetmap\.de/);
await page.unroute(/brouter\.de/);
await page.goto(rideUrl);

step('編輯紀錄');
await dismissCelebrations(page);
await page.getByRole('link', { name: /編輯/ }).click();
await page.getByText('測試照片').or(page.locator('input[value="測試照片"]')).first().waitFor();
await page.getByPlaceholder('例如：河濱晨騎、風櫃嘴挑戰').fill('E2E 測試騎乘（已編輯）');
await page.getByRole('button', { name: '儲存變更' }).click();
await page.getByRole('heading', { name: 'E2E 測試騎乘（已編輯）' }).waitFor();

step('分享：公開確認 → 連結 → 公開頁');
await page.getByRole('button', { name: /分享/ }).first().click();
await page.getByRole('button', { name: '公開分享' }).click();
await page.getByText('確定要公開這筆紀錄？').waitFor();
await page.getByRole('dialog').last().getByRole('button', { name: '公開分享' }).click();
await page.getByText('🌍 公開中').waitFor();
const shareLink = await page.locator('input[readonly]').inputValue();
ok(/\/share\/[A-Za-z0-9_-]{20,}$/.test(shareLink), 'share token url ' + shareLink);
const dl = page.waitForEvent('download');
await page.getByRole('button', { name: /匯出分享圖片/ }).click();
const d = await dl; await d.saveAs(`${OUT}/07-share-card.png`);
await page.keyboard.press('Escape');
const pub = await ctx.newPage();
await pub.goto(shareLink);
await pub.getByRole('heading', { name: 'E2E 測試騎乘（已編輯）' }).waitFor();
ok(!(await pub.content()).includes('端對端測試的心得'), 'reflection hidden by default');
await pub.screenshot({ path: `${OUT}/08-share-page.png`, fullPage: true });
await pub.goto(BASE + '/share/not-a-real-token-123456');
await pub.getByText('這段旅程沒有公開').waitFor();
await pub.close();

step('GPX 匯入：重複偵測');
await page.goto(BASE + '/rides/import');
await page.locator('input[type=file]').setInputFiles('public/samples/climb-fengguizui.gpx');
await page.getByText('這個 GPX 已經匯入過了').waitFor();
ok(await page.getByRole('button', { name: /下一步/ }).isDisabled(), 'next disabled for exact duplicate');

step('GPX 匯入：新檔案 → 預覽 → 儲存');
const shifted = readFileSync('public/samples/riverside-dadaocheng-guandu.gpx', 'utf8').replace(/2026-11-22T/g, '2026-10-04T').replace('大稻埕 → 關渡 河濱晨騎（示範）</name></metadata>', 'E2E GPX 新路線</name></metadata>');
writeFileSync(`${OUT}/new.gpx`, shifted);
await page.getByRole('button', { name: /換一個檔案/ }).click();
await page.locator('input[type=file]').setInputFiles(`${OUT}/new.gpx`);
await page.getByText('📄 new.gpx').waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/09-gpx-preview.png`, fullPage: true });
await page.getByRole('button', { name: /下一步/ }).click();
ok((await page.getByPlaceholder('25.4').inputValue()) !== '', 'distance prefilled');
await page.getByRole('button', { name: '確認並儲存' }).click();
await page.waitForURL(/\/rides\/[0-9a-f-]+$/);
await page.getByText('GPS 路線').first().waitFor();

step('壞掉的 GPX');
await page.goto(BASE + '/rides/import');
writeFileSync(`${OUT}/bad.gpx`, '<gpx><trk>');
await dismissCelebrations(page);
await page.locator('input[type=file]').setInputFiles(`${OUT}/bad.gpx`, { timeout: 8000 }).catch(async (e) => { await page.screenshot({ path: `${OUT}/FAIL.png` }); console.log(await page.locator('input[type=file]').count()); throw e; });
await page.getByText(/格式損毀/).waitFor();

for (const [path, text, shot] of [['/rides', '騎乘紀錄', '10-rides'], ['/journal', '騎乘日記', '11-journal'], ['/routes', '騎乘路線', '12-routes'], ['/stats', '數據統計', '13-stats'], ['/achievements', '成就收藏', '14-achievements'], ['/settings', '個人設定', '15-settings']]) {
  step('頁面：' + text);
  await page.goto(BASE + path);
  await page.getByRole('heading', { name: text }).waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${shot}.png`, fullPage: true });
}
await page.goto(BASE + '/journal');
await page.getByRole('tab', { name: /月曆/ }).click();
await page.screenshot({ path: `${OUT}/11b-calendar.png` });

step('門檻設定 → 島嶼即時改變');
await page.goto(BASE + '/settings');
await page.getByLabel('燈塔 門檻').fill('100');
await page.getByRole('button', { name: '儲存設定' }).click();
await page.getByText('設定已儲存', { exact: true }).waitFor();
await page.goto(BASE + '/');
await page.getByText('解鎖：燈塔').waitFor();
await page.screenshot({ path: `${OUT}/15b-lighthouse-unlock.png` });
await dismissCelebrations(page);
await page.getByRole('button', { name: /燈塔/ }).first().click();
await page.getByText('富貴角 · 島嶼成長地標').waitFor();
ok(await page.locator('.paper', { hasText: '富貴角 · 島嶼成長地標' }).getByText('解鎖', { exact: false }).count() > 0, 'lighthouse unlocked');

step('備份匯出');
await page.goto(BASE + '/settings');
const bk = page.waitForEvent('download');
await page.getByRole('button', { name: /匯出備份/ }).click();
const bf = await bk; await bf.saveAs(`${OUT}/backup.json`);
const backup = JSON.parse(readFileSync(`${OUT}/backup.json`, 'utf8'));
ok(backup.rides.length >= 14 && backup.photos.length >= 1, 'backup content');

step('刪除紀錄（確認對話框）');
await page.goto(rideUrl);
await dismissCelebrations(page);
await page.getByRole('button', { name: /刪除/ }).click();
await page.getByText('刪除這筆騎乘紀錄？').waitFor();
await page.getByRole('button', { name: '永久刪除' }).click();
await page.waitForURL(/\/rides$/);
await page.goto(rideUrl);
await page.getByText('找不到這筆紀錄').waitFor();

step('還原備份（取代）→ 紀錄回來');
await page.goto(BASE + '/settings');
await page.locator('input[type=file][accept="application/json,.json"]').setInputFiles(`${OUT}/backup.json`);
await page.getByRole('button', { name: '取代目前資料' }).click();
await page.getByText(/已還原/).waitFor({ timeout: 20000 });
await page.goto(rideUrl);
await page.getByRole('heading', { name: 'E2E 測試騎乘（已編輯）' }).waitFor();

step('手機版');
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await m.newPage();
mp.on('pageerror', (e) => errors.push('mobile pageerror: ' + e.message));
await mp.goto(BASE + '/');
await mp.getByText('你的島嶼還是一片荒地').waitFor(); // 新 context = 新的 IndexedDB
await mp.getByText('或先載入示範資料看看').click();
await mp.getByText(/已載入/).waitFor({ timeout: 20000 });
await mp.getByRole('button', { name: '去看看我的島嶼' }).click();
await mp.waitForTimeout(2500);
await mp.screenshot({ path: `${OUT}/16-mobile-home.png` });
await mp.getByRole('button', { name: '更多' }).click();
await mp.screenshot({ path: `${OUT}/17-mobile-more.png` });
await mp.goto(BASE + '/rides');
await mp.waitForTimeout(800);
await mp.screenshot({ path: `${OUT}/18-mobile-rides.png` });
await mp.goto(BASE + '/rides/new');
await mp.screenshot({ path: `${OUT}/19-mobile-new.png` });

await browser.close();
if (errors.length) { console.log('\nConsole/page errors:\n' + errors.join('\n')); process.exit(1); }
console.log('\n✅ E2E smoke test passed');
