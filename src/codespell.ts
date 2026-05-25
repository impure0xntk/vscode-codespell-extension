import * as vscode from "vscode";
import { execFile, execSync } from "child_process";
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
 * Parse codespell output line
 * Format: file:line: misspelling ==> suggestion
 * or: file:line: misspelling
 */
function parseCodespellLine(line: string): CodespellMatch | null {
  // Match: file:line: word ==> suggestion
  const regexWithSuggestion = /^(.+):(\d+):\s+(\S+)\s+==>\s+(.+)$/;
  const match = line.match(regexWithSuggestion);
  if (match) {
    return {
      file: match[1],
      line: parseInt(match[2], 10),
      column: 0,
      endColumn: 0,
      misspelling: match[3],
      suggestion: match[4].trim(),
    };
  }

  // Match: file:line: word (no suggestion)
  const regexNoSuggestion = /^(.+):(\d+):\s+(\S+)$/;
  const match2 = line.match(regexNoSuggestion);
  if (match2) {
    return {
      file: match2[1],
      line: parseInt(match2[2], 10),
      column: 0,
      endColumn: 0,
      misspelling: match2[3],
      suggestion: null,
    };
  }

  return null;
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

      const matches: CodespellMatch[] = [];
      const lines = stdout.split("\n").filter((l) => l.trim());

      for (const line of lines) {
        const match = parseCodespellLine(line);
        if (match) {
          matches.push(match);
        } else {
          outputChannel.appendLine(`[codespell] parse failed: ${line}`);
        }
      }

      outputChannel.appendLine(
        `[codespell] exit=${error?.code ?? 0} parsed=${matches.length} lines=${lines.length}`
      );
      resolve({ matches });
    });
  });
}

/**
 * Run codespell with write fixes
 */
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
