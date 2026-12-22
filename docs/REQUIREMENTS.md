# مشخصات نیازمندی‌ها (SRS) — دستیار هوشمند اسکای‌روم

> **نسخه سند:** 1.0.0  
> **وضعیت مبنا:** تطبیق‌داده‌شده با کد فعلی نسخه `1.0.0` (قبل از فاز تعمیرات)  
> **نوع محصول:** افزونه مرورگر کروم (Chrome Extension — Manifest V3)

---

## ۱. هدف و دامنه پروژه

**هدف:** کمک به دانشجو برای مدیریت کلاس‌های آنلاین اسکای‌روم (و پلتفرم مبتنی بر اسکای‌روم مانند `vc.sharif.edu`) شامل ضبط صدا و تصویر تب کلاس، مانیتورینگ چت، هشدار حضور و غیاب/کوئیز، پاسخ خودکار کلیدواژه‌ای یا هوش مصنوعی (با حالت امن)، حفظ اتصال، ارسال پیام سریع و خلاصه‌سازی چت.

### داخل دامنه (In Scope)
- افزونه کروم Manifest V3 بدون نیاز به سرور واسط اختصاصی (Client-side Only).
- ضبط مستقیم تب فعال (صدا+تصویر یا فقط صدا) در قالب `.webm` و دانلود محلی.
- خواندن و ارسال پیام در چت کلاس، ذخیره محلی تاریخچه چت و خروجی گرفتن (`TXT` / `JSON`).
- ادغام مستقیم با Gemini API، OpenAI-compatible API و Telegram Bot API.
- رابط کاربری فارسی (RTL) در Popup، Options و پنل شناور داخل صفحه (`#sca-hud`).

### خارج از دامنه (Out of Scope)
- بک‌اند ابری، حساب کاربری، همگام‌سازی بین دستگاه‌ها یا ذخیره‌سازی آنلاین فایل ضبط‌شده.
- پشتیبانی از پلتفرم‌های غیراسکای‌روم (مثل Google Meet، Zoom، BigBlueButton).
- دور زدن سیستم‌های احراز هویت یا کپچا.
- رونویسی زنده صوتی (Live Speech-to-Text) در نسخه `1.0.0`.

---

## ۲. بازیگران و اصطلاحات

| بازیگر / اصطلاح | توضیح |
| --- | --- |
| **دانشجو (User)** | کاربر اصلی که افزونه را نصب کرده و از Popup، Options و HUD استفاده می‌کند. |
| **استاد / ارائه‌دهنده (Professor)** | فرستنده پیام که نامش شامل یکی از `professorKeywords` باشد. |
| **صفحه کلاس (Target Tab)** | تب مرورگر روی `vc.sharif.edu` یا `*.skyroom.online`. |
| **ارائه‌دهنده هوش مصنوعی (AI Provider)** | سرویس Gemini یا سرویس سازگار با OpenAI (`/chat/completions`). |
| **بات تلگرام (Telegram Bot)** | کانال اختیاری ارسال اعلان فوری به کاربر. |
| **حالت امن (Safe Mode)** | حالتی که پاسخ تولیدشده به‌جای ارسال مستقیم، به‌عنوان پیش‌نویس در HUD برای تایید/لغو کاربر نمایش داده می‌شود. |
| **کول‌داون (Cooldown)** | حداقل فاصله زمانی بین دو پاسخ خودکار (پیش‌فرض: ۴۵ ثانیه). |
| **DOM Picker** | ابزار سه‌مرحله‌ای بصری برای انتخاب `chatContainer`، `chatInput` و `sendButton` روی صفحه. |

---

## ۳. نیازمندی‌های عملکردی (Functional Requirements — FR)

راهنمای وضعیت فعلی:
- `Implemented`: در کد پیاده‌سازی شده و منطق آن برقرار است.
- `Partial`: پیاده‌سازی شده اما باگ/محدودیت یا کمبود مشخص دارد.
- `Broken/Mismatch`: در اثر ناهماهنگی یا نقص فنی عملاً در بخشی از سناریوها از کار می‌افتد.

راهنمای اولویت (MoSCoW): `Must` (الزامی) · `Should` (مهم) · `Could` (مفید)

| شناسه | دسته | شرح نیازمندی | اولویت | وضعیت فعلی | معیار پذیرش (Acceptance Criteria) |
| --- | --- | --- | --- | --- | --- |
| `FR-001` | سازگاری دامنه | افزونه باید روی همه دامنه‌های مجاز هدف (`vc.sharif.edu` و `*.skyroom.online`) به‌صورت هماهنگ تزریق شود و از Popup قابل کنترل باشد. | Must | Implemented | هر سه محل `manifest.json` (`host_permissions`, `content_scripts.matches`) و `popup.js` (`isSupportedClassUrl`) هر دو دامنه را دقیقاً پشتیبانی می‌کنند. (نیازمند تست زنده در کروم) |
| `FR-002` | ضبط کلاس | کاربر باید بتواند ضبط تب فعال کلاس را در دو حالت صدا+تصویر و فقط صدا (`audioOnly`) شروع و متوقف کند، بدون قطع شدن صدای پخش‌شده در گوش کاربر. | Must | Implemented | شروع/توقف از Popup و HUD ممکن باشد، badge `REC` و تایمر فعال شوند، صدای تب شنیده شود، و پس از توقف فایل `Skyroom_Class_<timestamp>.webm` دانلود شود. `recordingState` در `chrome.storage.session` (با fallback به `local`) ذخیره و با سند offscreen همگام‌سازی می‌شود. (نیازمند تست زنده در کروم) |
| `FR-003` | ضبط کلاس | با بسته شدن تب در حال ضبط، ضبط باید خودکار متوقف و فایل ذخیره‌شده دانلود شود و وضعیت/badge پاک گردد. | Must | Implemented | روی `chrome.tabs.onRemoved` برای `tabId` فعال، `stopTabRecording()` اجرا شود و منابع مدیا آزاد شوند. |
| `FR-004` | مانیتور چت | افزونه باید پیام‌های جدید چت کلاس را با `MutationObserver` (و fallback چندگانه + سلکتور سفارشی) تشخیص داده، نام فرستنده و متن را جدا کند، پیام‌های تکراری و پیام‌های خود دانشجو را فیلتر کند. | Must | Implemented | با اضافه شدن پیام واقعی، `{ time, sender, text }` ثبت شود؛ با `ensureChatObserver` هنگام جایگزینی SPA بازیابی شود؛ حذف پیشوند فرستنده فقط از ابتدا انجام شود؛ `WeakSet` + پنجره ۱۰ ثانیه‌ای جلوی حذف دائمی پیام‌های کوتاه تکراری را بگیرد. (نیازمند تست زنده در کروم) |
| `FR-005` | تاریخچه چت | همه پیام‌های دریافتی چت باید در `chrome.storage.local` (حداکثر ۲٬۰۰۰ پیام آخر) ذخیره شوند و کاربر بتواند تعداد پیام‌ها را ببیند، خروجی `TXT` یا `JSON` بگیرد و تاریخچه را پاک کند. | Must | Implemented | شمارنده در Popup صحیح است؛ خروجی `TXT` و `JSON` با `TextEncoder` (بدون `unescape`) و UTF-8 سالم دانلود می‌شود؛ پاک کردن با تأیید از Popup و Options عمل می‌کند. (نیازمند تست زنده در کروم) |
| `FR-006` | هشدارها | در صورت مشاهده `alertKeywords` یا `studentName` در پیام دیگران، باید هشدار صوتی (در صورت فعال بودن)، نوتیفیکیشن دسکتاپ و در صورت پیکربندی، پیام تلگرام ارسال شود. | Must | Implemented | هشدار صوتی با `alertAudioCtx` مشترک پخش می‌شود؛ نوتیفیکیشن کروم نمایش داده می‌شود؛ خطای ارسال تلگرام با پنهان‌سازی توکن ثبت و برگردانده می‌شود. (نیازمند تست زنده در کروم) |
| `FR-007` | پاسخ خودکار | با فعال بودن `autoReplyEnabled`، افزونه باید پیام‌ها را با قوانین فعال (`rules`) تطبیق دهد (`keywords`، `onlyProfessor`) و با تاخیر تصادفی انسانی بین `replyDelayMinSec` و `replyDelayMaxSec` و رعایت `cooldownSec` پاسخ دهد. | Must | Implemented | در صورت تطبیق قانون و گذشت کول‌داون، پاسخ با `proposeOrScheduleReply` زمان‌بندی شود (یا در حالت امن پیش‌نویس نمایش داده شود) و `lastReplyAt` + `isReplyPending` از ارسال مضاعف جلوگیری کنند. (نیازمند تست زنده در کروم) |
| `FR-008` | پاسخ هوشمند (AI) | با فعال بودن `aiReplyEnabled` و وجود `aiApiKey`، وقتی پیام شامل `؟`/`?` باشد یا از سمت استاد باشد و حداقل ۶ کاراکتر داشته باشد، پاسخ کوتاه از Gemini یا OpenAI-compatible گرفته شود. | Should | Implemented | درخواست‌های هم‌زمان AI با `isAiRequestInFlight` قفل می‌شوند؛ `safeMode` در `proposeOrScheduleReply` اعمال می‌شود؛ خطای API در HUD نمایش داده می‌شود. (نیازمند تست زنده در کروم) |
| `FR-009` | حالت امن (Safe Mode) | در حالت `safeMode: true`، هیچ پاسخ خودکار (کلیدواژه‌ای یا AI) نباید بدون کلیک کاربر روی دکمه «ارسال» ارسال شود؛ کاربر باید بتواند پیش‌نویس را تایید یا لغو کند. | Must | Implemented | با فعال بودن `safeMode`، جعبه پیش‌نویس `#sca-draft-box` نمایش داده شده و دکمه‌های ارسال و لغو درست عمل کنند. |
| `FR-010` | خلاصه‌سازی چت با AI | کاربر باید بتواند از Popup خلاصه ساختاریافته پیام‌های کلاس (نکات مهم، تاریخ آزمون/کوئیز، تکالیف، اطلاعیه‌ها) را با AI دریافت کند. | Should | Implemented | `buildContextLines` در حالت `summary` تا ۸۰ پیام اخیر (سقف ۱۲٬۰۰۰ کاراکتر) را به مدل می‌فرستد و خروجی/خطا در `summary-box` نمایش داده می‌شود. (نیازمند تست زنده در کروم) |
| `FR-011` | ارسال سریع و HUD | کاربر باید بتواند از Popup یا پنل شناور `#sca-hud` پیام‌های سریع (مثل «حاضر استاد») را بفرستد و HUD را جابه‌جا یا جمع/باز کند. | Must | Implemented | روی دامنه‌های `vc.sharif.edu` و `*.skyroom.online` پیام با setter بومی یا `contentEditable` وارد و ارسال می‌شود؛ وضعیت واقعی یا خطا نمایش داده می‌شود. (نیازمند تست زنده در کروم) |
| `FR-012` | حفظ اتصال و Reconnect | در صورت فعال بودن، افزونه باید با شبیه‌سازی فعالیت دوره‌ای (`mousemove`) از غیرفعال شدن تب جلوگیری کند و با یافتن دکمه‌های «تلاش مجدد» / «اتصال مجدد» / `reconnect` / `retry` روی آن‌ها کلیک کند. | Should | Implemented | تاگل‌های `keepAliveEnabled` و `autoReconnectEnabled` هم در Popup و هم در Options مستقل هستند؛ اتصال مجدد فقط روی دکمه‌های قابل مشاهده انجام می‌شود. (نیازمند تست زنده در کروم) |
| `FR-013` | DOM Picker | کاربر باید بتواند با ۳ کلیک داخل صفحه (`chatContainer`، `chatInput`، `sendButton`) و امکان لغو با `Escape`، سلکتورهای سفارشی چت را ذخیره کند و observer فوراً بازنشانی شود. | Must | Implemented | انتخابگر هم از HUD و هم از Popup (`btn-dom-picker`) قابل اجرا است و ذخیره Options کلید `selectors.chatMessage` را حفظ می‌کند. (نیازمند تست زنده در کروم) |
| `FR-014` | تنظیمات پیشرفته | کاربر باید بتواند نام دانشجو، کلیدواژه‌های هشدار، کلیدواژه‌های استاد، تاخیر، کول‌داون، تنظیمات AI (شامل Base URL و System Prompt)، قوانین JSON، تلگرام و سلکتورهای DOM را ویرایش، ذخیره و به پیش‌فرض بازگرداند. | Must | Implemented | اعتبارسنجی JSON، بازه عددی (`min <= max`) و `https:` در `aiBaseUrl` فعال است؛ `aiModel` با `aiProvider` هماهنگ می‌شود؛ `professorKeywords` و تاگل‌های `keepAlive`/`autoReconnect` قابل ویرایش هستند. (نیازمند تست زنده در کروم) |
| `FR-015` | نصب و مستندسازی کاربری | کاربر باید بتواند افزونه را با Load Unpacked نصب و با راهنمای به‌روز راه‌اندازی کند. | Should | Implemented | راهنمای `README.md` دقیقاً دامنه‌ها و قابلیت‌های واقعی پروژه را پوشش دهد. |

---

## ۴. نیازمندی‌های غیرعملکردی (Non-Functional Requirements — NFR)

| شناسه | دسته | شرح نیازمندی و معیار اندازه‌گیری | وضعیت فعلی |
| --- | --- | --- | --- |
| `NFR-001` | پایداری (Reliability) | وضعیت ضبط (`recordingState`) باید در برابر خاموش/بیدار شدن Service Worker (MV3 idle termination ~30s) مقاوم باشد. | برقرار در کد (`chrome.storage.session` + چک `hasOffscreenDocument`؛ نیازمند تست زنده) |
| `NFR-002` | امنیت و حریم خصوصی (Security & Privacy) | کلیدهای حساس (`aiApiKey`، `telegramBotToken`) فقط در `chrome.storage.local` نگهداری شوند، در URL query string قرار نگیرند (برای Gemini از هدر `x-goog-api-key` استفاده شود) و در لاگ‌ها/خطاها افشا نشوند. | برقرار در کد (`x-goog-api-key`، `redactSecret`، الزام `https:` در `aiBaseUrl`) |
| `NFR-003` | حداقل مجوز (Least Privilege) | فقط مجوزها و `host_permissions`هایی در `manifest.json` باشند که واقعاً در کد مصرف می‌شوند؛ دامنه‌های سفارشی AI با `optional_host_permissions` درخواست شوند. | برقرار در کد (`alarms` و `scripting` حذف شدند؛ `optional_host_permissions` اضافه شد) |
| `NFR-004` | کارایی و منابع (Performance) | اسکریپت تزریقی نباید لگ محسوس در کلاس ایجاد کند؛ `AudioContext` نباید در هر هشدار نشت کند؛ تاریخچه چت سقف ثابت (۲٬۰۰۰ پیام) و حافظه `recentFingerprints` سقف ثابت (۵۰۰ مورد) داشته باشند. | برقرار در کد (`alertAudioCtx` مشترک + `WeakSet`؛ نیازمند تست زنده) |
| `NFR-005` | قابلیت استفاده و بومی‌سازی (Usability & RTL) | تمام UIها فارسی، راست‌به‌چپ (`dir="rtl"`) و خوانا باشند؛ فیلدهای فنی (JSON، URL، سلکتور، توکن) `dir="ltr"` باشند؛ پیام خطاها واضح و عملیاتی باشند. | مناسب (نیاز به هماهنگی پیام خطای دامنه‌ها و مدل AI) |
| `NFR-006` | انطباق با تغییرات DOM (Adaptability) | با تغییر ساختار HTML اسکای‌روم، افزونه از طریق آرایه Fallback و ابزار DOM Picker بدون تغییر کد قابل بازیابی باشد. | مناسب (با رفع مشکل جایگزینی کانتینر SPA) |
| `NFR-007` | نگهداری‌پذیری (Maintainability) | پروژه باید بدون ابزار بیلد سنگین قابل بارگذاری مستقیم در کروم باقی بماند؛ ثابت‌های مشترک (دامنه‌ها، پیام‌ها، مقادیر پیش‌فرض) بدون تکرار مدیریت شوند؛ مستندات و Changelog هماهنگ بمانند. | برقرار (`shared/constants.js`، `shared/logic.js` و مستندات کامل) |
| `NFR-008` | مدیریت خطا و مشاهده‌پذیری (Error Handling) | فراخوانی‌های شبکه (`Gemini`, `OpenAI`, `Telegram`) و `chrome.tabs.sendMessage` نباید خطا را بی‌سروصدا ببلعند؛ وضعیت خطا باید به کاربر یا `console.warn` گزارش شود. | بهبودیافته (خطای AI در HUD + وضعیت HTTP؛ خطای تلگرام با `console.warn` و `telegramOk`/`telegramError`) |
| `NFR-009` | سازگاری (Compatibility) | سازگار با Google Chrome / Chromium با Manifest V3 و APIهای استاندارد مدرن (بدون APIهای منسوخ مثل `unescape`). | برقرار در کد (`utf8ToBase64` مبتنی بر `TextEncoder`) |
| `NFR-010` | کیفیت و تست‌پذیری (Testability) | منطق‌های خالص (استخراج پیام، تطبیق قوانین، ساخت CSS path، اعتبارسنجی تنظیمات، برش تاریخچه) باید مستقل و قابل تست دستی/واحد باشند. | برقرار (`shared/logic.js` + `tests/logic.test.mjs` با `node --test`) |
| `NFR-011` | ایمنی در برابر ارسال ناخواسته (Safety) | مقدار پیش‌فرض `autoReplyEnabled=false`، `aiReplyEnabled=false` و `safeMode=true` باید همیشه حفظ شود تا کاربر به‌صورت ناخواسته در کلاس پیام ارسال نکند. | برقرار |

---

## ۵. ماتریس ردیابی (Traceability Matrix)

| نیازمندی | فایل‌های مرتبط | تسک‌های مرتبط در `TASKS.md` |
| --- | --- | --- |
| `FR-001` | `manifest.json`, `popup.js` | `TASK-101` |
| `FR-002`, `NFR-001` | `background.js`, `offscreen.js`, `popup.js`, `content.js` | `TASK-102`, `TASK-207` |
| `FR-003` | `background.js` | (برقرار — پوشش در `docs/TESTING.md`) |
| `FR-004` | `content.js` | `TASK-202`, `TASK-203` |
| `FR-005`, `NFR-009` | `background.js`, `popup.js`, `options.js` | `TASK-303`, `TASK-404` |
| `FR-006`, `NFR-004`, `NFR-008` | `content.js`, `background.js` | `TASK-205`, `TASK-304` |
| `FR-007`, `FR-008` | `content.js`, `background.js` | `TASK-204`, `TASK-302` |
| `FR-009`, `NFR-011` | `content.js`, `defaults.js` | `TASK-204` |
| `FR-010` | `background.js`, `popup.js` | `TASK-201` |
| `FR-011` | `content.js`, `popup.js` | `TASK-101`, `TASK-402` |
| `FR-012` | `content.js`, `popup.js`, `options.html` | `TASK-202`, `TASK-403` |
| `FR-013` | `content.js`, `options.js`, `defaults.js` | `TASK-206`, `TASK-402` |
| `FR-014` | `options.html`, `options.js`, `defaults.js`, `background.js` | `TASK-206`, `TASK-207`, `TASK-305`, `TASK-403` |
| `FR-015`, `NFR-007` | `README.md`, `AGENTS.md`, `docs/*`, `CHANGELOG.md`, `TASKS.md` | `TASK-001` تا `TASK-005`, `TASK-405` |
| `NFR-002`, `NFR-003` | `manifest.json`, `background.js` | `TASK-301`, `TASK-302`, `TASK-305` |
| `NFR-010` | `tests/*`, `docs/TESTING.md` | `TASK-401`, `TASK-406` |

---

## ۶. محدودیت‌ها و فرضیات

1. پروژه بدون bundler (مثل Vite/Webpack) نگه داشته می‌شود تا نصب با **Load Unpacked** ساده بماند.
2. Chrome MV3 اجازه `import` مستقیم ماژول ES را در `content_scripts` کلاسیک نمی‌دهد؛ بنابراین اشتراک کد با `defaults.js` نیازمند الگوی سازگار با MV3 (مانند فایل مشترک `shared/` یا بارگذاری کنترل‌شده) است.
3. ساختار DOM اسکای‌روم و `vc.sharif.edu` می‌تواند بین نسخه‌ها تغییر کند؛ هیچ سلکتور منفردی تضمین‌شده نیست.
4. ضبط تب با `chrome.tabCapture.getMediaStreamId` نیازمند فعال‌سازی دسترسی `activeTab` از طریق تعامل کاربر (کلیک روی آیکون افزونه) است.
