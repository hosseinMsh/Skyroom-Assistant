import { DEFAULT_SETTINGS, mergeSettings } from "./defaults.js";
import {
  DEFAULT_AI_MODELS,
  DEFAULT_OPENAI_BASE_URL,
  MAX_CHAT_LOG_ENTRIES,
  MESSAGE_TYPES
} from "./shared/constants.js";
import { buildContextLines, redactSecret } from "./shared/logic.js";

const OFFSCREEN_URL = "offscreen.html";
const RECORDING_STATE_KEY = "recordingState";
const IDLE_RECORDING_STATE = {
  isRecording: false,
  tabId: null,
  startedAt: null,
  audioOnly: false
};
const recordingStateStorage = chrome.storage.session || chrome.storage.local;

async function hasOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
  });
  return existingContexts.length > 0;
}

async function setRecordingState(nextState) {
  await recordingStateStorage.set({ [RECORDING_STATE_KEY]: nextState });
}

async function resetRecordingState(prevTabId = null) {
  const nextState = { ...IDLE_RECORDING_STATE };
  await setRecordingState(nextState);
  chrome.action.setBadgeText({ text: "" });
  if (prevTabId) {
    notifyTab(prevTabId, { type: "RECORDING_STATUS", recordingState: nextState });
  }
  return nextState;
}

async function getRecordingState() {
  const data = await recordingStateStorage.get(RECORDING_STATE_KEY);
  const stored = data?.[RECORDING_STATE_KEY];
  const state = stored
    ? { ...IDLE_RECORDING_STATE, ...stored }
    : { ...IDLE_RECORDING_STATE };

  if (state.isRecording && !(await hasOffscreenDocument())) {
    return resetRecordingState(state.tabId);
  }
  return state;
}

// مقداردهی اولیه تنظیمات هنگام نصب
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["settings", "chatLogs"]);
  if (!existing.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (!existing.chatLogs) {
    await chrome.storage.local.set({ chatLogs: [] });
  }
});

async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return mergeSettings(settings);
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ["USER_MEDIA"],
    justification: "ضبط صدا و تصویر تب کلاس اسکای‌روم در پس‌زمینه"
  });
}

async function startTabRecording(tabId, audioOnly = false) {
  const currentState = await getRecordingState();
  if (currentState.isRecording) {
    return { ok: false, error: "ضبط در حال انجام است." };
  }

  try {
    await ensureOffscreenDocument();
    const streamId = await chrome.tabCapture.getMediaStreamId({
      targetTabId: tabId
    });

    const response = await chrome.runtime.sendMessage({
      target: "offscreen",
      type: "START_RECORDING",
      streamId,
      audioOnly
    });

    if (!response?.ok) {
      return { ok: false, error: response?.error || "خطا در شروع ضبط" };
    }

    const recordingState = {
      isRecording: true,
      tabId,
      startedAt: Date.now(),
      audioOnly
    };
    await setRecordingState(recordingState);

    chrome.action.setBadgeText({ text: "REC" });
    chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });

    notifyTab(tabId, { type: "RECORDING_STATUS", recordingState });
    return { ok: true, recordingState };
  } catch (err) {
    const msg = err?.message || String(err);
    if (msg.includes("activeTab") || msg.includes("invoked")) {
      return { ok: false, error: "برای شروع ضبط، روی آیکون افزونه در نوار بالای کروم کلیک کنید و از آنجا ضبط را بزنید." };
    }
    return { ok: false, error: msg };
  }
}

async function stopTabRecording() {
  const currentState = await getRecordingState();
  if (!currentState.isRecording) {
    return { ok: false, error: "ضبطی فعال نیست.", recordingState: currentState };
  }

  const prevTabId = currentState.tabId;
  try {
    await chrome.runtime.sendMessage({
      target: "offscreen",
      type: "STOP_RECORDING"
    });
    const nextState = await resetRecordingState(prevTabId);
    return { ok: true, recordingState: nextState };
  } catch (err) {
    if (!(await hasOffscreenDocument())) {
      const nextState = await resetRecordingState(prevTabId);
      return {
        ok: false,
        error: "سند ضبط بسته شده بود؛ وضعیت ضبط بازنشانی شد.",
        recordingState: nextState
      };
    }
    return { ok: false, error: err?.message || String(err) };
  }
}

function notifyTab(tabId, payload) {
  if (!tabId) return;
  chrome.tabs.sendMessage(tabId, payload).catch(() => {});
}

// فراخوانی هوش مصنوعی (Gemini یا OpenAI-compatible)
async function generateAIReply(promptText, recentMessages = [], mode = "reply") {
  const settings = await getSettings();
  if (!settings.aiApiKey) {
    return { ok: false, error: "کلید API هوش مصنوعی در تنظیمات وارد نشده است." };
  }

  const contextLines = buildContextLines(recentMessages, mode);

  const systemPrompt =
    mode === "summary"
      ? "تو یک دستیار دانشجویی هستی. چت کلاس آنلاین زیر را به فارسی، ساختاریافته و مختصر خلاصه کن: نکات مهم استاد، تاریخ امتحانات/کوئیزها، تکالیف و اطلاعیه‌ها را به صورت بولت‌پوینت جداگانه بنویس."
      : settings.aiSystemPrompt;

  const userPrompt =
    mode === "summary"
      ? `متن کامل چت کلاس:\n${contextLines}`
      : `آخرین پیام‌های چت کلاس:\n${contextLines}\n\nپیام جدید که باید به آن پاسخ دهی:\n${promptText}\n\nپاسخ کوتاه و طبیعی بنویس:`;

  try {
    if (settings.aiProvider === "gemini") {
      const model = settings.aiModel || DEFAULT_AI_MODELS.gemini;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": settings.aiApiKey
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: mode === "summary" ? 800 : 120 }
        })
      });

      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error?.message || `خطای Gemini API (${res.status})` };
      }
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("")?.trim() || "";
      return { ok: true, text };
    } else {
      const baseUrl = (settings.aiBaseUrl || DEFAULT_OPENAI_BASE_URL).replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.aiApiKey}`
        },
        body: JSON.stringify({
          model: settings.aiModel || DEFAULT_AI_MODELS.openai,
          temperature: 0.4,
          max_tokens: mode === "summary" ? 800 : 120,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        })
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error?.message || `خطای OpenAI API (${res.status})` };
      }
      const text = data?.choices?.[0]?.message?.content?.trim() || "";
      return { ok: true, text };
    }
  } catch (err) {
    return { ok: false, error: err?.message || "خطا در ارتباط با سرور هوش مصنوعی" };
  }
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(""));
}

async function sendTelegramAlert(message) {
  const settings = await getSettings();
  if (!settings.telegramEnabled || !settings.telegramBotToken || !settings.telegramChatId) {
    return { ok: false, skipped: true };
  }
  try {
    const encodedToken = encodeURIComponent(settings.telegramBotToken);
    const url = `https://api.telegram.org/bot${encodedToken}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: settings.telegramChatId,
        text: `🎓 دستیار اسکای‌روم:\n${message}`
      })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.ok === false) {
      const errMsg = redactSecret(
        data?.description || `HTTP ${res.status}`,
        settings.telegramBotToken
      );
      console.warn("[SCA Telegram] ارسال ناموفق:", errMsg);
      return { ok: false, error: errMsg };
    }
    return { ok: true };
  } catch (err) {
    const errMsg = redactSecret(err?.message || "خطای شبکه", settings.telegramBotToken);
    console.warn("[SCA Telegram] خطا در ارتباط:", errMsg);
    return { ok: false, error: errMsg };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case MESSAGE_TYPES.GET_SETTINGS: {
        const settings = await getSettings();
        sendResponse({ ok: true, settings });
        break;
      }
      case MESSAGE_TYPES.GET_RECORDING_STATE: {
        const recordingState = await getRecordingState();
        sendResponse({ ok: true, recordingState });
        break;
      }
      case "START_RECORDING_REQUEST": {
        const tabId = msg.tabId || sender.tab?.id;
        if (!tabId) {
          sendResponse({ ok: false, error: "تب اسکای‌روم پیدا نشد." });
          break;
        }
        const settings = await getSettings();
        const result = await startTabRecording(
          tabId,
          msg.audioOnly ?? settings.recordAudioOnly
        );
        sendResponse(result);
        break;
      }
      case "STOP_RECORDING_REQUEST": {
        const result = await stopTabRecording();
        sendResponse(result);
        break;
      }
      case "DOWNLOAD_RECORDING": {
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const filename = `Skyroom_Class_${timestamp}.webm`;
        chrome.downloads.download(
          {
            url: msg.url,
            filename,
            saveAs: false
          },
          () => {
            chrome.runtime.sendMessage({
              target: "offscreen",
              type: "REVOKE_BLOB_URL",
              url: msg.url
            }).catch(() => {});
          }
        );
        sendResponse({ ok: true });
        break;
      }
      case "AI_GENERATE_REPLY": {
        const res = await generateAIReply(msg.prompt, msg.recentMessages || [], msg.mode || "reply");
        sendResponse(res);
        break;
      }
      case "SHOW_NOTIFICATION": {
        chrome.notifications.create({
          type: "basic",
          iconUrl: "icons/icon128.png",
          title: msg.title || "هشدار کلاس اسکای‌روم",
          message: msg.message || "",
          priority: 2
        });
        let telegramResult = null;
        if (msg.sendTelegram) {
          telegramResult = await sendTelegramAlert(`${msg.title || "هشدار"}\n${msg.message || ""}`);
        }
        sendResponse(
          telegramResult && !telegramResult.skipped
            ? { ok: true, telegramOk: telegramResult.ok, telegramError: telegramResult.error }
            : { ok: true }
        );
        break;
      }
      case MESSAGE_TYPES.APPEND_CHAT_LOG: {
        const { chatLogs = [] } = await chrome.storage.local.get("chatLogs");
        chatLogs.push(msg.entry);
        // حداکثر ۲۰۰۰ پیام اخیر نگهداری شود
        const trimmed =
          chatLogs.length > MAX_CHAT_LOG_ENTRIES
            ? chatLogs.slice(-MAX_CHAT_LOG_ENTRIES)
            : chatLogs;
        await chrome.storage.local.set({ chatLogs: trimmed });
        sendResponse({ ok: true, count: trimmed.length });
        break;
      }
      case "EXPORT_CHAT_LOGS": {
        const { chatLogs = [] } = await chrome.storage.local.get("chatLogs");
        const content =
          msg.format === "json"
            ? JSON.stringify(chatLogs, null, 2)
            : chatLogs
                .map((m) => `[${m.time}] ${m.sender || "کاربر"}: ${m.text}`)
                .join("\n");
        const mime = msg.format === "json" ? "application/json" : "text/plain;charset=utf-8";
        const dataUrl = `data:${mime};base64,${utf8ToBase64(content)}`;
        const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        chrome.downloads.download({
          url: dataUrl,
          filename: `Skyroom_Chat_${ts}.${msg.format === "json" ? "json" : "txt"}`,
          saveAs: false
        });
        sendResponse({ ok: true, count: chatLogs.length });
        break;
      }
      case "CLEAR_CHAT_LOGS": {
        await chrome.storage.local.set({ chatLogs: [] });
        sendResponse({ ok: true });
        break;
      }
      default:
        sendResponse({ ok: false, error: "دستور ناشناخته" });
    }
  })();
  return true;
});

// اگر تب در حال ضبط بسته شد، ضبط را متوقف کن
chrome.tabs.onRemoved.addListener((tabId) => {
  (async () => {
    const state = await getRecordingState();
    if (state.isRecording && state.tabId === tabId) {
      await stopTabRecording();
    }
  })().catch(() => {});
});
