import {
  DEFAULT_AI_MODELS,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_OPENAI_ORIGIN,
  MAX_REPLY_MESSAGES,
  MAX_SUMMARY_CHARS,
  MAX_SUMMARY_MESSAGES,
  SUPPORTED_CLASS_HOSTS
} from "./constants.js";

export function isSupportedClassUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (SUPPORTED_CLASS_HOSTS.exact.includes(host)) return true;
    return SUPPORTED_CLASS_HOSTS.wildcardSuffixes.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

export function getDefaultModel(provider) {
  return DEFAULT_AI_MODELS[provider] || DEFAULT_AI_MODELS.gemini;
}

export function mergeSettings(defaults, stored) {
  const base = defaults && typeof defaults === "object" ? defaults : {};
  const src = stored && typeof stored === "object" ? stored : {};
  return {
    ...base,
    ...src,
    selectors: {
      ...(base.selectors && typeof base.selectors === "object" ? base.selectors : {}),
      ...(src.selectors && typeof src.selectors === "object" ? src.selectors : {})
    }
  };
}

export function buildContextLines(recentMessages, mode) {
  const safeList = Array.isArray(recentMessages) ? recentMessages : [];
  if (mode !== "summary") {
    return safeList
      .slice(-MAX_REPLY_MESSAGES)
      .map((m) => `${m.sender || "کاربر"}: ${m.text}`)
      .join("\n");
  }
  const formatted = safeList
    .slice(-MAX_SUMMARY_MESSAGES)
    .map((m) => `${m.sender || "کاربر"}: ${m.text}`);
  const kept = [];
  let totalChars = 0;
  for (let i = formatted.length - 1; i >= 0; i--) {
    const line = formatted[i];
    const nextSize = totalChars + line.length + (kept.length > 0 ? 1 : 0);
    if (nextSize > MAX_SUMMARY_CHARS && kept.length > 0) break;
    kept.push(line);
    totalChars = nextSize;
  }
  return kept.reverse().join("\n");
}

export function redactSecret(text, secret) {
  const safe = String(text || "");
  if (!secret) return safe;
  return safe.split(secret).join("[REDACTED]");
}

export function parseBoundedNumber(rawValue, { min, max, label }) {
  const trimmed = String(rawValue ?? "").trim();
  if (trimmed === "") {
    return { ok: false, error: `مقدار «${label}» نباید خالی باشد.` };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { ok: false, error: `مقدار «${label}» باید عددی بین ${min} تا ${max} باشد.` };
  }
  return { ok: true, value: num };
}

export function validateRules(parsedRules) {
  if (!Array.isArray(parsedRules)) {
    return "ساختار JSON قوانین باید یک آرایه باشد.";
  }
  for (let i = 0; i < parsedRules.length; i++) {
    const rule = parsedRules[i];
    const index = i + 1;
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
      return `قانون شماره ${index} باید یک آبجکت معتبر باشد.`;
    }
    if (typeof rule.name !== "string" || !rule.name.trim()) {
      return `قانون شماره ${index} باید فیلد متنی غیرخالی name داشته باشد.`;
    }
    if (typeof rule.enabled !== "boolean") {
      return `قانون شماره ${index} باید فیلد بولی enabled (true/false) داشته باشد.`;
    }
    if (
      !Array.isArray(rule.keywords) ||
      rule.keywords.length === 0 ||
      !rule.keywords.every((kw) => typeof kw === "string" && kw.trim().length > 0)
    ) {
      return `قانون شماره ${index} باید آرایه غیرخالی از کلیدواژه‌های متنی (keywords) داشته باشد.`;
    }
    if (typeof rule.reply !== "string" || !rule.reply.trim()) {
      return `قانون شماره ${index} باید فیلد متنی غیرخالی reply داشته باشد.`;
    }
    if (rule.onlyProfessor !== undefined && typeof rule.onlyProfessor !== "boolean") {
      return `فیلد onlyProfessor در قانون شماره ${index} باید بولی باشد.`;
    }
  }
  return null;
}

export function validateAndNormalizeBaseUrl(rawUrl) {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) {
    return { ok: true, value: DEFAULT_OPENAI_BASE_URL, origin: DEFAULT_OPENAI_ORIGIN };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "آدرس Base URL معتبر نیست." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "برای امنیت کلید API، آدرس Base URL باید با https:// شروع شود." };
  }
  return { ok: true, value: trimmed.replace(/\/$/, ""), origin: parsed.origin };
}
