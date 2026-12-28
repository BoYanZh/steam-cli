# steam-cli

An unofficial Windows CLI for Steam activity, achievements and direct messages. Requires Node.js (tested with 26) and PowerShell 7 installed at its default location.

## Install from source

Run these commands in the project directory.

~~~powershell
npm ci --ignore-scripts
npm test
npm link --ignore-scripts
steam-cli login
steam-cli status
steam-cli chats -n 10 --yaml
~~~

You can also use `node index.js` instead of linking the command.

## Usage

Sign in with your Steam account name and hidden password, then complete Steam Guard if prompted. Alternatively, `steam-cli login --qr` prints a QR code and its login URL. Keep both private.

Replace STEAMID64 with the ID from the chat list.

~~~powershell
steam-cli history STEAMID64 -n 20
steam-cli send STEAMID64 "Hello"
steam-cli send STEAMID64 "Hello" --confirm
~~~

The first send command previews the message. Only the second sends it. Message text may remain in shell history. Output defaults to JSON. Append --yaml for YAML.

The refresh token is encrypted with Windows DPAPI under %LOCALAPPDATA%\steam-dm\session.dpapi. Run `steam-cli logout` to remove this local credential. Other Steam sessions remain active.

## Steam achievements

Use `steam-cli achievements 1172470 --summary --yaml` for personal progress or omit `--summary` for every achievement and UTC unlock times. Replace 1172470 with the Steam AppID (Playnite Steam GameId). A missing timestamp does not imply a locked achievement. The command uses the existing Steam login and steam-user internal protocol. Recheck after dependency upgrades.

## Recent games

Use `steam-cli recent -n 10 --yaml` for the active Windows Steam account. Omit -n for all recorded apps. Reads LastPlayed from localconfig.vdf without a network request or steam-cli login. Timestamps are UTC, one per app, including demos and tools. This is not a session log. Optional Playnite AgentExport titles are matched by Steam AppID (set PLAYNITE_LIBRARY for a custom snapshot). Missing names are null.
