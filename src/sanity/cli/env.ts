import { loadEnvFile } from "node:process";

let loaded = false;

export function loadSanityEnv(): void {
  if (loaded) return;
  loaded = true;
  try {
    loadEnvFile();
  } catch {
    return;
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`${name} is required.`);
  }
  return value.trim();
}

export function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}
