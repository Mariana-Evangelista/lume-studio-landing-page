export type NpmInvocation = {
  readonly command: string;
  readonly prefixArgs: readonly string[];
  readonly shell: boolean;
};

export function resolveNpmInvocation(
  options: {
    npmExecPath?: string;
    execPath?: string;
    platform?: NodeJS.Platform;
  } = {},
): NpmInvocation {
  const npmExecPath = options.npmExecPath ?? process.env.npm_execpath;
  const execPath = options.execPath ?? process.execPath;
  const platform = options.platform ?? process.platform;

  if (npmExecPath) {
    return {
      command: execPath,
      prefixArgs: [npmExecPath],
      shell: false,
    };
  }

  return {
    command: "npm",
    prefixArgs: [],
    shell: platform === "win32",
  };
}
