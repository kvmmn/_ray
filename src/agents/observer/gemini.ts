import type { DayBrief, ObserverModel } from "./types";

/** Default open Gemma on Google AI Studio free tier (override with GEMINI_MODEL). */
export const DEFAULT_GEMINI_OBSERVER_MODEL = "gemma-3-4b-it";

export type GeminiFetch = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

export type GeminiObserverOptions = {
  apiKey: string;
  /** Model id under generativelanguage.googleapis.com (default Gemma 3 4B). */
  model?: string;
  fetch?: GeminiFetch;
  id?: string;
};

export class GeminiObserverConfigError extends Error {
  readonly code = "gemini_observer_config" as const;
  constructor(message: string) {
    super(message);
    this.name = "GeminiObserverConfigError";
  }
}

export class GeminiObserverRequestError extends Error {
  readonly code = "gemini_observer_request" as const;
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "GeminiObserverRequestError";
    this.status = status;
  }
}

export function resolveGeminiApiKey(
  explicit?: string,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const key =
    explicit?.trim() ||
    env.GEMINI_API_KEY?.trim() ||
    env.GOOGLE_API_KEY?.trim();
  return key || undefined;
}

function buildPrompt(brief: DayBrief): string {
  return [
    "تو ناظر زندگی ری هستی. فقط از روی خلاصه‌ی رخدادها یک پاراگراف کوتاه فارسی بنویس.",
    "عدد تازه‌ای اختراع نکن؛ اگر چیزی در خلاصه نیست نگو.",
    "بدون عنوان، بدون بولت؛ فقط روایت.",
    "",
    `تاریخ: ${brief.date}`,
    `mediumها: ${brief.mediumIds.join(", ") || "—"}`,
    `ضربان: ${brief.heartbeats}، تماس: ${brief.contacts}، جابه‌جایی ژن: ${brief.geneShifts}، مرگ: ${brief.deaths}، روز آرام: ${brief.quietDays}`,
    "برجستگی‌ها:",
    ...brief.highlights.map((h) => `- ${h}`),
  ].join("\n");
}

function extractText(payload: unknown): string {
  const root = payload as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const parts = root.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) {
    throw new GeminiObserverRequestError("Empty Gemini response");
  }
  return text;
}

/**
 * Observer model using Google AI Studio / Gemini API (free tier).
 * Prefers an open Gemma model id; override with `GEMINI_MODEL`.
 */
export function createGeminiObserverModel(
  options: GeminiObserverOptions,
): ObserverModel {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new GeminiObserverConfigError("GEMINI_API_KEY is required");
  }
  const model =
    options.model?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_OBSERVER_MODEL;
  const fetchImpl = options.fetch ?? (fetch as GeminiFetch);
  const id = options.id ?? `gemini:${model}`;

  return {
    id,
    async narrate(brief: DayBrief): Promise<string> {
      const url =
        `https://generativelanguage.googleapis.com/v1beta/models/` +
        `${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: buildPrompt(brief) }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 512,
          },
        }),
      });
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 400);
        throw new GeminiObserverRequestError(
          `Gemini generateContent failed (${res.status}): ${detail}`,
          res.status,
        );
      }
      return extractText(await res.json());
    },
  };
}

/** Build a live Gemini Observer when a key is available. */
export function resolveObserverModel(input?: {
  apiKey?: string;
  model?: string;
  fetch?: GeminiFetch;
}): ObserverModel {
  const key = resolveGeminiApiKey(input?.apiKey);
  if (!key) {
    throw new GeminiObserverConfigError(
      "No GEMINI_API_KEY; use createMockObserverModel for offline / CI",
    );
  }
  return createGeminiObserverModel({
    apiKey: key,
    model: input?.model,
    fetch: input?.fetch,
  });
}
