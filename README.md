# ZodiBot — Replit

Projet Node.js destiné à Replit Reserved VM. Le code du bot se trouve dans `discord-bot/`.

## Démarrage

1. Importer ce projet dans Replit.
2. Ajouter `DISCORD_TOKEN` dans Replit Secrets.
3. Pour la publication, utiliser Reserved VM (Web server), port local `3000`.
4. Ajouter aussi `DISCORD_TOKEN` dans Published App Secrets si Replit gère ces secrets séparément.

Le dépôt n'utilise aucun fichier `.env`. Le bot lit directement `process.env.DISCORD_TOKEN`.

## Commandes

- `npm start` : démarre le bot.
- `npm test` : vérifie la syntaxe JavaScript.

Les fichiers JSON d'état présents dans `discord-bot/` sont des données de l'utilisateur ; ils ne sont pas inclus dans le dépôt GitHub public.

## Test de synchronisation

Modification témoin ajoutée le 29 novembre 2026 pour tester la synchronisation GitHub → Replit. Aucun fichier de données ni code du bot n'a été modifié.

Test de synchronisation n°2 — 29 novembre 2026.
