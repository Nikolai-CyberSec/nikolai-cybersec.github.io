import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { exportBrand } from './page.mjs';
import { companionApps } from '../product/page.mjs';

// Only dist/ is public in the release. Keep Pages Functions and SQL outside it.
const files = [
  'index.html', 'privacy/index.html', 'robots.txt', 'sitemap.xml', 'review.css',
  ...companionApps.flatMap(({ slug }) => [slug + '/index.html', slug + '/privacy/index.html']),
  'media/mark.webp', 'media/02-review.webp', 'media/03-feedback.webp',
  'media/05-home.webp', 'media/share.png',
  'assets/beta.js', 'assets/moments/moments.js', 'assets/moments/lib.js',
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
    const entries = release ? files.map(name => 'dist/' + name) : files;
    if (release) {
      for (const name of [
        'functions/api/beta.js', 'content/beta-products.mjs',
        'migrations/0001_beta.sql', 'migrations/0002_product_beta.sql',
      ]) {
        const source = new URL('../' + name, import.meta.url);
        if (!lstatSync(source).isFile()) throw Error('Expected a regular file: ' + name);
        mkdirSync(join(stage, dirname(name)), { recursive: true });
        copyFileSync(source, join(stage, name));
        entries.push(name);
      }
    }
    execFileSync('zip', ['-qX', archive, ...entries], { cwd: release ? stage : cwd });
    mkdirSync(join(root, 'artifacts'), { recursive: true });
    copyFileSync(archive, join(root, 'artifacts', output));
    console.log('Created artifacts/' + output);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
