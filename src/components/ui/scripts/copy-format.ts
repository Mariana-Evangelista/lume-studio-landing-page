export function formatSentenceCase(value: string): string {
  const lowerCased = value.toLocaleLowerCase();

  return lowerCased.charAt(0).toLocaleUpperCase() + lowerCased.slice(1);
}

export function formatSequenceNumber(index: number): string {
  return String(index + 1).padStart(2, "0");
}
