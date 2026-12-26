#!/bin/sh
# Uses the installed VS Code with an empty profile.
set -e
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d /tmp/vd-XXXXXX)
mkdir "$tmp/ws"
cp "$root/test/fixtures/obsidian-saved.excalidraw.md" "$tmp/ws/a.excalidraw.md"
printf '# Note\n' > "$tmp/ws/note.md"
mkdir "$tmp/ws/src"
printf 'export class App {\n  listen() {}\n}\n' > "$tmp/ws/src/server.ts"
app=${VSCODE_APP:-"/Applications/Visual Studio Code.app/Contents/MacOS/Electron"}
[ -x "$app" ] || app="/Applications/Visual Studio Code.app/Contents/MacOS/Code"
"$app" "$tmp/ws" --user-data-dir "$tmp/data" --extensions-dir "$tmp/ext" --disable-workspace-trust --skip-welcome \
  --extensionDevelopmentPath="$root" --extensionTestsPath="$root/test/vscode/run.cjs"
code=$?
rm -rf "$tmp"
exit $code
