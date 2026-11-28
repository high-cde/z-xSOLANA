#!/usr/bin/env node
// Moderazione da riga di comando (solo root sul server):  node radar-admin.mjs reports | hide <handle> | show <handle> | delete <handle> | close <id>
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.env.RADAR_DB || '/var/lib/ov-radar/radar.db');
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'reports') { for (const r of db.prepare("SELECT id,dst,reason,detail,datetime(ts/1000,'unixepoch') t,status FROM reports ORDER BY id DESC LIMIT 100").all()) console.log(JSON.stringify(r)); }
else if (cmd === 'hide') db.prepare('UPDATE profiles SET hidden=1 WHERE handle=?').run(arg);
else if (cmd === 'show') db.prepare('UPDATE profiles SET hidden=0 WHERE handle=?').run(arg);
else if (cmd === 'close') db.prepare("UPDATE reports SET status='chiusa' WHERE id=?").run(Number(arg));
else if (cmd === 'delete') { for (const sql of ['DELETE FROM swipes WHERE src=? OR dst=?', 'DELETE FROM matches WHERE a=? OR b=?', 'DELETE FROM messages WHERE a=? OR b=?', 'DELETE FROM blocks WHERE src=? OR dst=?']) db.prepare(sql).run(arg, arg); db.prepare('DELETE FROM profiles WHERE handle=?').run(arg); }
else console.log('uso: reports | hide <h> | show <h> | delete <h> | close <id>');
