// Copies the production build (app/dist) to the repository root, which GitHub Pages serves.
// Run from app/: `npm run publish:site`, then commit and push.
import { cpSync, rmSync, existsSync, readdirSync, copyFileSync, writeFileSync } from 'fs';
import path from 'path';
const dist = path.resolve('dist'), root = path.resolve('..');
if (!existsSync(path.join(dist, 'index.html'))) throw new Error('Run `npm run build` first.');
const KEEP = new Set(['.git', '.gitignore', 'README.md', 'app']);
for (const f of readdirSync(root)) if (!KEEP.has(f)) rmSync(path.join(root, f), { recursive: true, force: true });
cpSync(dist, root, { recursive: true });
copyFileSync(path.join(root, 'index.html'), path.join(root, '404.html')); // deep links (e.g. /Nexstart/app) load the app
writeFileSync(path.join(root, '.nojekyll'), '');
console.log('Site published to repository root. Commit and push to update https://merchcorphub.github.io/Nexstart/');
