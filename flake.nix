{
  description = "VSCode Codespell Extension development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};
      in
      {
        devShells.default = pkgs.mkShell {
          name = "vscode-codespell-extension";

          buildInputs = with pkgs; [
            nodejs
            typescript
            typescript-language-server
            vsce
            codespell
          ];

          shellHook = ''
            echo "VSCode Codespell Extension Dev Environment"
            echo "Node: $(node --version)"
            echo "Codespell: $(codespell --version)"
          '';
        };
      }
    );
}
