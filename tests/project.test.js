const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const packageJson = require(path.join(root, 'package.json'));
const entry = path.join(root, 'discord-bot', 'index.js');

test('le point d’entrée du bot existe', () => {
  assert.ok(fs.existsSync(entry), 'discord-bot/index.js doit être présent');
});

test('npm start lance bien le point d’entrée du bot', () => {
  assert.equal(packageJson.scripts.start, 'node discord-bot/index.js');
});

test('le code du bot passe le contrôle syntaxique Node.js', () => {
  const result = spawnSync(process.execPath, ['--check', entry], {
    cwd: root,
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr || result.stdout || 'node --check a échoué');
});

test('le bot utilise le token Discord depuis la variable d’environnement', () => {
  const source = fs.readFileSync(entry, 'utf8');
  assert.match(source, /process\.env\.DISCORD_TOKEN/);
});

test('le projet est nommé ZodiBot et ne dépend pas d’un hébergeur précis dans sa description', () => {
  assert.equal(packageJson.name, 'zodibot');
  assert.doesNotMatch(packageJson.description, /replit/i);
});
