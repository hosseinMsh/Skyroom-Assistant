# Changelog

تمام تغییرات قابل‌توجه پروژه **دستیار هوشمند اسکای‌روم (Skyroom Class Assistant)** در این فایل ثبت می‌شود.

قالب این فایل بر پایه [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) و نسخه‌گذاری معنایی ([SemVer](https://semver.org/lang/fa/)) است.

## [Unreleased]

### Added
- ایجاد ساختار مهندسی نرم‌افزار شامل:
  - [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) (نیازمندی‌های عملکردی و غیرعملکردی و ماتریس ردیابی)
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (دیاگرام‌های Mermaid، پروتکل پیام‌رسانی، جدول مجوزها و فهرست بدهی فنی)
  - [docs/TESTING.md](docs/TESTING.md) (چک‌لیست تست دستی و راهبرد تست واحد سبک)
  - [docs/decisions/0001-mv3-architecture.md](docs/decisions/0001-mv3-architecture.md) (ADR معماری MV3)
  - [AGENTS.md](AGENTS.md)، [TASKS.md](TASKS.md) و [CHANGELOG.md](CHANGELOG.md)

### Added (Phase 4 — UX, Architecture & Tests)
- `TASK-401`: ایجاد [shared/constants.js](shared/constants.js) و [shared/logic.js](shared/logic.js) برای اشتراک ثابت‌ها و توابع خالص بین `defaults.js`، `background.js`، `popup.js`، `options.js` و تست‌ها؛ افزودن پیام `GET_SETTINGS` و حذف لیست هاردکدشده و ناهماهنگ `professorKeywords` از `content.js`.
- `TASK-402`: افزودن دکمه اجرای `DOM Picker` (`btn-dom-picker`) در Popup و اتصال آن به `START_DOM_PICKER`.
- `TASK-403`: تفکیک مستقل تاگل‌های `keepAliveEnabled` و `autoReconnectEnabled` در Popup و Options، و افزودن فیلد ویرایش `professorKeywords` در Options.
- `TASK-404`: افزودن دکمه‌های «دانلود JSON» (`btn-export-json`) و «پاک کردن چت» (`btn-clear-logs` همراه با تأیید `confirm`) در Popup.
- `TASK-405`: به‌روزرسانی `README.md` با پوشش `vc.sharif.edu`، امکانات جدید و لینک به اسناد مهندسی.
- `TASK-406`: افزودن مجموعه تست واحد سبک [tests/logic.test.mjs](tests/logic.test.mjs) با `node --test` و به‌روزرسانی `docs/TESTING.md`.

### Fixed
- `TASK-101`: همسان‌سازی دامنه‌های مجاز (`https://vc.sharif.edu/*` و `https://*.skyroom.online/*`) در `manifest.json` (`host_permissions` و `content_scripts.matches`) و جایگزینی `includes("skyroom.online")` با بررسی دقیق `URL`/hostname (`isSupportedClassUrl`) در `popup.js`.
- `TASK-102`: پایدارسازی `recordingState` در `chrome.storage.session` (با fallback به `chrome.storage.local`) در `background.js`، همگام‌سازی وضعیت واقعی با وجود سند offscreen (`hasOffscreenDocument`)، بازنشانی امن badge/تب در صورت بسته شدن offscreen و ناهمگام‌سازی شنود `chrome.tabs.onRemoved` و به‌روزرسانی UI پاپ‌آپ با `recordingState` برگشتی از `STOP_RECORDING_REQUEST`.
- `TASK-201`: تفکیک برش پیام‌ها در `background.js` (`buildContextLines`)؛ حداکثر ۱۲ پیام برای پاسخ (`reply`) و تا ۸۰ پیام با سقف ۱۲٬۰۰۰ کاراکتر برای خلاصه‌سازی (`summary`).
- `TASK-202`: افزودن `observedContainer` و `ensureChatObserver()` در `content.js` برای اتصال مجدد خودکار هنگام حذف/جایگزینی کانتینر چت در SPA و هنگام تغییر سلکتورهای ذخیره‌شده (مستقل از خاموش بودن `keepAliveEnabled`).
- `TASK-203`: اصلاح حذف نام فرستنده فقط از ابتدای پیام، پشتیبانی از فیلتر اختیاری `selectors.chatMessage` (`collectMessageNodes`) و جایگزینی `processedMessages` با `WeakSet` (`processedNodes`) و `Map` دارای پنجره زمانی ۱۰ ثانیه‌ای (`recentFingerprints`).
- `TASK-204`: افزودن قفل‌های `isReplyPending` و `isAiRequestInFlight`، به‌روزرسانی به‌موقع `lastReplyAt`، مدیریت خطای API هوش مصنوعی در HUD و یکپارچه‌سازی بررسی `safeMode` درون `proposeOrScheduleReply`.
- `TASK-205`: استفاده مجدد از یک نمونه مشترک `AudioContext` (`alertAudioCtx`) با `resume()` در `playAlertTone()`.
- `TASK-206`: افزودن `mergeSettings()` در `defaults.js` برای ترکیب عمیق `selectors` در `background.js`، `popup.js` و `options.js`، حفظ `selectors.chatMessage` هنگام ذخیره تنظیمات در Options و نرمال‌سازی `settings.selectors` در `content.js`.
- `TASK-207`: تعریف `DEFAULT_AI_MODELS` در `defaults.js`، به‌روزرسانی خودکار مدل پیش‌فرض و `placeholder` هنگام تغییر `aiProvider` در `options.js` (با حفظ مدل‌های سفارشی کاربر) و افزودن کد وضعیت HTTP به پیام خطاهای Gemini/OpenAI در `background.js`.

### Security & Changed
- `TASK-301`: حذف مجوزهای بلااستفاده `alarms` و `scripting` و افزودن `optional_host_permissions: ["https://*/*"]` در `manifest.json`.
- `TASK-302`: انتقال کلید API سرویس Gemini از URL query string به هدر `x-goog-api-key` در `background.js`.
- `TASK-303`: جایگزینی `unescape` منسوخ با `utf8ToBase64()` مبتنی بر `TextEncoder` (قطعه‌بندی‌شده برای تاریخچه‌های بزرگ) و حذف شرط تکراری `webm` در `DOWNLOAD_RECORDING`.
- `TASK-304`: استفاده از `encodeURIComponent` روی توکن تلگرام، بررسی `res.ok` و `data.ok`، پنهان‌سازی توکن در پیام‌های خطا (`redactSecret`)، ثبت هشدار با `console.warn` و بازگرداندن اختیاری `telegramOk` / `telegramError` از `SHOW_NOTIFICATION`.
- `TASK-305`: افزودن اعتبارسنجی سخت‌گیرانه بازه اعداد (`parseBoundedNumber` و `replyDelayMinSec <= replyDelayMaxSec`)، اعتبارسنجی ساختار هر قانون JSON (`validateRules`)، الزام پروتکل `https:` برای `aiBaseUrl`، درخواست پویای مجوز دامنه سفارشی (`chrome.permissions.request`) هنگام ذخیره و افزودن `dir="ltr"` روی ورودی‌های فنی در `options.html`.

### Planned (رجوع به `TASKS.md`)
- بهبودهای تجربه کاربری، معماری و تست‌های واحد سبک (`TASK-401` تا `TASK-406`).

## [1.0.0] - 2026-12-12

### Added
- پیاده‌سازی اولیه افزونه کروم Manifest V3 (`manifest.json`).
- تنظیمات پیش‌فرض و ۴ قانون پاسخ خودکار نمونه (`defaults.js`).
- ضبط تب کلاس (صدا+تصویر و فقط صدا با قالب `.webm`) از طریق Offscreen Document و بازپخش هم‌زمان صدا با `AudioContext` (`background.js`، `offscreen.html`، `offscreen.js`).
- پنل شناور قابل جابه‌جایی داخل صفحه کلاس (`#sca-hud`) با کنترل ضبط، تاگل پاسخ خودکار، ارسال سریع «حاضر استاد»، تایید/لغو پیش‌نویس حالت امن و DOM Picker سه‌مرحله‌ای (`content.js`، `content.css`).
- مشاهده‌گر چت (`MutationObserver`)، فیلتر پیام خود کاربر و تکراری، هشدار صوتی/دسکتاپ/تلگرام، ذخیره تاریخچه چت (سقف ۲٬۰۰۰ پیام)، Keep-Alive و Auto-Reconnect (`content.js`).
- ادغام با Google Gemini API و OpenAI-compatible API برای پاسخ هوشمند و خلاصه‌سازی چت (`background.js`).
- خروجی تاریخچه چت در قالب `TXT` و `JSON` (`background.js`).
- رابط کاربری فارسی/RTL برای Popup (`popup.html/js/css`) و صفحه تنظیمات پیشرفته (`options.html/js/css`).
- راهنمای نصب اولیه (`README.md`) و آیکون‌های افزونه (`icons/icon16.png`, `icon48.png`, `icon128.png`).
