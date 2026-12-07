export function publishedRevisionChanged(
  previous: ReadonlyMap<string, string> | null | undefined,
  next: ReadonlyMap<string, string>,
): boolean {
  if (!previous) return false;
  if (previous.size !== next.size) return true;

  for (const [id, revision] of next) {
    if (previous.get(id) !== revision) return true;
  }

  return false;
}
