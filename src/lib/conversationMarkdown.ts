import type { ChatSummary, Message } from "./types";
import { generatedImageUrl } from "./bridge";

export function conversationMarkdown(chat: ChatSummary, messages: Message[]): string {
  const title = chat.title.replace(/[\r\n]+/g, " ").trim() || "Rozmowa";
  const sections = messages.map((message) => {
    const speaker = message.role === "user" ? "Użytkownik" : message.modelId || "Asystent";
    const content = generatedImageUrl(message.content) ? "[Wygenerowany obraz]" : message.content;
    return `## ${speaker}\n\n${content}`;
  });
  return [`# ${title}`, ...sections].join("\n\n") + "\n";
}
