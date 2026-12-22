import {
  DEFAULT_AI_MODELS,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_PROFESSOR_KEYWORDS,
  DEFAULT_SELECTORS
} from "./shared/constants.js";
import { mergeSettings as mergeWithDefaults } from "./shared/logic.js";

export { DEFAULT_AI_MODELS, DEFAULT_PROFESSOR_KEYWORDS, DEFAULT_SELECTORS };

// تنظیمات پیش‌فرض دستیار هوشمند اسکای‌روم
export const DEFAULT_SETTINGS = {
  studentName: "",
  professorKeywords: [...DEFAULT_PROFESSOR_KEYWORDS],
  keepAliveEnabled: true,
  autoReconnectEnabled: true,
  autoReplyEnabled: false,
  aiReplyEnabled: false,
  safeMode: true, // در حالت امن قبل از ارسال پاسخ هوش مصنوعی تایید می‌گیرد
  replyDelayMinSec: 2,
  replyDelayMaxSec: 5,
  cooldownSec: 45,
  alertEnabled: true,
  alertSoundEnabled: true,
  alertKeywords: ["حضور", "غیاب", "حاضر", "کوئیز", "امتحان", "آزمون", "تمرین", "پروژه"],
  recordAudioOnly: false,
  // قوانین پاسخ خودکار
  rules: [
    {
      id: "rule_attendance",
      name: "حضور و غیاب",
      enabled: true,
      keywords: ["حضور", "غیاب", "حاضری", "اسمتون", "اعلام حضور"],
      reply: "حاضر استاد",
      onlyProfessor: false
    },
    {
      id: "rule_audio_check",
      name: "تست صدا و تصویر",
      enabled: true,
      keywords: ["صدام میاد", "صدای من", "صدا دارید", "تصویر دارید", "اسکرین"],
      reply: "بله استاد، صدا و تصویر واضحه",
      onlyProfessor: false
    },
    {
      id: "rule_greeting",
      name: "سلام و خسته‌نباشید",
      enabled: false,
      keywords: ["سلام به همگی", "سلام دوستان", "سلام بچه‌ها"],
      reply: "سلام استاد، وقت بخیر",
      onlyProfessor: false
    },
    {
      id: "rule_end",
      name: "پایان کلاس",
      enabled: false,
      keywords: ["خسته نباشید", "جلسه تموم", "کلاس تمام"],
      reply: "خسته نباشید استاد، ممنون",
      onlyProfessor: false
    }
  ],
  // تنظیمات هوش مصنوعی
  aiProvider: "gemini", // "gemini" | "openai"
  aiApiKey: "",
  aiModel: DEFAULT_AI_MODELS.gemini,
  aiBaseUrl: DEFAULT_OPENAI_BASE_URL,
  aiSystemPrompt:
    "تو یک دانشجوی مودب، مختصرگو و دقیق در کلاس آنلاین اسکای‌روم هستی. به سوال استاد در چت کلاس به زبان فارسی و خیلی کوتاه (حداکثر ۱ تا ۲ جمله) و طبیعی پاسخ بده. از ایموجی زیاد استفاده نکن و اگر سوال نیاز به توضیح شخصی ندارد، پاسخ علمی دقیق و کوتاه بده.",
  // اعلان تلگرام (اختیاری)
  telegramEnabled: false,
  telegramBotToken: "",
  telegramChatId: "",
  // سلکتورهای سفارشی DOM (قابل تنظیم با انتخابگر بصری داخل صفحه)
  selectors: { ...DEFAULT_SELECTORS }
};

export function mergeSettings(stored) {
  return mergeWithDefaults(DEFAULT_SETTINGS, stored);
}
