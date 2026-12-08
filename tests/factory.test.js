'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const lib = require('../scripts/factory/lib');

const BACKLOG = `# Backlog

- [ ] A-1 | Add wind gusts | touches: src/wind.js,tests/wind.test.js
- [x] A-2 | Fix HUD | touches: src/hud.js
- [ ] A-3 | Docs pass
`;

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-'));
  fs.mkdirSync(path.join(root, 'docs/factory/roles'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs/factory/backlog.md'), BACKLOG);
  fs.writeFileSync(path.join(root, 'docs/factory/roles/builder.md'), '# Builder\nShip a small PR.\n');
  return root;
}

test('parseBacklog reads ids, state and touches', () => {
  const items = lib.parseBacklog(BACKLOG);
  assert.deepStrictEqual(items.map((i) => [i.id, i.done]), [['A-1', false], ['A-2', true], ['A-3', false]]);
  assert.deepStrictEqual(items[0].touches, ['src/wind.js', 'tests/wind.test.js']);
  assert.deepStrictEqual(items[2].touches, []);
});

test('status and nextItems', () => {
  const items = lib.parseBacklog(BACKLOG);
  assert.deepStrictEqual(lib.status(items), { total: 3, open: 2, done: 1 });
  assert.deepStrictEqual(lib.nextItems(items, 1).map((i) => i.id), ['A-1']);
  assert.strictEqual(lib.nextItems(items, 5).length, 2);
});

test('brief fills in the backlog item', () => {
  const root = fixture();
  const item = lib.findItem(lib.loadBacklog(root), 'A-1');
  const text = lib.brief('builder', item, root);
  assert.match(text, /Ship a small PR/);
  assert.match(text, /Backlog item: A-1 \| Add wind gusts/);
  assert.match(text, /Touches: src\/wind.js, tests\/wind.test.js/);
});

test('missing role file and backlog give clear errors', () => {
  const root = fixture();
  assert.throws(() => lib.brief('qa', null, root), /Role brief for "qa" not found/);
  assert.throws(() => lib.loadBacklog(path.join(root, 'nope')), /Backlog not found/);
  assert.throws(() => lib.brief('../x', null, root), /Invalid role/);
  assert.throws(() => lib.findItem([], 'Z'), /not found/);
});

test('dispatchPlan builds a forge sub start command', () => {
  const root = fixture();
  const item = lib.findItem(lib.loadBacklog(root), 'A-1');
  const { name, title, args } = lib.dispatchPlan('builder', item, root);
  assert.strictEqual(name, 'builder-a-1');
  assert.strictEqual(title, 'Builder: Add wind gusts');
  assert.deepStrictEqual(args.slice(0, 3), ['sub', 'start', 'builder-a-1']);
  assert.ok(args.includes('--ephemeral'));
  assert.ok(!args.includes('--touches'));
  assert.strictEqual(args.filter((a) => a === '--file').length, 2);
  assert.match(lib.formatCommand(args), /^forge sub start builder-a-1 --title 'Builder: Add wind gusts'/);
});
