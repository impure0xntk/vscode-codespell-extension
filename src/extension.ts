import * as vscode from "vscode";
import { getCodespellConfig } from "./config";
import { runCodespell, CodespellResult } from "./codespell";
import { DiagnosticsManager } from "./diagnostics";
import { registerFormatting } from "./formatting";
import { registerCodeActions } from "./codeActions";

let diagnosticsManager: DiagnosticsManager;
let outputChannel: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext): void {
  outputChannel = vscode.window.createOutputChannel("Codespell");
  context.subscriptions.push(outputChannel);

  diagnosticsManager = new DiagnosticsManager();

  const run = async (document: vscode.TextDocument): Promise<void> => {
    if (document.isUntitled || document.uri.scheme !== "file") {
      return;
    }

    const config = getCodespellConfig(document.uri);
    const result = await runCodespell(document, config, outputChannel);

    if (result.error) {
      outputChannel.appendLine(`Error: ${result.error.message}`);
      return;
    }

    diagnosticsManager.update(document, result.matches);
  };

  // Register run on save
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument((doc) => {
      const config = getCodespellConfig(doc.uri);
      if (config.run === "onSave") {
        run(doc);
      }
    })
  );

  // Register run on type
  let typeTimeout: NodeJS.Timeout | undefined;
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      const config = getCodespellConfig(event.document.uri);
      if (config.run !== "onType") {
        return;
      }
      if (typeTimeout) {
        clearTimeout(typeTimeout);
      }
      typeTimeout = setTimeout(() => {
        run(event.document);
      }, 500);
    })
  );

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand("codespell.formatDocument", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }
      const { formatDocument } = await import("./formatting");
      await formatDocument(editor.document, outputChannel);
      // Re-run diagnostics after format
      run(editor.document);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("codespell.clearDiagnostics", () => {
      diagnosticsManager.clearAll();
    })
  );

  // Register formatting provider
  registerFormatting(context, outputChannel, run);

  // Register code actions
  registerCodeActions(context, diagnosticsManager);

  // Run on all open documents
  vscode.workspace.textDocuments.forEach((doc) => {
    const config = getCodespellConfig(doc.uri);
    if (config.run === "onSave") {
      // Only run on save for already open docs
    } else {
      run(doc);
    }
  });

  outputChannel.appendLine("Codespell extension activated");
}

export function deactivate(): void {
  diagnosticsManager?.dispose();
}
