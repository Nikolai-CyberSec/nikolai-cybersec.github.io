import { readFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { companionApps, productPage } from '../product/page.mjs';
import { androidProduct } from '../content/beta-products.mjs';
import { betaControls, betaForm } from './beta.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').trim();
const address = 'nicklabsecurity@gmail.com';
const brandAddress = 'hello@securitylabapps.com';
const subject = 'Security Lab for Android beta request';
const invitation = 'mailto:' + address + '?subject=' + encodeURIComponent(subject) +
  '&body=' + encodeURIComponent('Please let me know when the Android beta opens. I would like to try the free exercises.');
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

function deployment({brand, release, preview}) {
  if (!brand || (preview && !release)) return {};
  let local = {};
  try { local = parseEnv(read('../.env.local')); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  const { ANDROID_ORIGIN: origin, POSTHOG_PUBLIC_TOKEN: token, POSTHOG_HOST: host } = { ...local, ...process.env };
  if (origin && (new URL(origin).origin !== origin || !origin.startsWith('https://'))) {
    throw Error('ANDROID_ORIGIN must be a bare HTTPS origin without a trailing slash.');
  }
  if (release && origin !== 'https://securitylabapps.com') throw Error('Set ANDROID_ORIGIN to https://securitylabapps.com before release.');
  if (token || host) {
    if (!/^phc_[a-zA-Z0-9_-]+$/.test(token) || host !== 'https://us.i.posthog.com') {
      throw Error('Use a public PostHog US project token and ingestion host together.');
    }
    return { origin: release ? origin : undefined, token, host };
  }
  console.warn('Brand build without PostHog. Set POSTHOG_PUBLIC_TOKEN and POSTHOG_HOST to enable opt-in metrics.');
  return { origin: release ? origin : undefined };
}

export function destination(app) {
  if (!app.stores.play) return { kind: 'beta', label: 'Request a beta invite', url: invitation };
  const store = new URL(app.stores.play);
  if (store.origin !== 'https://play.google.com' || store.pathname !== '/store/apps/details' || !store.searchParams.get('id')) {
    throw Error('Only a public Google Play listing is accepted.');
  }
  return { kind: 'store', label: 'Get it on Google Play', url: store.href };
}

function action({ kind, label, url }, placement, brand) {
  if (kind === 'beta' && brand) {
    return betaForm(androidProduct, 'Security Lab for Android', placement);
  }
  return `<a class="primary" data-destination="${kind}" href="${esc(url)}">${label} <span aria-hidden="true">↗</span></a>
    ${kind === 'beta' ? `<p class="fine">Opens your email app. Send the draft to request an invitation when testing opens.</p>
    <details class="fallback"><summary>No email app?</summary><p>Email <strong>${address}</strong> with the subject “${subject}”.</p></details>` : ''}`;
}

const logo = `<span class="logo"><img src="media/mark.webp" width="36" height="36" alt="">Security Lab <span>for Android</span></span>`;
const pdfSource = 'https://developer.android.com/training/data-storage/shared/documents-files';
const grantSource = 'https://developer.android.com/reference/android/content/Intent#FLAG_GRANT_READ_URI_PERMISSION';
const keySource = 'https://mas.owasp.org/MASWE/MASVS-STORAGE/MASWE-0004/';

function reviewCases() {
  return `<article id="pdf" aria-labelledby="pdf-title" data-answer="approve">
    <p class="case-title" id="pdf-title" tabindex="-1">Preview a single PDF</p>
    <p>The user picks one PDF in Android’s system picker (<code>ACTION_OPEN_DOCUMENT</code>). Only that result supplies <code>selectedPdfUri</code>. Incoming third-party intents cannot set it.</p>
    <p>The app can read this content URI. It creates a new intent for the chosen viewer.</p>
    <div class="editor"><div class="file">Preview.kt <span>Kotlin</span></div>
    <pre><code><b>Intent</b>(ACTION_VIEW).apply {
  setDataAndType(
    selectedPdfUri, <i>"application/pdf"</i>
  )
  flags =
    <em>FLAG_GRANT_READ_URI_PERMISSION</em>
}</code></pre></div>
    <details class="answer"><summary>Read the review</summary>
      <h2 class="verdict" tabindex="-1">Approve the read grant.</h2>
      <p>The viewer gets temporary read access to the selected document. This grant covers neither edits nor other files. Forwarding an arbitrary incoming URI would require a separate trust check.</p>
      <div class="sources"><a href="${pdfSource}">System picker ↗</a><a href="${grantSource}">Read grant ↗</a></div>
    </details></article>
    <article id="key" aria-labelledby="key-title" data-answer="change">
    <p class="case-title" id="key-title" tabindex="-1">Ship a cloud storage key</p>
    <p>The release build replaces the placeholder with a real shared credential. It lets every copy of the app read and write every user’s files.</p>
    <p>The author marked the field <code>private</code>. Would you ship it?</p>
    <div class="editor"><div class="file">CloudStorage.kt <span>Kotlin</span></div>
    <pre><code><b>private const val</b> STORAGE_KEY =
  <i>"DEMO_PLACEHOLDER"</i></code></pre></div>
    <details class="answer"><summary>Read the review</summary>
      <h2 class="verdict" tabindex="-1">Request changes to key handling.</h2>
      <p>Kotlin’s <code>private</code> limits access in source code. The credential still ships with the app. Keep privileged access on the server, check each user’s permissions and revoke any key already shipped.</p>
      <div class="sources"><a href="${keySource}">OWASP MASWE-0004 ↗</a></div>
    </details></article>`;
}

function screenshots() {
  const screens = [
    ['02-review', 'Code review', 'A Kotlin review with three possible recommendations', 550, 978],
    ['03-feedback', 'Explanation', 'A checked quiz answer with the correct choice, explanation and next question button', 616, 1336],
    ['05-home', 'Course map', 'Lessons and progress in the Android course', 550, 978],
  ];
  return `<div class="device">${screens.map(([name,, alt, width, height], i) => `<img ${i ? 'hidden data-' : ''}src="media/${name}.webp" loading="lazy" decoding="async" width="${width}" height="${height}" alt="${alt}">`).join('')}</div>
  <div class="screens" role="group" aria-label="App screenshots" hidden>${screens.map(([,label],i) => `<button type="button" aria-pressed="${!i}">${label}</button>`).join('')}</div>`;
}

export function renderAndroid(app, options) {
  const { sample, policy, brand, canonical } = options;
  const { origin, token, host } = deployment(options);
  const target = destination(app);
  const waitlist = brand && target.kind === 'beta';
  const title = 'Security Lab for Android | Two free Kotlin code reviews';
  const description = 'Review an Android PDF permission and a cloud storage key. Decide what you would approve, then compare your reasoning with the review.';
  const faq = app.faq.map(([q,a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('');
  const schema = { '@context': 'https://schema.org', '@type':'SoftwareApplication', name:app.name,
    operatingSystem:'Android', applicationCategory:'EducationalApplication', description:app.intro,
    ...(target.kind === 'store' && { downloadUrl:target.url, offers:{'@type':'Offer', price:0, priceCurrency:'USD'} }) };
  const faqSchema = { '@context':'https://schema.org', '@type':'FAQPage',
    mainEntity:app.faq.map(([name,text]) => ({ '@type':'Question', name, acceptedAnswer:{'@type':'Answer', text} })) };
  const meta = (heading, text, path, prefix) => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f5f8fe" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#0e1424" media="(prefers-color-scheme:dark)">
<title>${heading}</title>
<meta name="description" content="${text}">
<meta property="og:type" content="website">
<meta property="og:title" content="${heading}">
<meta property="og:description" content="${text}">
${origin || canonical ? `<link rel="canonical" href="${esc((origin || canonical) + path)}">` : ''}
${origin ? `<meta property="og:url" content="${origin}${path}">
<meta property="og:image" content="${origin}/media/share.png">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:image:alt" content="Security Lab for Android code review practice">` : ''}
<link rel="icon" href="${prefix}media/mark.webp" type="image/webp">
<style>${read('style.css')}</style>`;
  const html = `<!doctype html>
<html lang="en" data-type="software" data-radius="soft"><head>
${meta(title, description, '/', '')}
<script>document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)</script>
<meta name="page-type" content="software"><meta name="site-kind" content="software">
<script type="application/ld+json">${JSON.stringify([schema, faqSchema]).replaceAll('<', '\\u003c')}</script>
</head><body id="top">
<header class="nav"><div class="wrap"><a href="#review" class="skip">Skip to the code review</a><a href="#top" aria-label="Security Lab for Android home">${logo}</a>
<nav aria-label="Page"><a href="#course">Course</a><a href="#faq">FAQ</a><a class="nav-action" href="#access">${target.kind === 'beta' ? 'Android beta' : 'Google Play'} <span aria-hidden="true">↗</span></a></nav></div></header>
<main>
<section class="hero" data-enter><div class="wrap"><div class="hero-text split">
  <div class="intro">
    <div class="eyebrow"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><circle cx="4" cy="4" r="2"/><circle cx="4" cy="14" r="2"/><circle cx="14" cy="14" r="2"/><path d="M4 6v6m10 0V7q0-3-3-3H8m2-2L8 4l2 2"/></svg> Free code review</div>
    <h1>Would you approve <span class="line2">this <span>Android PR?</span></span></h1>
    <p>Review two Kotlin changes. Make the call and see what each decision means for your users.</p>
    ${read('diagram.svg')}
  </div>
  <div class="practice panel" id="review" tabindex="-1">
    <div class="review-head" hidden><span id="progress"></span><button type="button" id="switch">Case from the video <span aria-hidden="true">↗</span></button></div>
    ${reviewCases()}
    <div class="choices" role="group" aria-label="Your review decision" hidden>
      <button type="button" data-choice="approve"><svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><path d="m3 10 5 5L17 5"/></svg>Approve</button>
      <button type="button" data-choice="change"><svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h14v11H8l-5 4ZM6 7h8m-8 3h5"/></svg>Request changes</button>
    </div>
    <div class="follow" hidden><button id="next" class="primary" type="button">Next review <span aria-hidden="true">→</span></button></div>
    <div class="finish" hidden>
      <strong>${waitlist ? 'Both reviews complete. Want to try the app?' : 'Both reviews complete'}</strong>
      ${action(target, 'after_reviews', brand)}
      <button id="again" type="button">Review again</button>
    </div>
  </div>
</div></div></section>
<section id="course"><div class="wrap split">
  <div class="overview">
    <div class="eyebrow">Inside the Android app</div>
    <h2>Practice the decisions behind a release.</h2>
    <p>Follow a file through the Android sandbox, review a permission change or decide how to handle a shared key. Revisit the questions you missed, even offline.</p>
    <dl class="stats">${app.facts.slice(0,3).map(f => {const [n,...label] = f.split(' ');return `<div><dt>${label.join(' ')}</dt><dd data-count>${n}</dd></div>`}).join('')}</dl>
    <p>Start with three free modules and one new lesson a day. Buy the remaining ten once.</p>
    <a class="text-link" href="#modules">Explore the syllabus <span aria-hidden="true">↓</span></a>
  </div>
  <div class="showcase">${screenshots()}</div>
</div></section>
<section id="faq"><div class="wrap split">
  <div class="guide"><div class="eyebrow">Course guide</div><h2>What’s included?</h2>
    <div class="syllabus">
      <svg viewBox="0 0 416 56" role="img" aria-label="Three free modules and ten more with full access">
        ${app.topics.map((_,i)=>`<rect x="${i*32}" width="24" height="56" rx="6" fill="var(--${i<app.freeTopics?'blue':'line'})"/>`).join('')}
      </svg>
      <div><strong>3 free</strong><span>10 with Full Access</span></div>
    </div>
  </div>
  <div class="questions">
    <details id="modules"><summary>Explore all 13 modules</summary><ol>${app.topics.map((name,i) => `<li>${name}${i<app.freeTopics ? ' <small>Free</small>' : ''}</li>`).join('')}</ol></details>
    <details><summary>Try three more quiz questions</summary>${app.samples.map(sample).join('')}</details>
    ${faq}
    <details id="privacy"><summary>How does this website use data?</summary>
    <p>${token ? 'Optional web analytics are off by default. If you opt in, this page sends visits, review starts and completions, and beta submission attempts, accepted requests or store clicks to PostHog in the US. It sends a random page ID, case name, step and recognized campaign tags. Your browser also sends network information such as your IP address. No answers, email, full URLs, cookies, user profiles or session recordings. Uncheck the box to stop. Reloading resets your choice.' : 'This version of the page sends no analytics.'}</p>
    ${waitlist ? `<p>When you join, Cloudflare Turnstile checks your browser for spam. Security Lab stores your email and signup date in Cloudflare D1 to invite you to the Android test. We don’t send your email to PostHog. For deletion, contact ${brandAddress}.</p>` : target.kind === 'beta' ? '<p>Sending a beta request shares your address and message with Security Lab for a reply. You can request deletion by email.</p>' : ''}
    <p>The Android app has no analytics.</p>
    <a href="privacy/index.html">App privacy policy ↗</a></details>
  </div>
</div></section>
</main>
<footer class="closing" id="access"><div class="wrap">
  <div class="split close-body">
  <div><div class="eyebrow">Security Lab for Android</div><h2>${target.kind === 'beta' ? 'Join the Android beta' : 'Continue on Android'}</h2>
<p>${target.kind === 'beta' ? 'If invited to the Google Play closed test, plan to stay enrolled for two weeks, try three short exercises and share feedback. No purchase or public review is required.' : 'Start with three free modules on Google Play.'}</p>
${action(target, 'footer', brand)}</div>
  ${target.kind === 'beta' ? read('invitation.svg') : '<img class="store-graphic" alt="Practice code review with Security Lab" loading="lazy" src="media/share.png" width="1024" height="500">'}
  </div>
  <div class="legal">
  ${brand ? `<p id="more-apps" class="product-links">${companionApps.map(product => `<a href="${product.slug}/index.html">${product.name}</a>`).join(' · ')}</p>` : ''}
  ${token ? `<div id="measurement" hidden data-host="${host}" data-token="${token}"><label><input type="checkbox" id="consent" autocomplete="off">Share website usage for this visit</label><a href="#privacy">Details</a></div>` : ''}
  <div class="bottom"><a href="#top">${logo.replace('<img ', '<img loading="lazy" ')}</a><p>${app.trademark}</p><a href="privacy/index.html">App privacy</a><a href="#privacy">Web privacy</a></div></div></div></footer>
<script>${waitlist ? betaControls + '\n' : ''}${read('review.js')}</script>
<script type="module">
if (location.protocol !== 'file:' && matchMedia('(min-width: 881px) and (prefers-reduced-motion: no-preference)').matches) {
  const stats = document.querySelector('.overview .stats');
  stats.dataset.moment = 'counter-rolls';
  stats.dataset.momentOpts = '{"duration":650}';
  import('./assets/moments/moments.js').catch(() => {
    delete stats.dataset.moment;
    delete stats.dataset.momentOpts;
  });
}
</script></body></html>`;
  const privacy = `<!doctype html><html lang="en"><head>${meta('Security Lab for Android | App privacy', 'How the Android app handles study progress, feedback and purchases.', '/privacy/', '../')}</head>
<body><main class="policy"><a href="../index.html">← Security Lab for Android</a><h1>App privacy policy</h1>${policy(brand ? brandAddress : address)}</main></body></html>`;
  return { html: html.replace(/[ \t]+$/gm, ''), privacy, origin };
}

export function assets(dir, brand = false) {
  cpSync(new URL('assets/', import.meta.url), join(dir,'assets'), { recursive:true, filter: path => brand || !path.endsWith('/beta.js') });
  cpSync(new URL('media/', import.meta.url), join(dir,'media'), { recursive:true });
}

export function exportBrand(root, app, options) {
  const { html, privacy, origin } = renderAndroid(app, { ...options, brand:true });
  const dir = join(root,'dist');
  mkdirSync(join(dir, 'privacy'), { recursive:true });
  writeFileSync(join(dir,'index.html'), html);
  writeFileSync(join(dir,'privacy/index.html'), privacy);
  assets(dir, true);
  const paths = ['/', '/privacy/'];
  writeFileSync(join(dir, 'review.css'), read('style.css') + '\n');
  for (const product of companionApps) {
    const path = `/${product.slug}/`;
    const page = productPage(product, {
      brand: true,
      catalog: '../index.html#more-apps',
      canonical: origin ? origin + path : undefined,
      policy: options.policy(brandAddress, product.slug),
    });
    mkdirSync(join(dir, path, 'privacy'), { recursive: true });
    writeFileSync(join(dir, path, 'index.html'), page.html);
    writeFileSync(join(dir, path, 'privacy', 'index.html'), page.privacy);
    paths.push(path, path + 'privacy/');
  }
  const urls = origin ? paths.map(path => `<url><loc>${origin}${path}</loc></url>`).join('') : '';
  writeFileSync(join(dir,'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`);
  writeFileSync(join(dir,'robots.txt'), origin ? `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  console.log('Built standalone site into dist/.');
}
