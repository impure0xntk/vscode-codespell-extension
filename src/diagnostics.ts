import * as vscode from "vscode";
import { CodespellMatch } from "./codespell";

export class DiagnosticsManager {
  private diagnosticCollection: vscode.DiagnosticCollection;
  private documentMatches: Map<string, Map<number, CodespellMatch[]>> = new Map();

  constructor() {
    this.diagnosticCollection = vscode.languages.createDiagnosticCollection("codespell");
  }

  update(document: vscode.TextDocument, matches: CodespellMatch[]): void {
    const uri = document.uri.toString();
    const diagnostics: vscode.Diagnostic[] = [];
    const lineMatches = new Map<number, CodespellMatch[]>();

    for (const match of matches) {
      const lineIndex = Math.max(0, match.line - 1);
      const lineText = document.lineAt(lineIndex).text;

      // Find the actual position of the misspelling in the line
      const misspellingLower = match.misspelling.toLowerCase();
      const lineTextLower = lineText.toLowerCase();
      let columnIndex = lineTextLower.indexOf(misspellingLower);

      // Fallback: try case-sensitive search
      if (columnIndex === -1) {
        columnIndex = lineText.indexOf(match.misspelling);
      }

      // Fallback: search from column 0 if still not found
      if (columnIndex === -1) {
        columnIndex = 0;
      }

      const endColumn = columnIndex + match.misspelling.length;

      const range = new vscode.Range(
        new vscode.Position(lineIndex, columnIndex),
        new vscode.Position(lineIndex, endColumn)
      );

      const diagnostic = new vscode.Diagnostic(
        range,
        `Possible misspelling: "${match.misspelling}"${match.suggestion ? ` -> "${match.suggestion}"` : ""}`,
        vscode.DiagnosticSeverity.Warning
      );

      diagnostic.source = "codespell";
      diagnostic.code = {
        value: match.misspelling,
        target: vscode.Uri.parse("https://github.com/codespell-project/codespell"),
      };

      diagnostics.push(diagnostic);

      // Store matches for quick fixes
      const existing = lineMatches.get(lineIndex) || [];
      existing.push(match);
      lineMatches.set(lineIndex, existing);
    }

    this.diagnosticCollection.set(document.uri, diagnostics);
    this.documentMatches.set(uri, lineMatches);
  }

  clear(document: vscode.TextDocument): void {
    this.diagnosticCollection.delete(document.uri);
    this.documentMatches.delete(document.uri.toString());
  }

  clearAll(): void {
    this.diagnosticCollection.clear();
    this.documentMatches.clear();
  }

  getMatchesForLine(documentUri: string, line: number): CodespellMatch[] {
    const uriMatches = this.documentMatches.get(documentUri);
    if (!uriMatches) {
      return [];
    }
    return uriMatches.get(line) || [];
  }

  dispose(): void {
    this.diagnosticCollection.dispose();
    this.documentMatches.clear();
  }
}
