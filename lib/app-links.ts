/**
 * Links from the editorial site into the analytics app (app.benditofantasy.com).
 *
 * The app's chat accepts a deep link `/chat?q=<question>`: it drops the
 * question into the composer, and keeps it across the Patreon sign-in if the
 * reader is not logged in yet. The app cuts `q` at 300 characters.
 */
export const APP_ORIGIN = "https://app.benditofantasy.com";
export const APP_MAX_Q_LENGTH = 300;

export type ArticleLang = "es" | "en";

/**
 * The player question in each language. These phrasings are the ones the
 * app's deterministic router sends to the player summary ("dame un resumen
 * de Salah", "tell me about Haaland"); a bare name does not route on its own.
 */
const PLAYER_QUESTION: Record<ArticleLang, (name: string) => string> = {
  es: (name) => `dame un resumen de ${name}`,
  en: (name) => `tell me about ${name}`,
};

export function appChatUrl(question: string): string {
  const q = Array.from(question.trim()).slice(0, APP_MAX_Q_LENGTH).join("");
  return `${APP_ORIGIN}/chat?q=${encodeURIComponent(q)}`;
}

export function playerQuestionUrl(name: string, lang: ArticleLang): string {
  return appChatUrl(PLAYER_QUESTION[lang](name));
}
