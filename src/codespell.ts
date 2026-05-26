import * as vscode from "vscode";
import { execFile, execSync, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { CodespellConfig, buildCodespellArgs, getCodespellExecutable } from "./config";

export interface CodespellMatch {
  file: string;
  line: number;
  column: number;
  endColumn: number;
  misspelling: string;
  suggestion: string | null;
}

export interface CodespellResult {
  matches: CodespellMatch[];
  error?: Error;
}

/**
 * Parse codespell output in two possible formats:
 *
 * File mode (single-line):
 *   "file:line: misspelling ==> suggestion"
 *
 * Stdin/terminal mode (single-line, line number only):
 *   "line: misspelling ==> suggestion"
 *
 * Stdin/terminal mode (two-line):
 *   "line: full text containing misspelling"
 *   "\tmisspelling ==> suggestion"
 */
export function parseCodespellOutput(
  stdout: string,
  isStdinMode: boolean = false
): CodespellMatch[] {
  const matches: CodespellMatch[] = [];
  const lines = stdout.split("\n");

  // File mode single-line: file:line: word ==> suggestion (file has path separators)
  const regexFileSingle = /^(.+):(\d+):\s+(\S+)\s+==>\s+(.+)$/;
  // Stdin mode single-line: "line: word ==> suggestion" (line is numeric only)
  const regexStdinSingle = /^(\d+):\s+(\S+)\s+==>\s+(.+)$/;
  // Two-line first line: "line: text" (no "==>" on this line)
  const regexLineHeader = /^(.+):(\d+):\s+.+$/;
  // Two-line second line (starts with tab): \tword ==> suggestion
  const regexSuggestion = /^\t(\S+)\s+==>\s+(.+)$/;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    if (isStdinMode) {
      // Stdin mode: try "line: misspelling ==> suggestion"
      const m = line.match(regexStdinSingle);
      if (m) {
        matches.push({
          file: "-",
          line: parseInt(m[1], 10),
          column: 0,
          endColumn: 0,
          misspelling: m[2],
          suggestion: m[3].trim(),
        });
        i++;
        continue;
      }
    }

    // Try file-mode single-line: file:line: misspelling ==> suggestion
    const m1 = line.match(regexFileSingle);
    if (m1) {
      matches.push({
        file: m1[1],
        line: parseInt(m1[2], 10),
        column: 0,
        endColumn: 0,
        misspelling: m1[3],
        suggestion: m1[4].trim(),
      });
      i++;
      continue;
    }

    // Try two-line format: header line must NOT contain "==>"
    if (!line.includes("==>")) {
      const m2 = line.match(regexLineHeader);
      if (m2 && i + 1 < lines.length) {
        const m3 = lines[i + 1].match(regexSuggestion);
        if (m3) {
          matches.push({
            file: m2[1],
            line: parseInt(m2[2], 10),
            column: 0,
            endColumn: 0,
            misspelling: m3[1],
            suggestion: m3[2].trim(),
          });
          i += 2;
          continue;
        }
      }
    }

    i++;
  }

  return matches;
}

/**
 * Get changed lines for a document (if supported)
 */
function getChangedLines(document: vscode.TextDocument): Set<number> | null {
  // VS Code doesn't directly expose changed lines, but we can use git diff
  // For now, return null to indicate we should check the whole file
  // This could be enhanced with git integration
  return null;
}

/**
 * Run codespell on a document
 */
export async function runCodespell(
  document: vscode.TextDocument,
  config: CodespellConfig,
  outputChannel: vscode.OutputChannel
): Promise<CodespellResult> {
  const executable = getCodespellExecutable(config);
  const args = buildCodespellArgs(config, document.fileName);

  outputChannel.appendLine(`Running: ${executable} ${args.join(" ")}`);

  return new Promise((resolve) => {
    execFile(executable, args, { timeout: 30000 }, (error, stdout, stderr) => {
      // codespell returns:
      //   0 (EX_OK)      - no misspellings found
      //   65 (EX_DATAERR) - misspellings found (successfully processed)
      //   64 (EX_USAGE)   - usage error
      //   78 (EX_CONFIG)  - config error
      // Treat exit code 65 as success with results, only error on other non-zero codes
      if (error && error.code !== 0 && error.code !== 65) {
        resolve({
          matches: [],
          error: new Error(stderr || error.message),
        });
        return;
      }

      const matches = parseCodespellOutput(stdout);

      outputChannel.appendLine(
        `[codespell] exit=${error?.code ?? 0} parsed=${matches.length}`
      );
      resolve({ matches });
    });
  });
}

/**
 * Run codespell on text content via stdin (for unsaved/typing documents)
 * Uses spawn for reliable stdin piping.
 */
export async function runCodespellOnDocument(
  document: vscode.TextDocument,
  config: CodespellConfig,
  outputChannel: vscode.OutputChannel
): Promise<CodespellResult> {
  const executable = getCodespellExecutable(config);
  const args = buildCodespellArgs(config, "-");

  outputChannel.appendLine(`Running (stdin): ${executable} ${args.join(" ")}`);

  const documentText = document.getText();

  return new Promise((resolve) => {
    const child = spawn(executable, args);
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data: Buffer) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });

    child.on("close", (code: number | null) => {
      if (code !== 0 && code !== 65) {
        resolve({
          matches: [],
          error: new Error(stderr || `codespell exited with code ${code}`),
        });
        return;
      }

      // Parse in stdin mode to handle "line: word ==> suggestion" format
      const matches = parseCodespellOutput(stdout, true);
      // Normalize file paths to actual document
      for (const match of matches) {
        match.file = document.fileName;
      }

      outputChannel.appendLine(
        `[codespell stdin] exit=${code ?? 0} parsed=${matches.length}`
      );
      resolve({ matches });
    });

    child.on("error", (err: Error) => {
      resolve({
        matches: [],
        error: err,
      });
    });

    // Write document content to stdin and end
    child.stdin.write(documentText);
    child.stdin.end();
  });
}
export async function runCodespellWriteFixes(
  document: vscode.TextDocument,
  config: CodespellConfig,
  outputChannel: vscode.OutputChannel
): Promise<CodespellResult> {
  const executable = getCodespellExecutable(config);
  const args = buildCodespellArgs(config, document.fileName, true);

  outputChannel.appendLine(`Running: ${executable} ${args.join(" ")}`);

  return new Promise((resolve) => {
    execFile(executable, args, { timeout: 30000 }, (error, stdout, stderr) => {
      // --write-changes still returns 65 after fixing misspellings (files were modified)
      if (error && error.code !== 0 && error.code !== 65) {
        resolve({
          matches: [],
          error: new Error(stderr || error.message),
        });
        return;
      }

      resolve({ matches: [] });
    });
  });
}

/**
 * Run codespell on specific lines only (optimization)
 * Creates a temporary file with only the changed lines
 */
export async function runCodespellOnLines(
  document: vscode.TextDocument,
  config: CodespellConfig,
  outputChannel: vscode.OutputChannel,
  lines: Set<number>
): Promise<CodespellResult> {
  // For now, fall back to full file check
  // A more sophisticated implementation could use --stdin or temp files
  return runCodespell(document, config, outputChannel);
}
