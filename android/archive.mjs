import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportBrand } from './page.mjs';

// Only public files belong at the ZIP root. Never zip the checkout or an old preview.
const files = [
  'index.html', 'privacy/index.html', 'robots.txt', 'sitemap.xml',
  'media/mark.webp', 'media/02-review.webp', 'media/03-feedback.webp',
  'media/05-home.webp', 'media/share.png',
  'assets/moments/moments.js', 'assets/moments/lib.js',
  'assets/moments/counter-rolls/moment.js', 'assets/moments/counter-rolls/moment.css',
];

export function archiveBrand(root, app, options) {
  const stage = mkdtempSync(join(tmpdir(), 'security-lab-'));
  try {
    const { release } = options;
    exportBrand(stage, app, { ...options, preview: !release });
    const cwd = join(stage, 'dist');
    for (const name of files) {
      if (!lstatSync(join(cwd, name)).isFile()) throw Error('Expected a regular file: ' + name);
    }
    const output = 'security-lab-' + (release ? 'release' : 'preview') + '.zip';
    const archive = join(stage, output);
    execFileSync('zip', ['-qX', archive, ...files], { cwd });
    mkdirSync(join(root, 'artifacts'), { recursive: true });
    copyFileSync(archive, join(root, 'artifacts', output));
    console.log('Created artifacts/' + output);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
