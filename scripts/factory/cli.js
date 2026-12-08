#!/usr/bin/env node
'use strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as lib from './lib.js';

const USAGE = `Usage: npm run factory -- <command>
  status                          open/done counts of docs/factory/backlog.md
  next [N]                        next N open items (default 1)
  brief <role> [ITEM_ID]          print a sub-session brief
  dispatch <ITEM_ID> --role ROLE  print the forge sub start command (--run executes it)`;

function main(argv, out = console.log) {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case 'status': {
      const s = lib.status(lib.loadBacklog());
      out(`open: ${s.open}  done: ${s.done}  total: ${s.total}`);
      return 0;
    }
    case 'next': {
      const n = rest[0] === undefined ? 1 : Number(rest[0]);
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid N: ${rest[0]}`);
      const items = lib.nextItems(lib.loadBacklog(), n);
      if (!items.length) out('No open items.');
      for (const i of items) out(`${i.id} | ${i.title} | touches: ${i.touches.join(',')}`);
      return 0;
    }
    case 'brief': {
      const [role, id] = rest;
      if (!role) throw new Error('brief needs a role');
      out(lib.brief(role, id && lib.findItem(lib.loadBacklog(), id)));
      return 0;
    }
    case 'dispatch': {
      const run = rest.includes('--run');
      const ri = rest.indexOf('--role');
      const role = ri >= 0 ? rest[ri + 1] : undefined;
      const id = rest.find((a, i) => !a.startsWith('--') && i !== ri + 1);
      if (!id || !role) throw new Error('dispatch needs ITEM_ID and --role ROLE');
      const item = lib.findItem(lib.loadBacklog(), id);
      if (item.done) throw new Error(`Item ${id} is already done`);
      const plan = lib.dispatchPlan(role, item);
      out(lib.formatCommand(plan.args));
      if (run) return spawnSync('forge', plan.args, { stdio: 'inherit' }).status ?? 1;
      return 0;
    }
    default:
      out(USAGE);
      return cmd ? 1 : 0;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(`factory: ${err.message}`);
    process.exitCode = 1;
  }
}

export { main };
