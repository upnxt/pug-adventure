// Squeezes the built game's model files (dist/models) with gltfpack: about a quarter of the size.
// Positions stay full floats (-vpf) and every named part, material and extra is kept, so the
// game finds and moves everything just as before; src/game/models.js unpacks them on load.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = join(root, 'dist', 'models');
const cli = join(root, 'node_modules', 'gltfpack', 'cli.js');
let before = 0, after = 0;
for (const name of readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
  const file = join(dir, name), out = file.replace(/\.glb$/, '.packed.glb'); // gltfpack goes by the ending
  before += statSync(file).size;
  execFileSync(process.execPath, [cli, '-i', file, '-o', out, '-cc', '-vpf', '-kn', '-km', '-ke', '-ac'], { stdio: ['ignore', 'ignore', 'inherit'] });
  renameSync(out, file);
  after += statSync(file).size;
}
console.log(`models: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
