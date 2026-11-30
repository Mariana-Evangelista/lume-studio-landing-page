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
  return /maximum (?:number of )?steps/i.test(text);
}
