import * as vscode from "vscode";
import { DiagnosticsManager } from "./diagnostics";

export function registerCodeActions(
  context: vscode.ExtensionContext,
  diagnosticsManager: DiagnosticsManager
): void {
  const codeActionProvider = vscode.languages.registerCodeActionsProvider(
    { pattern: "**" },
    {
      provideCodeActions(
        document: vscode.TextDocument,
        range: vscode.Range | vscode.Selection,
        context: vscode.CodeActionContext,
        _token: vscode.CancellationToken
      ): vscode.CodeAction[] {
        const actions: vscode.CodeAction[] = [];

        for (const diagnostic of context.diagnostics) {
          if (diagnostic.source !== "codespell") {
            continue;
          }

          // Extract misspelling from diagnostic message
          const match = diagnostic.message.match(/misspelling: "([^"]+)"/);
          if (!match) {
            continue;
          }
          const misspelling = match[1];

          // Extract suggestion if available
          const suggestionMatch = diagnostic.message.match(/-> "([^"]+)"/);
          const suggestion = suggestionMatch ? suggestionMatch[1] : null;

          // Add "Replace with suggestion" action
          if (suggestion) {
            const replaceAction = new vscode.CodeAction(
              `Replace "${misspelling}" with "${suggestion}"`,
              vscode.CodeActionKind.QuickFix
            );
            replaceAction.diagnostics = [diagnostic];
            replaceAction.edit = new vscode.WorkspaceEdit();
            replaceAction.edit.replace(document.uri, diagnostic.range, suggestion);
            actions.push(replaceAction);
          }

          // Add "Add to ignore list" action
          const ignoreAction = new vscode.CodeAction(
            `Ignore "${misspelling}" in workspace`,
            vscode.CodeActionKind.QuickFix
          );
          ignoreAction.diagnostics = [diagnostic];
          ignoreAction.command = {
            command: "codespell.addToIgnoreList",
            title: "Add to ignore list",
            arguments: [misspelling],
          };
          actions.push(ignoreAction);

          // Add "Add inline ignore" action
          const inlineIgnoreAction = new vscode.CodeAction(
            `Add inline ignore for "${misspelling}"`,
            vscode.CodeActionKind.QuickFix
          );
          inlineIgnoreAction.diagnostics = [diagnostic];
          inlineIgnoreAction.command = {
            command: "codespell.addInlineIgnore",
            title: "Add inline ignore",
            arguments: [document, diagnostic.range.end, misspelling],
          };
          actions.push(inlineIgnoreAction);
        }

        return actions;
      },
    },
    {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }
  );

  context.subscriptions.push(codeActionProvider);

  // Register command to add word to ignore list
  context.subscriptions.push(
    vscode.commands.registerCommand("codespell.addToIgnoreList", async (word: string) => {
      const config = vscode.workspace.getConfiguration("codespell");
      const ignoreWords = config.get<string[]>("ignoreWords", []);

      if (!ignoreWords.includes(word)) {
        ignoreWords.push(word);
        await config.update("ignoreWords", ignoreWords, vscode.ConfigurationTarget.Workspace);
        vscode.window.showInformationMessage(`Added "${word}" to codespell ignore list`);
      }
    })
  );

  // Register command to add inline ignore
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "codespell.addInlineIgnore",
      async (document: vscode.TextDocument, position: vscode.Position, word: string) => {
        const edit = new vscode.WorkspaceEdit();
        const line = document.lineAt(position.line);
        const lineEnd = line.range.end;
        const text = document.getText();

        // Find the end of the line and add inline ignore
        const newText = `  # codespell:ignore ${word}`;
        edit.insert(document.uri, lineEnd, newText);

        await vscode.workspace.applyEdit(edit);
      }
    )
  );
}
