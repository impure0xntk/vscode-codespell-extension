# VSCode Codespell Extension Design Document

## 1. Overview

A VSCode extension that integrates [codespell](https://github.com/codespell-project/codespell) to provide spell checking and auto-fixing capabilities for source code and text files. Unlike LSP-based extensions, this extension executes the `codespell` binary directly as an external process, avoiding the complexity of running a persistent language server.

## 2. Architecture

### 2.1 Approach: CLI Execution (Non-LSP)

Most spell-checking extensions (e.g., `cspell`, `streetsidesoftware.code-spell-checker`) use LSP. However, codespell is a simple CLI tool with no LSP server. Running it via `child_process.exec/spawn` is simpler and sufficient:

- **No persistent server needed** — codespell is invoked per file/diagnostics request
- **Lower resource usage** — no long-running language server process
- **Simpler implementation** — no `vscode-languageclient` dependency for the core linting/formatting logic

The extension implements `CodeActionProvider` for quick fixes and `DocumentFormattingEditProvider` for formatting, registering these capabilities via the standard VSCode API rather than through LSP.

### 2.2 Components

```
┌─────────────────────────────────────────────┐
│              VSCode Extension               │
├─────────────────────────────────────────────┤
│  Extension Host (extension.ts)              │
│  ├── Configuration Manager                  │
│  ├── Diagnostics Provider                   │
│  │   └── runCodespell() → spawn process     │
│  ├── Code Action Provider                   │
│  │   └── Quick Fix (replace misspelling)    │
│  └── Formatting Provider                    │
│      └── formatDocument() → codespell -w    │
└──────────────────┬──────────────────────────┘
                   │ spawn
                   ▼
           ┌───────────────┐
           │ codespell CLI │
           │  (external)   │
           └───────────────┘
```

## 3. Features

### 3.1 Diagnostics (Spell Checking)

- Run `codespell` on the active document and display misspelled words as diagnostics (squiggly underlines).
- Configuration for run trigger: `onType` or `onSave`.
- Parse codespell output to extract line, column, and suggested corrections.

### 3.2 Formatting (Auto-fix)

- **Format Document Command (`codespell.formatDocument`)**: Runs `codespell -w` on the current file.
- **Format on Save**: When enabled, runs `codespell -w` before saving.

### 3.3 Code Actions (Quick Fixes)

- For each misspelling, provide a Quick Fix action to replace the word with the suggested correction.
- "Ignore word" action to add the word to the ignore list.
- "Ignore word on next line" action to add a `codespell:ignore-next-line` comment.

### 3.4 Changed Lines Optimization

- When saving, compare the document content before and after the edit to identify changed line ranges.
- Run `codespell` on the full file but only apply `-w` changes to lines that were actually modified by the user (not just codespell's own fixes).
- This is implemented by running codespell, parsing the diff, and intersecting with the user's edit history stored via `onDidChangeTextDocument`.

## 4. Configuration

| Setting | Type | Default | Description |
|---|---|---|---|
| `codespell.path` | `string[]` | `[]` | Path to the codespell binary. Empty = search PATH. |
| `codespell.args` | `string[]` | `[]` | Additional arguments passed to codespell (e.g., `["--skip=*.txt"]`). |
| `codespell.run` | `"onType" \| "onSave"` | `"onSave"` | When to run spell checking. |
| `codespell.formatOnSave` | `boolean` | `false` | Run `codespell -w` on save. |
| `codespell.ignoreWords` | `string[]` | `[]` | Words to ignore (equivalent to `-L`). |
| `codespell.ignoreWordsFile` | `string \| null` | `null` | Path to ignore words file (equivalent to `-I`). |
| `codespell.skip` | `string[]` | `[]` | Files/directories to skip (equivalent to `--skip`). |
| `codespell.config` | `string \| null` | `null` | Path to codespell config file (equivalent to `--config`). |

## 5. Commands

| Command | Title |
|---|---|
| `codespell.checkDocument` | Check Document for Misspellings |
| `codespell.formatDocument` | Fix All Misspellings |
| `codespell.clearDiagnostics` | Clear All Spell Check Diagnostics |

## 6. Output Parsing

Codespell output format:
```
file.txt:10: wrod ==> word
```
- `file`: File path
- `10`: Line number
- `wrod`: Misspelled word
- `word`: Suggestion (comma-separated if multiple)

Multiple suggestions:
```
file.txt:10: fiel ==> feel, field, file, phial
```
In this case, multiple Quick Fix options are presented. Auto-format (`-w`) will pick the first suggestion.

## 7. Implementation Details

### 7.1 File Structure

```
vscode-codespell-extension/
├── flake.nix
├── flake.lock
├── package.json
├── tsconfig.json
├── src/
│   ├── extension.ts          # Entry point, registration
│   ├── codespell.ts          # CLI invocation, output parsing
│   ├── diagnostics.ts        # Diagnostics collection management
│   ├── formatting.ts         # Format on save, format document
│   ├── codeActions.ts        # Quick fix providers
│   ├── config.ts             # Configuration reading
│   └── rangeOptimizer.ts     # Changed-lines-only optimization
├── test/
│   └── fixtures/
│       └── sample.txt
└── .gitignore
```

### 7.2 Nix Integration

Development environment via `flake.nix`:
- Node.js + npm
- TypeScript
- codespell (Python)
- VSCE for packaging

## 8. References

- [codespell GitHub](https://github.com/codespell-project/codespell)
- [VSCode Extension API](https://code.visualstudio.com/api)
- [VSCode Linting Guide](https://code.visualstudio.com/api/language-extensions/programmatic-language-features#providing-diagnostics)
- [CSpell Extension (Reference)](https://github.com/streetsidesoftware/vscode-spell-checker)
