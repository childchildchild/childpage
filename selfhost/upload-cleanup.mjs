import {lstat, readdir, realpath, unlink} from 'node:fs/promises';
import {join, relative, resolve} from 'node:path';

const safeName = name => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name);

// Inspect every string, including rich blocks, Markdown, stories and revisions.
// Conservatively retain a file even if its path occurs in ordinary text.
export function uploadReferences(...documents) {
  const names = new Set();
  function visit(value) {
    if (typeof value === 'string') {
      let decoded = value;
      for (let attempt = 0; attempt < 3; attempt++) {
        for (const match of decoded.matchAll(/assets\/uploads\/([A-Za-z0-9_.-]+)/g)) {
          if (safeName(match[1])) names.add(match[1]);
        }
        try {
          const next = decoded.replace(/(?:%[A-Fa-f0-9]{2})+/g, encoded => {
            try { return decodeURIComponent(encoded); } catch { return encoded; }
          });
          if (next === decoded) break;
          decoded = next;
        } catch { break; }
      }
    } else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  }
  documents.forEach(visit);
  return names;
}

// Only files that lost their last saved reference are automatically removed.
// Unattached uploads from other open editors are never swept during a save.
export function releasedUploads(previous, history, updated, revisions) {
  const retained = uploadReferences(updated, revisions);
  return [...uploadReferences(previous, history)].filter(name => !retained.has(name));
}

async function uploadRoot(directory) {
  const root = resolve(directory);
  try {
    const physical = await realpath(root);
    if (relative(root, physical) !== '') throw new Error('Upload cleanup refuses a symlinked upload directory.');
    return root;
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function removeUploads(directory, names) {
  const root = await uploadRoot(directory);
  const result = {removed: [], failed: []};
  if (!root) return result;
  for (const name of new Set(names)) {
    if (!safeName(name)) throw new Error('Unsafe upload filename.');
    const file = resolve(root, name);
    if (relative(root, file) !== name) throw new Error('Upload path escapes upload directory.');
    try {
      const info = await lstat(file);
      // Never follow symlinks or recursively delete directories.
      if (!info.isFile() || info.isSymbolicLink()) continue;
      await unlink(file);
      result.removed.push(name);
    } catch (error) {
      if (error.code !== 'ENOENT') result.failed.push({name, code: error.code || 'UNKNOWN'});
    }
  }
  return result;
}

export async function unusedUploads(directory, content, revisions) {
  if (content?.version !== 1 || !Array.isArray(content.items) || !revisions || typeof revisions !== 'object' || Array.isArray(revisions)) {
    throw new Error('Invalid content or revision archive; cleanup cancelled.');
  }
  const root = await uploadRoot(directory);
  if (!root) return [];
  const retained = uploadReferences(content, revisions);
  const unused = [];
  for (const entry of await readdir(root, {withFileTypes: true})) {
    if (!entry.isFile() || !safeName(entry.name) || retained.has(entry.name)) continue;
    const info = await lstat(join(root, entry.name));
    if (info.isFile() && !info.isSymbolicLink()) unused.push({name: entry.name, bytes: info.size});
  }
  return unused.sort((a, b) => a.name.localeCompare(b.name));
}
