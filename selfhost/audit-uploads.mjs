// Read-only inventory of old unused uploads. Does not read credentials or users.
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {unusedUploads} from './upload-cleanup.mjs';

const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => arg.startsWith('--'))) {
  console.error('Usage: node selfhost/audit-uploads.mjs [data-directory] (read-only)');
  process.exitCode = 1;
} else {
  try {
    const data = resolve(args[0] || 'local-data');
    const content = JSON.parse(await readFile(join(data, 'content.json'), 'utf8'));
    // Missing or malformed revisions must fail closed, never assume no references.
    const revisions = JSON.parse(await readFile(join(data, 'revisions.json'), 'utf8'));
    const files = await unusedUploads(join(data, 'assets', 'uploads'), content, revisions);
    console.log(JSON.stringify({readOnly:true, count:files.length, bytes:files.reduce((sum, file) => sum + file.bytes, 0), files}, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
