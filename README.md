# 🏝️ My Cycling Island｜個人單車島嶼日記

> 每一次出發，都是一段新的探索。

把每一次騎乘變成一座會長大的 3D 低多邊形微縮島嶼。同時是**旅行手帳**（日記、照片、心情）、**運動紀錄**（GPX、統計、地圖），也是**個人收藏空間**（成就徽章、島嶼地標）。

---

## 1. 快速開始（本機模式，免任何帳號）

```bash
npm install
npm run dev          # http://localhost:5173
```

沒有設定 Supabase 時，網站以 **本機模式** 運作：所有資料（紀錄、GPS 路線、照片）存在瀏覽器的 IndexedDB，不會上傳到任何地方。首頁可一鍵「載入示範資料」（標記為示範，可在設定頁一鍵刪除）。

其他指令：

| 指令 | 說明 |
|---|---|
| `npm run build` | 型別檢查 + 正式版打包（輸出 `dist/`） |
| `npm run preview` | 預覽正式版（http://localhost:4173） |
| `npm test` | 單元測試（GPX 解析、隱私裁切、統計、成就、島嶼成長） |
| `npm run typecheck` | 型別檢查（含測試檔） |
| `npm run test:e2e` | 端對端測試：先 `npm run build && npm run preview`，再執行（需要 Playwright + Chromium） |

## 2. 雲端模式（Supabase：登入、跨裝置同步、公開分享）

1. 到 [supabase.com](https://supabase.com) 建立專案。
2. **SQL Editor** → 貼上並執行 `supabase/migrations/20261211000000_init.sql`
   （或使用 Supabase CLI：`supabase link` 後 `supabase db push`）。
   這會建立 7 張資料表、RLS 權限、公開分享函式 `get_shared_ride()`、照片 Storage bucket 與其權限。
3. **Authentication → URL Configuration**：Site URL 填你的網址（開發時 `http://localhost:5173`），並把正式網址加入 Redirect URLs。
4. 複製 `.env.example` 為 `.env.local`，填入 **Project Settings → API** 的值：
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. 重新 `npm run dev`，會出現登入頁（Email + 密碼，或 Email 登入連結）。

> 從本機模式搬到雲端：在本機模式「設定 → 匯出備份」，登入雲端後「從備份還原」。

### 資料表

| 資料表 | 內容 |
|---|---|
| `profiles` | 顯示名稱、設定（里程碑門檻、渲染模式、隱私預設…） |
| `rides` | 騎乘紀錄（基本資料、運動數據、日記內容） |
| `ride_routes` | GPS 軌跡點、簡化預覽、指紋（防重複，`unique(user_id, fingerprint)`）、可選的原始 GPX |
| `ride_photos` | 照片中繼資料（檔案在 Storage `ride-photos/{user_id}/{ride_id}/…`） |
| `achievements` | 成就解鎖日期與「是否已看過動畫」 |
| `island_progress` | 島嶼地標解鎖日期與是否已看過 |
| `share_settings` | 分享代碼、是否公開、隱私半徑、公開內容選項、已裁切的公開路線 |

### 權限與隱私設計

- 所有表格都啟用 **RLS**：`user_id = auth.uid()` 才能讀寫，沒有任何讓匿名使用者讀資料表的 policy。
- 公開頁只能呼叫 `get_shared_ride(token)`（`security definer`）：只回傳**該筆、`is_public = true`** 的白名單欄位。
  **永不公開**：帳號／Email、備註、心情、心率、其他紀錄、完整原始軌跡。心得、照片、路線由使用者逐項決定。
- 公開路線是在分享當下，依「隱藏起終點半徑」裁切後另存的版本（預設 300 m，可選 0/200/500/1000 m）。
- 分享代碼為 18 bytes 隨機值，可隨時重新產生讓舊連結失效。所有紀錄預設私人，公開前會跳出確認視窗。
- 照片上傳前在瀏覽器壓縮並**移除 EXIF（含拍攝 GPS 位置）**。Storage 照片只有擁有者可存取；已公開且允許顯示照片的紀錄，才能透過短效 signed URL 讀取。

## 3. 部署到 Vercel

1. 推到 GitHub，在 Vercel「Import Project」。Framework 選 **Vite**（Build `npm run build`、Output `dist`）。
2. 在 Vercel 的 Environment Variables 加入 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（不加就是本機模式）。
3. `vercel.json` 已設定 SPA rewrite，`/share/:token` 等網址可直接開啟。
4. 把 Vercel 網址加入 Supabase 的 Site URL / Redirect URLs。

無法設定 rewrite 的靜態主機：設定 `VITE_ROUTER=hash`，網址會變成 `/#/share/...`。

### 部署到 Cloudflare（另一個選擇）

**Cloudflare Pages**（最簡單）：
1. Cloudflare 後台 → Workers & Pages → Create → Pages → Connect to Git，選這個 repo。
2. Framework preset 選 **Vite**（或手動填：Build command `npm run build`、Build output directory `dist`）。
3. 環境變數加 `NODE_VERSION` = `20`；用雲端模式的話，再加 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。
4. Save and Deploy。Pages 沒有 `404.html` 時會自動把所有路徑導回 `index.html`，不需要額外設定。

**Cloudflare Workers**（後台預設的新流程）：Build command `npm run build`、Deploy command `npx wrangler deploy`，設定在 `wrangler.jsonc`（已設好單頁應用的路由）。

用雲端模式時，記得把 Cloudflare 給你的網址加到 Supabase → Authentication → URL Configuration 的 Site URL 與 Redirect URLs。

### 在手機上使用

網站是 PWA，部署後用手機打開網址，加到主畫面就會像 App 一樣全螢幕開啟：

- iPhone：用 Safari 打開網址，按「分享」，選「加入主畫面」。
- Android：用 Chrome 打開網址，按右上角選單，選「加到主畫面」或「安裝應用程式」。

只用手機的話，建議設定 Supabase：本機模式的資料存在手機瀏覽器裡，清除瀏覽資料或換手機就會消失。

## 4. 地圖與圖磚（合法、可持續使用）

- 底圖：[OpenFreeMap](https://openfreemap.org)（免金鑰、無用量上限、可商用，需標示 © OpenStreetMap 貢獻者，地圖已自動顯示）。可用 `VITE_MAP_STYLE_URL` 換成 MapTiler、Stadia 等任何 MapLibre 樣式。
- 地形陰影：[AWS Open Data Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（Terrarium 編碼）。`VITE_TERRAIN_TILES_URL` 留空即停用。
- 圖磚服務連不上時，地圖會改用簡易底色，**仍然會畫出 GPS 路線**與起終點。

### 3D 台灣島的資料

首頁的 3D 島嶼是真實的台灣地形，資料在建置時預先算好，存在 `src/island/taiwanData.ts`（約 107 KB），執行時不需要連任何地圖服務：

- 行政區界：內政部國土測繪中心「鄉鎮市區界線（TWD97 經緯度）」，經 [taiwan-atlas](https://github.com/dkaoster/taiwan-atlas) 轉成 TopoJSON；依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)使用。
- 高度：[AWS Open Data Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（Mapzen terrarium，含 SRTM 等來源）。
- 網格在台北附近約 0.45 km 一格，越遠越粗（最多 2.4 km），高度有垂直誇張。
- 重新產生：`npm run build:map`（會下載約 40 張地形圖磚，快取在 `node_modules/.cache/terrain`）。
- 河川（淡水河、基隆河、新店溪、大漢溪、景美溪）是依公開地圖描繪的**示意線**，不是精確河道；景點座標寫在 `src/lib/taipei.ts`。

## 5. 系統架構

```
src/
├─ lib/                 純邏輯（無 UI，可單元測試）
│  ├─ types.ts           資料模型
│  ├─ gpx.ts             GPX 解析與驗證、距離／移動時間／均速／最高速（10 秒視窗）／爬升（平滑 + 3 m 門檻）
│  ├─ geo.ts             Haversine、Douglas–Peucker 簡化、起終點隱私裁切、軌跡指紋
│  ├─ stats.ts           統計（全部由已儲存資料即時計算）
│  ├─ achievements.ts    21 個成就的判斷規則（回傳解鎖的那趟騎乘與進度）
│  ├─ island.ts          島嶼成長（里程碑門檻、騎過的行政區、已解鎖景點）
│  ├─ taipei.ts          雙北景點、河川、里程地標位置、經緯度 → 島嶼座標
│  └─ shareImage.ts      1080×1350 分享圖片（Canvas）
├─ data/                資料存取層：同一個 DataStore 介面
│  ├─ localStore.ts      IndexedDB 實作（本機模式）
│  └─ supabaseStore.ts   Supabase 實作（雲端模式）
├─ island/              3D 島嶼（React Three Fiber）
│  ├─ taiwanData.ts      由 scripts/build-taiwan-map.mjs 產生：台灣地形網格、雙北 41 區界線
│  ├─ geo.ts             地形解碼、地表高度、點擊位置屬於哪一區
│  ├─ Models.tsx         低多邊形模型（燈塔、自行車站、紀念碑、小屋、營地、廣場…）
│  ├─ SpotModels.tsx     21 個雙北景點模型（台北101、新月橋、輔仁大學、政治大學…）
│  ├─ IslandScene.tsx    場景、鏡頭、點擊互動、成長動畫
│  ├─ Island2D.tsx       2D 替代地圖（雙北行政區 SVG）
│  └─ quality.ts         依裝置效能選擇 高畫質 / 省電 / 2D
├─ components/          RideForm、PhotoManager、RouteMap（MapLibre）、SharePanel、Badge…
├─ pages/               Home、Rides（列表／新增／編輯／詳細／GPX 匯入）、Journal、Routes、Statistics、Achievements、Settings、SharePage、Login
└─ app/                 AppContext（登入、資料、成就／島嶼同步、解鎖動畫佇列）、Layout（側邊欄／手機底部導覽）
supabase/migrations/    資料庫結構與 RLS
public/samples/         兩個「合成」示範 GPX（非真實騎乘，僅供測試匯入）
scripts/                e2e-smoke.mjs、make-sample-gpx.py、build-taiwan-map.mjs
```

**島嶼怎麼長大**：
- **行政區**：騎乘紀錄的「經過地區」會讓該區在島上亮起來（暖黃色），並長出房子（騎越多次越多）。點擊行政區可看這一區的紀錄。
- **GPS 軌跡**：有 GPX 的騎乘，會把（簡化後的）真實軌跡畫在 3D 台灣上；手動紀錄沒有軌跡，就只點亮行政區，**不會畫假的路線**；若用「起訖點自動算距離」，會畫出依 OpenStreetMap 自行車路網規劃的路線（可選擇不儲存）。
- **雙北景點**（21 個）：在景點所屬的行政區留下紀錄就解鎖，未解鎖時是灰色半透明。
- **島嶼成長地標**（8 個）：依累積里程解鎖的遊戲元素，放在雙北的代表性位置（例如燈塔在富貴角）；門檻可在設定調整。
- 森林（雙北山區的樹木數量隨里程增加）、河濱自行車道（第一次騎乘後亮起）。

## 6. 功能狀態

| # | 交付標準 | 狀態 |
|---|---|---|
| 1 | 瀏覽 3D 島嶼 | ✅ 真實台灣地形，雙北 41 區界線、主要河川、21 個景點；白天／夜晚；地名標籤 |
| 2 | 旋轉、縮放、點擊 | ✅ 拖曳旋轉、平移、滾輪／雙指縮放、點擊行政區／景點／地標／GPS 軌跡；「回到雙北」「看全台灣」，鏡頭平滑移動 |
| 3 | 手動新增紀錄 | ✅ 全部欄位與驗證；均速自動計算，可手動覆寫；輸入起點／途經點／終點（可原路來回）自動算距離並填入經過的行政區 |
| 4 | 編輯／刪除 | ✅ 刪除前確認，會一併刪除路線、照片、分享連結 |
| 5 | 匯入 GPX | ✅ 格式檢查 → 解析 → 地圖預覽 → 統計 → 補資料 → 儲存；完全相同的軌跡會被擋下，相似的騎乘會提示 |
| 6 | 地圖顯示真實路線 | ✅ 起終點、方向箭頭、高度剖面、地形陰影；Routes 頁可切換全部路線 |
| 7 | 上傳／查看照片 | ✅ 多張、說明、封面、燈箱瀏覽、刪除 |
| 8 | 歷史日記 | ✅ 時間軸、月曆、卡片；日期區間與類型篩選 |
| 9 | 自動統計 | ✅ 6 項總計、6 種圖表、年度切換、表格檢視 |
| 10 | 解鎖成就 | ✅ 21 個，依真實紀錄判斷；未解鎖為灰階並顯示進度；解鎖動畫 |
| 11 | 島嶼成長 | ✅ 行政區點亮與房屋、景點解鎖、里程地標、森林、河濱車道、GPS 軌跡；門檻可在設定調整 |
| 12 | 分享連結 | ✅ 雲端模式產生公開連結；⚠️ 本機模式只能在同一瀏覽器預覽（畫面上會清楚說明） |
| 13 | 私人紀錄不外流 | ✅ RLS + 白名單 RPC + 隱私裁切 + EXIF 移除 |
| 14 | 手機與電腦 | ✅ 響應式、底部導覽、觸控 3D、省電模式與 2D 替代 |

**已知限制／尚未完成**

- **雲端模式尚未用真實 Supabase 專案端對端驗證**：程式碼已通過型別檢查，SQL 也依官方語法撰寫，但開發環境無法連線 Supabase。第一次設定後，請實際測試登入、上傳照片、公開分享各一次。
- 正式底圖（OpenFreeMap）在開發環境被網路封鎖，所以只驗證了「底圖無法載入時仍畫出路線」這條路徑。一般瀏覽器會正常顯示底圖。
- 「經過地區」需手動選擇（雙北 41 區預設清單 + 自訂）；用「自動計算距離」時會依規劃路線自動補上，GPX 匯入目前不會自動判斷。
- 自動算距離使用免費公開服務：地點搜尋為 OpenStreetMap Nominatim，路線預設「河濱優先」，用 BRouter 的 trekking 設定檔（brouter.de，偏好自行車專用道）；連不上或關閉河濱優先時改用 FOSSGIS 的 OSRM 自行車路線（routing.openstreetmap.de）。只在按下按鈕時查詢；服務連不上時改用直線距離 × 1.25 估算，並會清楚標示。
- 尚未支援 FIT／TCX 檔，以及 Strava 等平台自動同步。
- 一次刪除多筆或匯入大量照片時沒有進度條。

## 7. 測試

- `npm test`：21 個單元測試（GPX 解析與錯誤處理、移動時間、重複偵測、隱私裁切、時間格式、統計、成就、島嶼門檻、行政區與景點解鎖、台灣地形資料：41 區、陸地／海洋／山高、每個景點都落在所屬行政區）。
- `npm run test:e2e`：用真實瀏覽器跑完整流程：空狀態 → 示範資料 → 地標與景點卡片 → 點擊 3D 行政區 → 全台灣視角 → 旋轉／縮放 → 2D 雙北地圖（41 區、鍵盤選取） → 新增（含驗證錯誤與照片）→ 起訖點自動算距離（模擬地點與路線服務）→ 編輯 → 公開分享、匯出圖片、開啟公開頁、無效連結 → GPX 重複偵測、新 GPX 匯入、損壞檔案 → 各頁面 → 調整門檻後島嶼解鎖 → 備份 → 刪除 → 還原 → 手機版。
