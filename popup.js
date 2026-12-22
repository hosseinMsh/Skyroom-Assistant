import { mergeSettings } from "./defaults.js";
import { MESSAGE_TYPES } from "./shared/constants.js";
import { isSupportedClassUrl } from "./shared/logic.js";

let settings = mergeSettings();
let recordingState = { isRecording: false, startedAt: null };
let timerInterval = null;

const $ = (id) => document.getElementById(id);

function showStatus(msg) {
  $("status-msg").textContent = msg;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function updateTimer() {
  if (!recordingState.isRecording || !recordingState.startedAt) {
    $("rec-timer").textContent = "00:00";
    return;
  }
  const secs = Math.floor((Date.now() - recordingState.startedAt) / 1000);
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  $("rec-timer").textContent = `${m}:${s}`;
}

function renderState() {
  $("chk-auto-reply").checked = Boolean(settings.autoReplyEnabled);
  $("chk-ai-reply").checked = Boolean(settings.aiReplyEnabled);
  $("chk-safe-mode").checked = Boolean(settings.safeMode);
  $("chk-keep-alive").checked = Boolean(settings.keepAliveEnabled);
  $("chk-auto-reconnect").checked = Boolean(settings.autoReconnectEnabled);
  $("chk-alert").checked = Boolean(settings.alertEnabled);
  $("chk-audio-only").checked = Boolean(settings.recordAudioOnly);

  const recBtn = $("btn-rec-toggle");
  const dot = $("rec-dot");
  if (recordingState.isRecording) {
    recBtn.textContent = "⏹ توقف و ذخیره فایل ضبط‌شده";
    recBtn.className = "btn danger";
    dot.classList.add("rec");
  } else {
    recBtn.textContent = "⏺ شروع ضبط کلاس";
    recBtn.className = "btn primary";
    dot.classList.remove("rec");
  }
  updateTimer();
}

async function saveSettings() {
  await chrome.storage.local.set({ settings });
}

async function init() {
  const data = await chrome.storage.local.get(["settings", "chatLogs"]);
  settings = mergeSettings(data.settings);
  $("chat-count").textContent = `${(data.chatLogs || []).length} پیام`;

  const rec = await chrome.runtime.sendMessage({ type: "GET_RECORDING_STATE" });
  if (rec?.recordingState) recordingState = rec.recordingState;

  renderState();
  timerInterval = setInterval(updateTimer, 1000);

  $("open-options").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  $("btn-rec-toggle").addEventListener("click", async () => {
    if (recordingState.isRecording) {
      const res = await chrome.runtime.sendMessage({ type: "STOP_RECORDING_REQUEST" });
      if (res?.ok) {
        recordingState = res.recordingState || { isRecording: false, startedAt: null };
        renderState();
        showStatus("ضبط متوقف شد و دانلود فایل شروع شد ✓");
      } else {
        if (res?.recordingState) {
          recordingState = res.recordingState;
          renderState();
        }
        showStatus(res?.error || "خطا در توقف ضبط");
      }
    } else {
      const tab = await getActiveTab();
      if (!tab?.id || !isSupportedClassUrl(tab.url)) {
        showStatus("لطفاً ابتدا وارد تب کلاس vc.sharif.edu یا skyroom.online شوید.");
        return;
      }
      const res = await chrome.runtime.sendMessage({
        type: "START_RECORDING_REQUEST",
        tabId: tab.id,
        audioOnly: settings.recordAudioOnly
      });
      if (res?.ok) {
        recordingState = res.recordingState;
        renderState();
        showStatus("ضبط کلاس با موفقیت آغاز شد ✓");
      } else {
        showStatus(res?.error || "خطا در شروع ضبط");
      }
    }
  });

  $("chk-audio-only").addEventListener("change", async (e) => {
    settings.recordAudioOnly = e.target.checked;
    await saveSettings();
  });

  $("chk-auto-reply").addEventListener("change", async (e) => {
    settings.autoReplyEnabled = e.target.checked;
    await saveSettings();
    showStatus(settings.autoReplyEnabled ? "پاسخ خودکار فعال شد" : "پاسخ خودکار غیرفعال شد");
  });

  $("chk-ai-reply").addEventListener("change", async (e) => {
    if (e.target.checked && !settings.aiApiKey) {
      e.target.checked = false;
      showStatus("ابتدا کلید API را در تنظیمات (⚙️) وارد کنید.");
      return;
    }
    settings.aiReplyEnabled = e.target.checked;
    await saveSettings();
  });

  $("chk-safe-mode").addEventListener("change", async (e) => {
    settings.safeMode = e.target.checked;
    await saveSettings();
  });

  $("chk-keep-alive").addEventListener("change", async (e) => {
    settings.keepAliveEnabled = e.target.checked;
    await saveSettings();
  });

  $("chk-auto-reconnect").addEventListener("change", async (e) => {
    settings.autoReconnectEnabled = e.target.checked;
    await saveSettings();
  });

  $("chk-alert").addEventListener("change", async (e) => {
    settings.alertEnabled = e.target.checked;
    await saveSettings();
  });

  document.querySelectorAll(".quick-msg").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tab = await getActiveTab();
      if (!tab?.id || !isSupportedClassUrl(tab.url)) {
        showStatus("ابتدا تب کلاس vc.sharif.edu یا skyroom.online را باز کنید.");
        return;
      }
      const res = await chrome.tabs
        .sendMessage(tab.id, { type: "SEND_QUICK_CHAT", text: btn.dataset.msg })
        .catch(() => null);
      showStatus(res?.ok ? "پیام ارسال شد ✓" : "کادر چت پیدا نشد؛ از تنظیم المان چت استفاده کنید.");
    });
  });

  $("btn-dom-picker").addEventListener("click", async () => {
    const tab = await getActiveTab();
    if (!tab?.id || !isSupportedClassUrl(tab.url)) {
      showStatus("ابتدا تب کلاس vc.sharif.edu یا skyroom.online را باز کنید.");
      return;
    }
    const res = await chrome.tabs
      .sendMessage(tab.id, { type: MESSAGE_TYPES.START_DOM_PICKER })
      .catch(() => null);
    if (res?.ok) {
      window.close();
    } else {
      showStatus("امکان فعال‌سازی انتخابگر در این تب نیست؛ صفحه کلاس را تازه‌سازی کنید.");
    }
  });

  $("btn-export-txt").addEventListener("click", async () => {
    const res = await chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.EXPORT_CHAT_LOGS,
      format: "txt"
    });
    showStatus(`فایل TXT تاریخچه (${res?.count || 0} پیام) دانلود شد ✓`);
  });

  $("btn-export-json").addEventListener("click", async () => {
    const res = await chrome.runtime.sendMessage({
      type: MESSAGE_TYPES.EXPORT_CHAT_LOGS,
      format: "json"
    });
    showStatus(`فایل JSON تاریخچه (${res?.count || 0} پیام) دانلود شد ✓`);
  });

  $("btn-clear-logs").addEventListener("click", async () => {
    if (!window.confirm("آیا از پاک کردن کامل تاریخچه چت مطمئن هستید؟")) return;
    await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.CLEAR_CHAT_LOGS });
    $("chat-count").textContent = "0 پیام";
    $("summary-box").textContent = "";
    $("summary-box").classList.add("hidden");
    showStatus("تاریخچه چت پاک شد ✓");
  });

  $("btn-ai-summary").addEventListener("click", async () => {
    const { chatLogs = [] } = await chrome.storage.local.get("chatLogs");
    if (chatLogs.length === 0) {
      showStatus("هنوز پیامی در چت ثبت نشده است.");
      return;
    }
    showStatus("در حال خلاصه‌سازی چت با هوش مصنوعی...");
    const res = await chrome.runtime.sendMessage({
      type: "AI_GENERATE_REPLY",
      recentMessages: chatLogs.slice(-80),
      mode: "summary"
    });
    if (res?.ok && res.text) {
      $("summary-box").textContent = res.text;
      $("summary-box").classList.remove("hidden");
      showStatus("خلاصه کلاس آماده شد ✓");
    } else {
      showStatus(res?.error || "خطا در خلاصه‌سازی");
    }
  });
}

init();
