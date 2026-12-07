export function draftRemoved(
  previous: ReadonlySet<string> | null,
  next: ReadonlySet<string>,
): boolean {
  if (!previous) return false;

  for (const id of previous) {
    if (!next.has(id)) return true;
  }

  return false;
}
