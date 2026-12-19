import { readFileSync } from 'node:fs';
import { apps } from '../content/apps.mjs';
import { betaActions, androidProduct } from '../content/beta-products.mjs';
import { betaControls, betaForm } from '../android/beta.mjs';

export const companionApps = apps.filter(app => app.slug !== androidProduct && Object.hasOwn(betaActions, app.slug));
const titles = {
  'security-lab-ios': 'Can a known path cross the sandbox?',
  'security-lab-network': 'Filter a saved capture',
  'core-one-study': 'Choose a phone interface',
};
const caseScript = readFileSync(new URL('./case.js', import.meta.url), 'utf8').trim();
const esc = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

function document(title, description, canonical, stylesheet, body, jsonLd = []) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">
<meta property="og:url" content="${esc(canonical)}">` : ''}
<link rel="stylesheet" href="${stylesheet}">
${jsonLd.map(data => `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`).join('\n')}
</head>${body}</html>
`;
}

export function productPage(app, { brand, canonical, catalog, policy, sample, jsonLd }) {
  const name = esc(app.name);
  const questionIndex = app.slug === 'security-lab-network' ? 1 : 0;
  const sampleQuestion = app.samples[questionIndex];
  const question = app.slug === 'security-lab-network' ? {
    ...sampleQuestion,
    prompt: 'You have a saved practice capture and want to show only DNS traffic while keeping the original data. What should you do?',
    options: [
      'Apply a display filter to the saved capture.',
      'Use a capture filter on the saved capture.',
      'Delete all other packets from the file.',
      'Start a new capture and discard the saved one.',
    ],
    answer: 0,
    explanation: 'A display filter changes which packets Wireshark shows. The saved capture still contains all original packets. A capture filter controls which packets are collected during a capture.',
  } : sampleQuestion;
  const otherSamples = app.samples.filter((_, index) => index !== questionIndex);
  const title = titles[app.slug];
  const storeLinks = [
    [app.stores.appStore, 'Download on the App Store'],
    [app.stores.play, 'Get it on Google Play'],
  ].filter(([url]) => url)
    .map(([url, label]) => `<a class="primary" href="${esc(url)}">${label}</a>`).join(' ');
  const waitlist = brand && !storeLinks;
  const faq = app.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  const topics = app.topics.map(topic => `<li>${esc(topic)}</li>`).join('');
  const source = question.source
    ? `<a href="${esc(question.source)}">Read the source</a>`
    : `<p>CompTIA A+ Core 1 objective ${esc(question.objective)}</p>`;
  const choices = question.options.map((option, i) => `<label><input type="radio" name="choice" value="${i}" disabled> ${esc(option)}</label>`).join('\n');
  const html = document(app.name, app.tagline, canonical, '../review.css', `<body class="product" id="top">
<header class="nav"><div class="wrap">
  <a class="skip" href="#case">Skip to the practice case</a><a class="logo" href="#top" aria-label="${name} home">${esc(app.family)}</a>
  <nav aria-label="Page"><a href="#course">Course</a><a href="#faq">FAQ</a><a class="nav-action" href="${waitlist || storeLinks ? '#access' : '#case'}">${waitlist ? 'Beta' : storeLinks ? 'Download' : 'Practice'}</a></nav>
</div></header>
<main>
<section class="hero"><div class="wrap"><div class="split">
  <div class="intro"><h1>${name}</h1><p>${esc(app.tagline)}</p></div>
  <article class="practice" id="case" aria-labelledby="case-title" data-answer="${question.answer}">
    <h2 class="case-title" id="case-title">${title}</h2>
    <fieldset><legend>${esc(question.prompt)}</legend>${choices}</fieldset>
    <button class="primary check-answer" type="button" disabled>Check answer</button>
    <details class="answer"><summary>Read the explanation</summary>
      <h3 class="verdict" tabindex="-1">${esc(question.options[question.answer])}</h3>
      <p>${esc(question.explanation)}</p>
      <div class="sources">${source}</div>
    </details>
  </article>
</div></div></section>
<section id="course"><div class="wrap split">
  <div class="overview"><h2>Inside the app</h2><p>${esc(app.howItWorks)}</p>
    <ul>${app.facts.map(fact => `<li>${esc(fact)}</li>`).join('')}</ul>
  </div>
  <div class="questions"><h3>${app.freeTopics ? 'Modules' : 'Exam domains'}</h3><ol>${topics}</ol></div>
</div></section>
<section id="faq"><div class="wrap split"><h2>Questions and answers</h2><div class="questions">
  ${faq}
  ${!brand ? `<details><summary>More sample questions</summary>${otherSamples.map(sample).join('')}</details>` : ''}
</div></div></section>
</main>
<footer class="closing" id="access"><div class="wrap">
  ${waitlist ? `<div class="split close-body"><div><h2>Join the beta</h2>
    <p>Request an invitation to test ${name} and share feedback. No purchase or public review is required.</p>
    ${betaForm(app.slug, name, 'footer')}</div>
    <div class="questions" id="privacy"><h3>Web privacy</h3>
      <p>Cloudflare Turnstile checks your browser for spam. We store your email, the selected app and the signup date in Cloudflare D1 for beta invitations. To request deletion, email hello@securitylabapps.com.</p>
    </div></div>` : `<div class="close-body">${storeLinks || '<p>Coming soon to the App Store and Google Play.</p>'}</div>`}
  <div class="bottom"><a href="${catalog}">More apps</a><p>${esc(app.trademark)}</p><a href="privacy/index.html">App privacy</a></div>
</div></footer>
<script>${caseScript}
${waitlist ? betaControls + "\nsetupBeta(() => import('../assets/beta.js'));" : ''}
</script></body>`, jsonLd);
  const privacy = brand ? document(`${app.name} | App privacy`, `How ${app.name} handles your data.`,
    canonical && canonical + 'privacy/', '../../review.css', `<body><main class="policy"><a href="../index.html">← ${name}</a>
<h1>App privacy policy</h1>${policy}</main></body>`) : undefined;
  return { html, privacy };
}
