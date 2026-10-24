import { AcpAgent } from "@mastra/acp";

export function createAstroBuilder(worktreePath: string): AcpAgent {
  return new AcpAgent({
    id: "astro-builder",
    name: "Astro Builder",
    description: "Implements Astro tasks inside the provided worktree.",
    command: "cmd.exe", 
  args: ["/c", "opencode", "acp"],
    cwd: worktreePath,          
    persistSession: false,
  });
}