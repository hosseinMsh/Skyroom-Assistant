# نقشه تسک‌ها و بک‌لاگ تعمیرات (TASKS)

> این فایل ترتیب پیشنهادی اجرای کارها را بعد از تکمیل اسناد مهندسی مشخص می‌کند.  
> راهنمای اولویت: `P0` بحرانی · `P1` بالا · `P2` متوسط (امنیت/کیفیت) · `P3` بهبود تجربه و نگهداری‌پذیری.

---

## فاز ۰ — زیرساخت مهندسی نرم‌افزار (انجام‌شده)
- [x] `TASK-001`: مستندسازی نیازمندی‌های عملکردی (`FR-001..015`) و غیرعملکردی (`NFR-001..011`) و ماتریس ردیابی در [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).
- [x] `TASK-002`: مستندسازی معماری، ۷ دیاگرام Mermaid، پروتکل پیام‌رسانی، مجوزها و بدهی فنی در [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- [x] `TASK-003`: ثبت ADR معماری MV3/Zero-Build در [docs/decisions/0001-mv3-architecture.md](docs/decisions/0001-mv3-architecture.md).
- [x] `TASK-004`: تدوین چک‌لیست تست دستی و راهبرد تست واحد سبک در [docs/TESTING.md](docs/TESTING.md).
- [x] `TASK-005`: ایجاد [AGENTS.md](AGENTS.md)، [CHANGELOG.md](CHANGELOG.md) و همین فایل (`TASKS.md`).

---

## فاز ۱ — تعمیرات بحرانی (`P0`)
- [x] `TASK-101` **[P0 | FR-001, FR-011]** — همسان‌سازی دامنه‌های پشتیبانی‌شده (`vc.sharif.edu` و `*.skyroom.online`)
  - **فایل‌ها:** `manifest.json`, `popup.js` (و در صورت امکان یک ثابت مشترک)
  - **مشکل فعلی:** `content_scripts.matches` فقط `https://vc.sharif.edu/*` است، اما `host_permissions` و شرط‌های `popup.js` خطوط 82 و 141 فقط `skyroom.online` را چک می‌کنند.
  - **معیار پذیرش:** هر دو دامنه در `manifest.json` (`host_permissions` و `content_scripts.matches`) و در helper بررسی URL داخل `popup.js` پشتیبانی شوند.
- [x] `TASK-102` **[P0 | FR-002, NFR-001]** — پایدارسازی `recordingState` در `chrome.storage.session` (با fallback به `local` در صورت نیاز)
  - **فایل‌ها:** `background.js`
  - **مشکل فعلی:** وضعیت ضبط در متغیر حافظه Service Worker نگه‌داری می‌شود و با idle termination ریست می‌شود.
  - **معیار پذیرش:** همه مسیرهای خواندن/نوشتن/پاک‌سازی `recordingState` (و بازبینی وضعیت واقعی offscreen document) با storage همگام باشند و پس از restart شدن SW، Popup و HUD همچنان وضعیت صحیح را نشان دهند.

---

## فاز ۲ — باگ‌های عملکردی و پایداری (`P1`)
- [x] `TASK-201` **[P1 | FR-010]** — رفع برش ۱۲ پیام در خلاصه‌سازی چت با AI
  - **فایل‌ها:** `background.js`
  - **مشکل فعلی:** خط 125 همیشه `recentMessages.slice(-12)` انجام می‌دهد، حتی وقتی `popup.js` تا ۸۰ پیام با `mode: "summary"` می‌فرستد.
  - **معیار پذیرش:** در حالت `"reply"` حداکثر ۱۲ پیام اخیر و در حالت `"summary"` همه پیام‌های ارسال‌شده (تا ۸۰ پیام یا سقف کاراکتر معقول) به مدل فرستاده شود.
- [x] `TASK-202` **[P1 | FR-004, FR-012]** — بازیابی خودکار `chatObserver` هنگام جایگزینی کانتینر چت در SPA
  - **فایل‌ها:** `content.js`
  - **مشکل فعلی:** `keepAliveTimer` فقط `if (!chatObserver)` را چک می‌کند و اگر عنصر قبلی از DOM حذف شود observer متوجه قطع اتصال نمی‌شود.
  - **معیار پذیرش:** مرجع `observedContainer` ذخیره شود و در صورت `!observedContainer.isConnected` یا پیدا شدن کانتینر جدید، `attachChatObserver()` دوباره اجرا گردد.
- [x] `TASK-203` **[P1 | FR-004]** — بهبود استخراج فرستنده/متن و حذف تکراری (`processedMessages`)
  - **فایل‌ها:** `content.js`
  - **مشکل فعلی:** `rawText.replace(sender, "")` ممکن است متن پیام را خراب کند و fingerprint فقط بر پایه `sender|text` است (پیام کوتاه تکراری مثل «حاضر» در دو زمان مختلف نادیده گرفته می‌شود). همچنین فقط نودهای واقعی پیام بررسی شوند (استفاده اختیاری از `selectors.chatMessage`).
  - **معیار پذیرش:** حذف پیشوند نام فرستنده فقط در ابتدای رشته انجام شود، پیام تکراری واقعی با پنجره زمانی/شناسه DOM درست تفکیک شود.
- [x] `TASK-204` **[P1 | FR-007, FR-008, FR-009, NFR-011]** — اصلاح کول‌داون، قفل هم‌زمانی AI و حذف چک تکراری `safeMode`
  - **فایل‌ها:** `content.js`
  - **مشکل فعلی:** `lastReplyAt` فقط پس از ارسال واقعی به‌روز می‌شود؛ در زمان انتظار تاخیر یا درخواست async AI امکان تریگر هم‌زمان چند پاسخ وجود دارد؛ خطای `aiRes?.ok === false` در HUD نمایش داده نمی‌شود.
  - **معیار پذیرش:** فلگ‌های `isReplyPending` و `isAiRequestInFlight` اضافه شوند، خطای API در HUD نمایش داده شود، و `safeMode` در یک نقطه مرکزی اعمال شود.
- [x] `TASK-205` **[P1 | FR-006, NFR-004]** — جلوگیری از نشت `AudioContext` در `playAlertTone()`
  - **فایل‌ها:** `content.js`
  - **مشکل فعلی:** هر هشدار یک `AudioContext` جدید بدون `close()` می‌سازد.
  - **معیار پذیرش:** یک `AudioContext` مشترک بازیابی‌شونده (با `resume()`) استفاده شود یا پس از پایان پخش بسته شود.
- [x] `TASK-206` **[P1 | FR-013, FR-014]** — Deep-merge تنظیمات و حفظ `selectors.chatMessage` هنگام ذخیره در Options
  - **فایل‌ها:** `background.js`, `popup.js`, `options.js`, `content.js`
  - **مشکل فعلی:** spread سطحی باعث از دست رفتن فیلدهای تودرتو (`selectors`) می‌شود و `options.js:62-66` کلید `chatMessage` را پاک می‌کند.
  - **معیار پذیرش:** تابع `mergeSettings(defaults, stored)` برای ترکیب عمیق `selectors` ایجاد و همه فیلدهای موجود حفظ شوند.
- [x] `TASK-207` **[P1 | FR-014]** — هماهنگی `aiModel` با `aiProvider`
  - **فایل‌ها:** `options.js`, `options.html`, `background.js`
  - **مشکل فعلی:** مقدار پیش‌فرض `aiModel` در `options.js:12` همیشه `gemini-2.5-flash` است حتی وقتی کاربر `openai` انتخاب کرده باشد.
  - **معیار پذیرش:** با تغییر `aiProvider` اگر نام مدل خالی یا پیش‌فرض ارائه‌دهنده قبلی است، به مدل پیش‌فرض جدید (`gemini-2.5-flash` یا `gpt-4o-mini`) به‌روزرسانی شود و خطای `background.js` بر اساس تنظیمات واقعی باشد.

---

## فاز ۳ — امنیت، حریم خصوصی و حداقل مجوز (`P2`)
- [x] `TASK-301` **[P2 | NFR-003]** — حذف مجوزهای بلااستفاده (`alarms`, `scripting`) از `manifest.json`
  - **فایل‌ها:** `manifest.json`, `docs/ARCHITECTURE.md`
  - **معیار پذیرش:** مجوزهای بی‌استفاده حذف شوند و جدول مجوزهای معماری به‌روز گردد.
- [x] `TASK-302` **[P2 | NFR-002]** — انتقال کلید Gemini از query string به هدر `x-goog-api-key`
  - **فایل‌ها:** `background.js`
  - **معیار پذیرش:** URL درخواست Gemini فاقد `?key=` باشد و هدر `x-goog-api-key` ارسال شود.
- [x] `TASK-303` **[P2 | FR-005, NFR-009]** — جایگزینی `unescape` منسوخ در `EXPORT_CHAT_LOGS` و حذف ternary اضافی در `DOWNLOAD_RECORDING`
  - **فایل‌ها:** `background.js`
  - **معیار پذیرش:** تبدیل UTF-8 به base64 با `TextEncoder` انجام شود (بدون `unescape`) و خط 239 (`msg.audioOnly ? "webm" : "webm"`) تمیز شود.
- [x] `TASK-304` **[P2 | FR-006, NFR-008]** — اعتبارسنجی و مدیریت خطای ارسال تلگرام (`sendTelegramAlert`)
  - **فایل‌ها:** `background.js`
  - **معیار پذیرش:** `encodeURIComponent(settings.telegramBotToken)` استفاده شود، `res.ok` چک شود و خطا به‌صورت قابل تشخیص (بدون افشای توکن) لاگ یا برگردانده شود.
- [x] `TASK-305` **[P2 | FR-014, NFR-002, NFR-003]** — اعتبارسنجی فرم Options و پشتیبانی امن از `aiBaseUrl` سفارشی
  - **فایل‌ها:** `options.js`, `options.html`, `manifest.json`
  - **معیار پذیرش:**
    - بررسی `replyDelayMinSec <= replyDelayMaxSec` و عدم تبدیل `0` ناخواسته با `||`.
    - بررسی فرمت ساختار هر قانون JSON (دارای `name`, `keywords`, `reply`, `enabled`).
    - تعریف `optional_host_permissions: ["https://*/*"]` (یا درخواست permission هنگام ذخیره `aiBaseUrl` سفارشی).

---

## فاز ۴ — بهبود تجربه کاربری، معماری و تست‌پذیری (`P3`)
- [x] `TASK-401` **[P3 | NFR-007, NFR-010]** — استخراج ثابت‌ها و توابع خالص مشترک به `shared/` (سازگار با Zero-Build)
  - **فایل‌ها:** `shared/*`, `defaults.js`, `content.js`, `background.js`, `popup.js`, `options.js`
  - **معیار پذیرش:** رفع ناهماهنگی `professorKeywords` بین `defaults.js` و `content.js`، و اشتراک لیست دامنه‌ها و پیام‌ها.
- [x] `TASK-402` **[P3 | FR-011, FR-013]** — افزودن دکمه اجرای `DOM Picker` در Popup (اتصال به handler موجود `START_DOM_PICKER`)
  - **فایل‌ها:** `popup.html`, `popup.js`
- [x] `TASK-403` **[P3 | FR-012, FR-014]** — افزودن ویرایشگر `professorKeywords` و تفکیک کنترل `keepAliveEnabled` از `autoReconnectEnabled`
  - **فایل‌ها:** `options.html`, `options.js`, `popup.html`, `popup.js`
- [x] `TASK-404` **[P3 | FR-005]** — افزودن خروجی `JSON` و دکمه پاک‌کردن چت با تایید در Popup
  - **فایل‌ها:** `popup.html`, `popup.js`
- [x] `TASK-405` **[P3 | FR-015, NFR-007]** — به‌روزرسانی `README.md` (پوشش `vc.sharif.edu` و لینک به اسناد مهندسی `docs/`، `AGENTS.md`, `TASKS.md`, `CHANGELOG.md`)
  - **فایل‌ها:** `README.md`
- [x] `TASK-406` **[P3 | NFR-010]** — افزودن تست‌های واحد سبک با `node --test` برای توابع خالص
  - **فایل‌ها:** `tests/*.test.mjs`, `docs/TESTING.md`
