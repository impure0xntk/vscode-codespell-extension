import * as vscode from "vscode";

export interface CodespellConfig {
  path: string;
  args: string[];
  run: "onType" | "onSave";
  formatOnSave: boolean;
  ignoreWords: string[];
  ignoreWordsFile: string | null;
  skip: string[];
  config: string | null;
}

const DEFAULT_CONFIG: CodespellConfig = {
  path: "codespell",
  args: [],
  run: "onSave",
  formatOnSave: false,
  ignoreWords: [],
  ignoreWordsFile: null,
  skip: [],
  config: null,
};

export function getCodespellConfig(scope?: vscode.Uri): CodespellConfig {
  const config = vscode.workspace.getConfiguration("codespell", scope);

  return {
    path: config.get<string>("path", DEFAULT_CONFIG.path),
    args: config.get<string[]>("args", DEFAULT_CONFIG.args),
    run: config.get<"onType" | "onSave">("run", DEFAULT_CONFIG.run),
    formatOnSave: config.get<boolean>("formatOnSave", DEFAULT_CONFIG.formatOnSave),
    ignoreWords: config.get<string[]>("ignoreWords", DEFAULT_CONFIG.ignoreWords),
    ignoreWordsFile: config.get<string | null>("ignoreWordsFile", DEFAULT_CONFIG.ignoreWordsFile),
    skip: config.get<string[]>("skip", DEFAULT_CONFIG.skip),
    config: config.get<string | null>("config", DEFAULT_CONFIG.config),
  };
}

export function buildCodespellArgs(
  config: CodespellConfig,
  filePath: string,
  writeFixes: boolean = false
): string[] {
  const args: string[] = [];

  if (writeFixes) {
    args.push("--write-changes");
  }

  if (config.config) {
    args.push("--config", config.config);
  }

  if (config.ignoreWords.length > 0) {
    args.push("--ignore-words-list", config.ignoreWords.join(","));
  }

  if (config.ignoreWordsFile) {
    args.push("--ignore-words", config.ignoreWordsFile);
  }

  for (const s of config.skip) {
    args.push("--skip", s);
  }

  if (filePath === "-") {
    args.push("--stdin");
  }

  args.push(...config.args);
  args.push(filePath);

  return args;
}

export function getCodespellExecutable(config: CodespellConfig): string {
  if (config.path) {
    return config.path;
  }
  return "codespell";
}
