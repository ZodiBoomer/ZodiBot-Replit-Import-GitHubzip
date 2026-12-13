# ZodiBot backup preparation

This branch is a staging checkpoint only. It is not a private clone and does not contain a full mirror.

Source repository: https://github.com/ZodiBoomer/ZodiBot-Replit-Import-GitHubzip
Source branch: `main`

Important: runtime state such as `data.json`, action logs, bot status, presence and other JSON state files are excluded from Git and must be exported separately from the original runtime before migration. Secrets such as `DISCORD_TOKEN` and OpenRouter API keys must be re-created in the target host's secret manager; never commit them.

Before creating a standalone private backup repository, inspect the current source files and history for credentials or accidental sensitive data, then copy only approved source files. Do not copy `.env`, `.env.*`, `node_modules`, runtime JSON, logs, or credentials.

The `main` branch remains unchanged.