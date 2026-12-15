/**
 * Links from the editorial site into the analytics app (app.benditofantasy.com).
 *
 * The app's chat accepts a deep link `/chat?q=<question>`: it drops the
 * question into the composer, and keeps it across the Patreon sign-in if the
 * reader is not logged in yet. With `&send=1` the app sends the question by
 * itself on arrival instead of waiting for the reader (darutto/fpl-platform
 * PR 800; an app without it just prefills). The app cuts `q` at 300 characters.
 */
export const APP_ORIGIN = "https://app.benditofantasy.com";
export const APP_MAX_Q_LENGTH = 300;

export type ArticleLang = "es" | "en";

export function appChatUrl(question: string, { send = false } = {}): string {
  const q = Array.from(question.trim()).slice(0, APP_MAX_Q_LENGTH).join("");
  return `${APP_ORIGIN}/chat?q=${encodeURIComponent(q)}${send ? "&send=1" : ""}`;
}

/**
 * The app answers a bare player name with its deterministic player card, so
 * the question is just the name, in either language.
 */
export function playerQuestionUrl(name: string): string {
  return appChatUrl(name, { send: true });
}
