import Anthropic from "@anthropic-ai/sdk";
import { mark } from "../i18n/core";

export const MODEL = "claude-opus-5-6";

/** Dollars per million tokens, used only for the cost estimate on the admin page. */
const PRICE = { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 };
export type Tokens = { input_tokens: number; cache_read_tokens: number; cache_write_tokens: number; output_tokens: number };
export const cost = (t: Tokens) =>
  (t.input_tokens * PRICE.input + t.cache_read_tokens * PRICE.cacheRead + t.cache_write_tokens * PRICE.cacheWrite + t.output_tokens * PRICE.output) / 1e6;

/** Without a key the assistant pages explain what's missing instead of failing. */
export const assistantReady = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE);

let shared: Anthropic | undefined;
export const claude = () => (shared ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));

/** What to tell the person when the model service fails. The real error goes to the server log. */
export function sorry(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return mark("The assistant's key isn't working. Let Kilter support know.");
  if (e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && Number(e.status) >= 500)) return mark("The assistant is busy right now. Try again in a minute.");
  return mark("Something went wrong and the answer was lost. Try again.");
}
