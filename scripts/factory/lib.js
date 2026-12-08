'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ITEM_RE = /^\s*-\s*\[( |x|X)\]\s*([^|\s]+)\s*\|\s*([^|]*?)\s*(?:\|\s*touches:\s*(.*?))?\s*$/;

function readFile(file, what) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error(`${what} not found: ${file}`);
    throw err;
  }
}

function parseBacklog(text) {
  const items = [];
  for (const line of text.split('\n')) {
    const m = ITEM_RE.exec(line);
    if (!m) continue;
    items.push({
      id: m[2],
      title: m[3],
      done: m[1] !== ' ',
      touches: m[4] ? m[4].split(',').map((s) => s.trim()).filter(Boolean) : [],
    });
  }
  return items;
}

function loadBacklog(root = ROOT) {
  return parseBacklog(readFile(path.join(root, 'docs/factory/backlog.md'), 'Backlog'));
}

function findItem(items, id) {
  const item = items.find((i) => i.id === id);
  if (!item) throw new Error(`Backlog item not found: ${id}`);
  return item;
}

function status(items) {
  const done = items.filter((i) => i.done).length;
  return { total: items.length, open: items.length - done, done };
}

function nextItems(items, n = 1) {
  return items.filter((i) => !i.done).slice(0, n);
}

function itemBlock(item) {
  return [
    `Backlog item: ${item.id} | ${item.title}`,
    `Touches: ${item.touches.join(', ') || '(unspecified)'}`,
  ].join('\n');
}

function brief(role, item, root = ROOT) {
  if (!/^[a-z-]+$/.test(role)) throw new Error(`Invalid role: ${role}`);
  const body = readFile(path.join(root, 'docs/factory/roles', `${role}.md`), `Role brief for "${role}"`).trimEnd();
  return item ? `${body}\n\n${itemBlock(item)}\n` : `${body}\n`;
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function dispatchPlan(role, item, root = ROOT) {
  const name = `${role}-${slug(item.id)}`.slice(0, 40).replace(/-$/, '');
  const title = `${role[0].toUpperCase()}${role.slice(1)}: ${item.title}`.slice(0, 60);
  const text = brief(role, item, root);
  const args = ['sub', 'start', name, '--title', title, '--ephemeral'];
  for (const p of item.touches) args.push('--file', p);
  args.push('--', text);
  return { name, title, args };
}

function shellQuote(s) {
  return /^[A-Za-z0-9_\-./=:,]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

function formatCommand(args) {
  const i = args.indexOf('--');
  const head = args.slice(0, i).map(shellQuote).join(' ');
  return `forge ${head} -- <<'EOF'\n${args[i + 1]}EOF`;
}

export { parseBacklog, loadBacklog, findItem, status, nextItems, brief, dispatchPlan, formatCommand, slug };
