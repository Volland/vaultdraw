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
# A small typed graph for the dashboard test.
mkdir -p "$tmp/ws/proj/tg.md"
printf -- '---\ntype: Decision\n---\n# Dec\n\nChoices.\n\n## Short tokens\n\nThey expire.\n\n- motivated_by:: [[rules#Session limit]]\n' > "$tmp/ws/proj/tg.md/dec.md"
printf -- '---\ntype: Constraint\n---\n# Rules\n\nLimits.\n\n## Session limit\n\nShort.\n' > "$tmp/ws/proj/tg.md/rules.md"
printf -- '- [[dec]] — choices\n- [[rules]] — limits\n' > "$tmp/ws/proj/tg.md/tg.md"
cp -R "$root/Types" "$tmp/ws/proj/Types"
app=${VSCODE_APP:-"/Applications/Visual Studio Code.app/Contents/MacOS/Electron"}
[ -x "$app" ] || app="/Applications/Visual Studio Code.app/Contents/MacOS/Code"
"$app" "$tmp/ws" --user-data-dir "$tmp/data" --extensions-dir "$tmp/ext" --disable-workspace-trust --skip-welcome \
  --extensionDevelopmentPath="$root" --extensionTestsPath="$root/test/vscode/run.cjs"
code=$?
rm -rf "$tmp"
exit $code
