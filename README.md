# Codespell for Visual Studio Code

A Visual Studio Code extension that integrates
[codespell](https://github.com/codespell-project/codespell) to provide spell
checking and auto-fixing capabilities for source code and text files.

Unlike LSP-based spell checkers, this extension runs the `codespell` binary
directly as an external process — no persistent language server required.

## Features

- **Spell checking** — Highlights misspelled words as diagnostics (squiggly underlines) using codespell.
- **Quick fixes** — Replace a misspelled word with the suggested correction via code actions.
- **Auto-fix on save** — Optionally run `codespell -w` automatically when saving a file.
- **Format document** — Fix all misspellings in the current document with a single command.
- **Ignore words** — Add words to an ignore list via quick fix actions or configuration.
- **Changed-lines optimization** — When formatting on save, only applies fixes to lines modified by the user.

## Requirements

- [codespell](https://github.com/codespell-project/codespell) must be installed and available on your `PATH`, or configured via `codespell.path`.

Install codespell with pip:

```bash
pip install codespell
```

## Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and type "Codespell":

| Command | Title |
|---|---|
| `codespell.formatDocument` | Fix all misspellings |
| `codespell.clearDiagnostics` | Clear diagnostics |

## Configuration

| Setting | Type | Default | Description |
|---|---|---|---|
| `codespell.path` | `string` | `"codespell"` | Path to a custom `codespell` executable. |
| `codespell.args` | `string[]` | `[]` | Additional command-line arguments (e.g., `["--skip=*.txt"]`). |
| `codespell.run` | `"onType" \| "onSave"` | `"onSave"` | When to run spell checking. |
| `codespell.formatOnSave` | `boolean` | `false` | Run `codespell -w` on save. |
| `codespell.ignoreWords` | `string[]` | `[]` | Words to ignore (equivalent to `-L` flag). |
| `codespell.ignoreWordsFile` | `string \| null` | `null` | Path to ignore words file (equivalent to `-I` flag). |
| `codespell.skip` | `string[]` | `[]` | Files/directories to skip (equivalent to `--skip` flag). |
| `codespell.config` | `string \| null` | `null` | Path to codespell config file (equivalent to `--config` flag). |

### Example `settings.json`

```json
{
  "codespell.path": "/usr/local/bin/codespell",
  "codespell.run": "onType",
  "codespell.formatOnSave": true,
  "codespell.ignoreWords": ["todo", "http"],
  "codespell.skip": ["*.lock", "dist/*"]
}
```

## Development

This project uses [Nix](https://nixos.org/) for the development environment.

### Setup

```bash
nix develop
```

This provides Node.js, TypeScript, codespell, and VSCE in a reproducible shell.

### Build

```bash
npm run build
```

### Watch

```bash
npm run watch
```

### Package

```bash
npm run package
```

Outputs `codespell.vsix` in the project root.

## Architecture

The extension executes the `codespell` CLI directly via `child_process.spawn`
rather than running a persistent language server. This keeps resource usage low
and the implementation simple.

```text
┌──────────────────────────────────┐
│        VSCode Extension          │
├──────────────────────────────────┤
│  Extension Host (extension.ts)   │
│  ├── Configuration Manager       │
│  ├── Diagnostics Provider        │
│  │   └── runCodespell() → spawn  │
│  ├── Code Action Provider        │
│  │   └── Quick Fix               │
│  └── Formatting Provider         │
│      └── formatDocument() → -w   │
└────────────────┬─────────────────┘
                 │ spawn
                 ▼
         ┌───────────────┐
         │ codespell CLI │
         │  (external)   │
         └───────────────┘
```

## License

[Apache-2.0](LICENSE)
