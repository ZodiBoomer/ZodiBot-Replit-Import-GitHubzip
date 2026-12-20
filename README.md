# ZodiBot

Bot Discord Node.js (discord.js v14). Le code source est stocké sur GitHub et exécuté par l’hébergeur connecté au dépôt. La configuration d’hébergement et les secrets restent propres à cet hébergeur.

## Démarrage

1. Installer les dépendances avec `npm ci`.
2. Définir `DISCORD_TOKEN` dans les variables d’environnement de l’hébergeur.
3. Démarrer le bot avec `npm start`.

Le bot lit le token depuis `process.env.DISCORD_TOKEN`. Ne jamais placer le token dans le dépôt GitHub ni dans les fichiers de test.

## Commandes

- `npm start` : démarre le bot depuis `discord-bot/index.js`.
- `npm test` : lance la suite de tests automatisés Node.js (`node:test`).

## Tests

La suite vérifie le point d’entrée, la commande de démarrage, la syntaxe du fichier principal, la lecture du token depuis l’environnement et le nom/description du projet.

Pour lancer les tests : `npm test`.

Les tests de démarrage et les tests interactifs Discord nécessitent un environnement séparé avec un token valide ; aucun token ne doit être ajouté aux tests ou au dépôt.
