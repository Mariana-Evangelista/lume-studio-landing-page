export function commandDetail(error: unknown): string {
  const value = error as { stdout?: string; stderr?: string; message?: string };
  const raw = value.stderr || value.stdout || value.message || "unknown git error";
  return (
    raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "unknown git error"
  );
}
