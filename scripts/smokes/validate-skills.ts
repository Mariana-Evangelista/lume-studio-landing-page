import { readdir, readFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import { validateSkillContent } from "@mastra/core/skills";

const SKILLS_DIR = join(process.cwd(), ".opencode", "skills");

async function directoryExists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!(await directoryExists(SKILLS_DIR))) {
    console.error(`❌ Diretório de skills não encontrado: ${SKILLS_DIR}`);
    process.exit(1);
  }

  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  const dirs = entries.filter((e) => e.isDirectory());

  if (dirs.length === 0) {
    console.error(`❌ Nenhuma skill encontrada em ${SKILLS_DIR}.`);
    process.exit(1);
  }

  let hasError = false;

  for (const dir of dirs) {
    const skillPath = join(SKILLS_DIR, dir.name, "SKILL.md");
    try {
      const content = await readFile(skillPath, "utf-8");
      const result = validateSkillContent({ content, directoryName: dir.name });

      if (!result.valid) {
        hasError = true;
        console.error(`❌ Skill inválida: ${dir.name}`);
        for (const error of result.errors) {
          console.error(`   - ${error}`);
        }
      } else {
        console.warn(`✅ Skill válida: ${dir.name}`);
      }
    } catch (err) {
      hasError = true;
      console.error(`❌ Falha ao ler ${skillPath}`);
      console.error(`   ${(err as Error).message}`);
    }
  }

  if (hasError) process.exit(1);

  console.warn(`\n🎉 ${dirs.length} skills validadas com sucesso.`);
}

main();