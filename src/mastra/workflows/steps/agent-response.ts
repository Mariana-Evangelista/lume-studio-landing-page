const AGENT_RESPONSE_LIMIT = 4000;

export function agentResponseText(response: unknown): string {
  if (typeof response === "string") {
    return response;
  }
  if (response && typeof response === "object" && "text" in response) {
    const text = (response as { text?: unknown }).text;
    if (typeof text === "string") {
      return text;
    }
  }
  try {
    return JSON.stringify(response);
  } catch {
    return "";
  }
}

export function agentResponseExcerpt(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "No final agent response was captured.";
  }
  return trimmed.length > AGENT_RESPONSE_LIMIT
    ? `${trimmed.slice(0, AGENT_RESPONSE_LIMIT)}\n…response truncated`
    : trimmed;
}

export function isStepLimitReached(text: string): boolean {
  return /maximum (?:number of )?steps|step limit/i.test(text);
}

type DbMessageLike = { content?: unknown };
type ResponseWithDbMessages = { response?: { dbMessages?: unknown } };

/**
 * Builds the text used to detect the agent step limit. The notice can live in a
 * reasoning part instead of the final text, so the message parts are included.
 */
export function agentResponseForDetection(response: unknown): string {
  const parts = [agentResponseText(response)];
  const messages = (response as ResponseWithDbMessages | undefined)?.response?.dbMessages;

  if (!Array.isArray(messages)) return parts.join("\n");

  for (const message of messages) {
    const content = (message as DbMessageLike | undefined)?.content;
    if (!Array.isArray(content)) continue;

    for (const part of content) {
      const text = (part as { text?: unknown } | undefined)?.text;
      if (typeof text === "string" && text.length > 0) parts.push(text);
    }
  }

  return parts.join("\n");
}
