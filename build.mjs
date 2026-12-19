// Builds the static site into docs/ (served by GitHub Pages from the docs folder).
// Usage: node build.mjs            build and check links; warn about fields the owner has not filled in
//        node build.mjs --release  the same, but fail while any such field is empty
//        node build.mjs --brand --archive [--release]  package a preview or Pages release without publishing
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAndroid, assets, exportBrand } from './android/page.mjs';
import { apps } from './content/apps.mjs';
import { companionApps, productPage } from './product/page.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'docs');
const config = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const release = process.argv.includes('--release');

const missing = ['publisher', 'contact', 'effectiveDate', 'baseUrl'].filter((key) => !String(config[key] ?? '').trim());
const placeholder = '[not filled in yet]';
const field = (key) => String(config[key] ?? '').trim() || placeholder;
const basePath = String(config.basePath ?? '').replace(/\/+$/, '');
const baseUrl = String(config.baseUrl ?? '').replace(/\/+$/, '');
const href = (path) => `${basePath}${path}`;
const absolute = (path) => `${baseUrl}${basePath}${path}`;

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letters = 'ABCDEFGH';

// Paragraphs, **bold** and [text](https://...) links: all the privacy texts use.
function markdown(text, contact = field('contact')) {
  const tokens = { '{{EFFECTIVE_DATE}}': field('effectiveDate'), '{{CONTACT}}': contact };
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith('# '))
    .map((block) => {
      let html = esc(block.replace(/\s*\n\s*/g, ' '));
      for (const [token, value] of Object.entries(tokens)) html = html.replaceAll(esc(token), esc(value));
      html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      html = html.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
      return `<p>${html}</p>`;
    })
    .join('\n');
}

function page({ path, title, description, body, jsonLd = [] }) {
  const ld = jsonLd.map((data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(absolute(path))}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(absolute(path))}">
<link rel="stylesheet" href="${href('/styles.css')}">
${ld}
</head>
<body>
<header class="top"><a class="brand" href="${href('/')}">${esc(config.siteName)}</a></header>
<main>
${body}
</main>
<footer class="bottom">
<nav aria-label="Privacy policies"><h2>Privacy policies</h2><ul>${apps.map((app) => `<li><a href="${href(`/${app.slug}/privacy/`)}">${esc(app.name)}</a></li>`).join('')}</ul></nav>
<p>Published by ${esc(field('publisher'))}. Contact: ${esc(field('contact'))}.</p>
<p>The apps are independent study material. Product and company names are trademarks of their owners.</p>
</footer>
</body>
</html>
`;
}

function storeLinks(app) {
  const links = [];
  if (app.stores.appStore) links.push(`<a class="store" href="${esc(app.stores.appStore)}">Download on the App Store</a>`);
  if (app.stores.play) links.push(`<a class="store" href="${esc(app.stores.play)}">Get it on Google Play</a>`);
  const soon = app.playOnly ? 'Coming soon to Google Play.' : 'Coming soon to the App Store and Google Play.';
  return links.length ? `<p class="stores">${links.join(' ')}</p>` : `<p class="stores soon">${soon}</p>`;
}

function sample(item, index) {
  const options = item.options.map((text, i) => `<li><span class="letter">${letters[i]}</span> ${esc(text)}</li>`).join('');
  const source = item.source
    ? `<p class="source">Source: <a href="${esc(item.source)}">${esc(item.source.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a></p>`
    : `<p class="source">Exam objective ${esc(item.objective)}</p>`;
  return `<article class="question">
<h3>Question ${index + 1}</h3>
<p>${esc(item.prompt)}</p>
<ol class="options">${options}</ol>
<details><summary>Show answer</summary>
<p><strong>${letters[item.answer]}. ${esc(item.options[item.answer])}</strong></p>
<p>${esc(item.explanation)}</p>
${source}
</details>
</article>`;
}

function appPage(app) {
  const path = `/${app.slug}/`;
  const description = app.tagline;
  const free = app.free ?? `The app is free to download. The first three modules are free, with one new lesson a day. Full Access, a one-time purchase, opens the other ten modules. There is no subscription.`;
  const topicHeading = app.family === 'Security Lab' ? 'Modules' : 'Exam domains';
  const topics = app.topics.map((topic, i) => `<li>${esc(topic)}${app.freeTopics && i < app.freeTopics ? ' <span class="tag">Free</span>' : ''}</li>`).join('');
  const faq = app.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n');
  const body = `<section class="hero">
<p class="family">${esc(app.family)}</p>
<h1>${esc(app.name)}</h1>
<p class="lead">${esc(app.intro)}</p>
<ul class="facts">${app.facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul>
${storeLinks(app)}
</section>
<section><h2>How it works</h2><p>${esc(app.howItWorks)}</p><p>${esc(free)}</p><p>No account, no ads and no analytics. Your progress stays on your device. <a href="${href(`${path}privacy/`)}">Privacy policy</a>.</p></section>
<section><h2>${topicHeading}</h2><ol class="topics">${topics}</ol></section>
<section><h2>Try sample questions</h2><p>These come from the free part of the app.</p>${app.samples.map(sample).join('\n')}</section>
<section><h2>Questions and answers</h2>${faq}</section>
<p class="trademark">${esc(app.trademark)}</p>`;
  return { path, html: page({ path, title: `${app.name}: ${app.tagline.replace(/\.$/, '')}`, description, body, jsonLd: appSchema(app, path) }) };
}

function appSchema(app, path) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: app.name,
      description: app.intro,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'iOS, Android',
      url: absolute(path),
      keywords: app.keywords,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free to download, with a one-time in-app purchase for the full course.' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: app.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
}

function privacyPage(app) {
  const path = `/${app.slug}/privacy/`;
  const text = readFileSync(join(root, 'content', 'privacy', `${app.slug}.md`), 'utf8');
  const body = `<article class="policy"><h1>${esc(app.name)} Privacy Policy</h1>\n${markdown(text)}\n<p><a href="${href(`/${app.slug}/`)}">About ${esc(app.name)}</a></p></article>`;
  return { path, html: page({ path, title: `${app.name} Privacy Policy`, description: `How ${app.name} handles your data: what stays on your device and what is sent, when and why.`, body }) };
}

function homePage() {
  const path = '/';
  const card = (app) => `<li class="card"><a href="${href(`/${app.slug}/`)}"><span class="family">${esc(app.family)}</span><strong>${esc(app.name)}</strong><span>${esc(app.tagline)}</span></a></li>`;
  const body = `<section class="hero"><h1>${esc(config.siteName)}</h1><p class="lead">${esc(config.siteTagline)}</p></section>
<section><h2>Security Lab</h2><p>Learn to spot security flaws in code and configuration before they ship.</p><ul class="cards">${apps.filter((a) => a.family === 'Security Lab').map(card).join('')}</ul></section>
<section><h2>Core Study</h2><p>Prepare for the two CompTIA A+ exams.</p><ul class="cards">${apps.filter((a) => a.family === 'Core Study').map(card).join('')}</ul></section>
<section><h2>What every app shares</h2><ul><li>Free to download, with a free part to try before you buy.</li><li>A one-time purchase for the full course, with no subscription.</li><li>No account, no ads and no analytics.</li><li>Works offline.</li></ul></section>`;
  const jsonLd = [{ '@context': 'https://schema.org', '@type': 'WebSite', name: config.siteName, url: absolute('/') }];
  return { path, html: page({ path, title: `${config.siteName}: ${config.siteTagline.replace(/\.$/, '')}`, description: config.siteTagline, body, jsonLd }) };
}

function write(path, content) {
  const file = path.endsWith('/') ? join(out, path, 'index.html') : join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

const android = apps.find(app => app.slug === 'security-lab-android');
const androidOptions = {
  sample, release,
  policy: (contact, slug = android.slug) => markdown(readFileSync(join(root, 'content/privacy', slug + '.md'), 'utf8'), contact)
};
if (process.argv.includes('--archive')) {
  if (!process.argv.includes('--brand')) throw Error('Only the standalone --brand site can be archived.');
  const { archiveBrand } = await import('./android/archive.mjs');
  archiveBrand(root, android, androidOptions);
  process.exit(0);
}
if (process.argv.includes('--brand')) {
  exportBrand(root, android, androidOptions);
  process.exit(0);
}
const review = renderAndroid(android, { ...androidOptions, canonical: absolute('/' + android.slug) });
rmSync(out, { recursive: true, force: true });
assets(join(out, android.slug));
const pages = [homePage(), ...apps.flatMap(app => app === android ? [
  { path: '/security-lab-android/', html: review.html },
  { path: '/security-lab-android/privacy/', html: review.privacy },
] : [
  companionApps.includes(app) ? catalogProductPage(app) : appPage(app),
  privacyPage(app),
])];
function catalogProductPage(app) {
  const path = `/${app.slug}/`;
  const { html } = productPage(app, { canonical: absolute(path), catalog: '../index.html', sample, jsonLd: appSchema(app, path) });
  return { path, html };
}
for (const { path, html } of pages) write(path, html);
write('/404.html', page({ path: '/404.html', title: 'Page not found', description: 'This page does not exist.', body: `<section class="hero"><h1>Page not found</h1><p><a href="${href('/')}">Go to the home page</a></p></section>` }));
copyFileSync(join(root, 'styles.css'), join(out, 'styles.css'));
copyFileSync(join(root, 'android/style.css'), join(out, 'review.css'));
write('/.nojekyll', '');
write('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${absolute('/sitemap.xml')}\n`);
write('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(({ path }) => `  <url><loc>${esc(absolute(path))}</loc></url>`).join('\n')}\n</urlset>\n`);
write('/llms.txt', `# ${config.siteName}\n\n> ${config.siteTagline}\n\nEvery app is free to download, has a free part, and sells the full course as a one-time purchase. No account, no ads, no analytics; works offline.\n\n## Apps\n\n${apps.map((app) => `- [${app.name}](${absolute(`/${app.slug}/`)}): ${app.tagline}`).join('\n')}\n\n## Privacy\n\n${apps.map((app) => `- [${app.name} privacy policy](${absolute(`/${app.slug}/privacy/`)})`).join('\n')}\n`);

// Every internal link must reach a generated file.
const broken = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (name.endsWith('.html')) {
      for (const [, link] of readFileSync(file, 'utf8').matchAll(/href="([^"#]+)"/g)) {
        if (/^(https?:|mailto:)/.test(link)) continue;
        const local = link.startsWith(basePath) ? link.slice(basePath.length) : link;
        const target = join(link.startsWith('/') ? out : dir, local, local.endsWith('/') ? 'index.html' : '');
        if (!existsSync(target)) broken.push(`${file.slice(out.length)} -> ${link}`);
      }
    }
  }
}
walk(out);
if (broken.length) {
  console.error(`Broken internal links:\n${broken.join('\n')}`);
  process.exit(1);
}
if (/\[owner fills in/i.test(readdirSync(join(root, 'content', 'privacy')).map((f) => readFileSync(join(root, 'content', 'privacy', f), 'utf8')).join(''))) {
  console.error('A privacy text still has an "[owner fills in ...]" placeholder.');
  process.exit(1);
}
console.log(`Built ${pages.length} pages into docs/.`);
if (missing.length) {
  console.warn(`Not filled in yet in site.config.json: ${missing.join(', ')}. Pages show "${placeholder}".`);
  if (release) process.exit(1);
}
