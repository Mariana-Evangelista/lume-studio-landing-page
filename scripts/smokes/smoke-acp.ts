import "dotenv/config";
import { AcpAgent } from "@mastra/acp";

const agent = new AcpAgent({
  id: "smoke",
  name: "Smoke",
  description: "ACP smoke test",
  command: "cmd.exe", 
  args: ["/c", "opencode", "acp"],
  cwd: process.cwd(),
  persistSession: false
});

const res = await agent.generate("Say 'ok' and nothing else.");
console.warn("Resposta:", res.text);
