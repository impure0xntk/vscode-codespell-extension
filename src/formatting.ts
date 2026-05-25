import * as vscode from "vscode";
import { getCodespellConfig } from "./config";
import { runCodespellWriteFixes } from "./codespell";

export function registerFormatting(
  context: vscode.ExtensionContext,
  outputChannel: vscode.OutputChannel,
  onFormatComplete?: (document: vscode.TextDocument) => void
): void {
  // Register document formatting provider
  const formattingProvider = vscode.languages.registerDocumentFormattingEditProvider(
    { pattern: "**" },
    {
      async provideDocumentFormattingEdits(
        document: vscode.TextDocument,
        _options: vscode.FormattingOptions,
        _token: vscode.CancellationToken
      ): Promise<vscode.TextEdit[]> {
        const config = getCodespellConfig(document.uri);

        if (!config.formatOnSave) {
          return [];
        }

        const edits = await formatDocument(document, outputChannel);
        return edits;
      },
    }
  );

  context.subscriptions.push(formattingProvider);
}

export async function formatDocument(
  document: vscode.TextDocument,
  outputChannel: vscode.OutputChannel
): Promise<vscode.TextEdit[]> {
  const config = getCodespellConfig(document.uri);

  // Save document first if needed
  if (document.isDirty) {
    await document.save();
  }

  // Run codespell with --write-changes
  const result = await runCodespellWriteFixes(document, config, outputChannel);

  if (result.error) {
    outputChannel.appendLine(`Format error: ${result.error.message}`);
    return [];
  }

  // Re-read the file to get the formatted content
  // Since codespell modifies the file in place, we need to reload
  const fullRange = new vscode.Range(
    document.positionAt(0),
    document.positionAt(document.getText().length)
  );

  // Return empty edits since codespell modifies the file directly
  // The file will be reloaded by VS Code
  return [];
}
