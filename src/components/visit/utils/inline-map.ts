import type { VisitMapCopy } from "../../../types/page-spec";

const TEXT_ELEMENT = /<text\b[^>]*>[\s\S]*?<\/text>/g;
const TEXT_CONTENT = /(<text\b[^>]*>)[\s\S]*?(<\/text>)$/;

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const replaceTextContent = (element: string, value: string): string =>
  element.replace(TEXT_CONTENT, `$1${escapeXml(value)}$2`);

/**
 * The map artwork ships as a static SVG whose labels are placeholders. Inline
 * it so the schematic sits directly on the page surface, then apply the
 * PageSpec accessible name and labels over the drawing instead of duplicating
 * its geometry in the component.
 */
export const inlineVisitMap = (artwork: string, map: VisitMapCopy): string => {
  const labels = [map.studioLabel, map.streetLabel, map.placeholderLabel];
  let nextLabel = 0;

  const withLabels = artwork.replace(TEXT_ELEMENT, (element) => {
    const label = labels[nextLabel];
    nextLabel += 1;

    return label === undefined ? element : replaceTextContent(element, label);
  });

  return withLabels
    .replace(/\srole="img"/, "")
    .replace(/\saria-label="[^"]*"/, "")
    .replace(
      /^<svg\b/,
      `<svg role="img" aria-label="${escapeXml(map.alt)}" class="block h-auto w-full"`,
    );
};
