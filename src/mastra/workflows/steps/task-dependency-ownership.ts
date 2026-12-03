type OwnedTask = {
  id: string;
  files: { owned: readonly string[] };
};

type OwnedTasksFile = {
  tasks: readonly OwnedTask[];
};

const DEPENDENCY_FILES = new Set(["package.json", "package-lock.json"]);

export function taskOwnsDependencyFiles(tasks: OwnedTasksFile, taskId: string): boolean {
  const task = tasks.tasks.find((entry) => entry.id === taskId);
  if (!task) return false;

  return task.files.owned.some((file) => DEPENDENCY_FILES.has(file.replaceAll("\\", "/")));
}
