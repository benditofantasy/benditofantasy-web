import type { ReactNode } from "react";
import { playerQuestionUrl, type ArticleLang } from "@/lib/app-links";

interface PlayerLinkProps {
  children: ReactNode;
  /** Name sent to the app when it differs from the text shown (e.g. "Nico Jackson" → "Jackson"). */
  consulta?: string;
  lang: ArticleLang;
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return "";
}

/**
 * A player's name in an article, shown in bold, that opens the analytics app
 * with that player's summary question already loaded.
 *
 * MDX usage (first mention of each player): <Jugador>Nico Jackson</Jugador>
 */
export default function PlayerLink({ children, consulta, lang }: PlayerLinkProps) {
  const name = (consulta ?? textOf(children)).trim();
  if (!name) return <strong>{children}</strong>;

  const title =
    lang === "en"
      ? `Ask the Bendito Fantasy app about ${name}`
      : `Pregúntale a la app de Bendito Fantasy por ${name}`;

  return (
    <a
      href={playerQuestionUrl(name, lang)}
      className="player-link"
      title={title}
      target="_blank"
      rel="noopener"
    >
      <strong>{children}</strong>
    </a>
  );
}
