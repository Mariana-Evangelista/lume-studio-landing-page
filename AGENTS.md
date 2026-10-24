# Landing Page Engine Rules

## Output format

- When asked for JSON, return ONLY valid JSON. No prose, no markdown fences.
- When a JSON schema or example is provided, follow it exactly.
- Do NOT invent new shapes (e.g. DOM trees with "type" / "children").
  Use only the fields specified in the schema/example.

## Code style

- Use Astro (.astro) for static content; React (.tsx) only for interactive islands.
- Use Tailwind classes only. Never `<style>` tags or `style=""` attributes.
- Use `react-icons` for all interface icons.

## Task planning

- Group tasks by vertical slice (hero, social proof, FAQ, form), not by layer.
- Each task must be small enough to produce one reviewable PR.

## CRITICAL: Load `mastra` skill first

Load the `mastra` skill BEFORE any Mastra work. Never rely on cached knowledge — APIs change between versions.

## Rules

- Register all agents, tools, workflows, and scorers in `src/mastra/index.ts`
- Use the `dev` and `build` scripts from `package.json` instead of running `mastra dev` / `mastra build` directly

## Resources

- [Mastra Documentation](https://mastra.ai/llms.txt)
- [Skills Discovery](https://mastra.ai/.well-known/skills/index.json)
