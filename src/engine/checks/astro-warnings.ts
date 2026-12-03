const ROUTER_MARKER = "[router]";
const COLLISION_PATTERNS = [
  /defined in both/i,
  /A static route cannot be defined more than once/i,
  /collision will result in a hard error/i,
];

/**
 * Astro reports duplicate routes as warnings today; a future release turns
 * them into a hard error. The build gate fails on them so a task cannot merge
 * a route that will break the next upgrade.
 */
export function findAstroRouteCollisions(output: string): string[] {
  const collisions = new Set<string>();

  for (const line of output.split(/\r?\n/)) {
    if (!line.includes(ROUTER_MARKER)) continue;
    if (!COLLISION_PATTERNS.some((pattern) => pattern.test(line))) continue;
    collisions.add(line.trim());
  }

  return [...collisions];
}
