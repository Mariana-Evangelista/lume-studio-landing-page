const BLOCKED_DOCUMENT_ACTIONS = new Set(["delete", "unpublish", "unpublishVersion", "duplicate"]);

export function isBlockedDocumentAction(action: string | undefined): boolean {
  return action !== undefined && BLOCKED_DOCUMENT_ACTIONS.has(action);
}
