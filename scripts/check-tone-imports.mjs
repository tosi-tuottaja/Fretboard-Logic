import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceRoot = resolve(fileURLToPath(new URL('../src', import.meta.url)));
const staticToneImport = /\bimport\s+(?!\s*\()[\s\S]*?\sfrom\s*['"]tone['"]|\bimport\s+['"]tone['"]/m;

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:ts|tsx|js|jsx)$/.test(entry.name) ? [path] : [];
  }));
  return files.flat();
}

const violations = [];
for (const path of await sourceFiles(sourceRoot)) {
  if (staticToneImport.test(await readFile(path, 'utf8'))) {
    violations.push(relative(sourceRoot, path));
  }
}

if (violations.length) {
  console.error(`Static Tone.js imports are not allowed in src/: ${violations.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log('No static Tone.js imports found in src/.');
}
