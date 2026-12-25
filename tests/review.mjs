// Run after node build.mjs --brand. No external requests unless --live-qa is explicit.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { apps } from '../content/apps.mjs';
import { destination, renderAndroid, exportBrand } from '../android/page.mjs';
import { archiveBrand } from '../android/archive.mjs';
import { betaActions, androidProduct } from '../content/beta-products.mjs';
import { companionApps } from '../product/page.mjs';

const base = new URL('../dist/',import.meta.url);
const template = readFileSync(new URL('index.html',base),'utf8');
const privacy = readFileSync(new URL('privacy/index.html',base),'utf8');
const capture = process.argv.includes('--live-qa');
const artifacts = process.env.REVIEW_SCREENSHOTS;
const hasMetrics = template.includes('data-token=');
assert(!capture || hasMetrics, 'The local brand build has no public token.');
assert(!/posthog|<script/i.test(privacy));
const catalogPrivacy = readFileSync(new URL('../docs/security-lab-android/privacy/index.html',import.meta.url),'utf8');
for (const policy of [privacy, catalogPrivacy]) {
  assert(policy.includes('one-time purchase through Google Play'));
  assert(!/App Store|TestFlight|iPhone|Apple/.test(policy.split('<body>')[1]));
}
assert(!/github\.io|internaltest|utm_email|@gmail|mailto:|securitylab\.page/i.test(template + privacy));
assert([template, privacy].every(html=>html.includes('hello@securitylabapps.com')));
assert(!template.includes('TURNSTILE_SECRET'));
// GitHub Pages has no signup API. Keep the static catalog usable without the brand backend.
const catalog = slug => readFileSync(new URL('../docs/' + slug + '/index.html', import.meta.url), 'utf8');
const catalogAndroid = catalog(androidProduct);
for (const html of [catalogAndroid, ...companionApps.map(product => catalog(product.slug))]) {
  assert(html.includes('href="privacy/index.html"'));
  assert(!/phc_|<form\b|data-token=|<script[^>]+src="[^"]*(?:turnstile|beta\.js)|\/api\/beta\b/i.test(html));
}
if (!apps.find(app => app.slug === androidProduct).stores?.play) {
  const invitations = [...catalogAndroid.matchAll(/data-destination="beta" href="([^"]+)"/g)];
  assert.equal(invitations.length, 2);
  for (const [, href] of invitations) {
    const link = new URL(href.replaceAll('&amp;', '&'));
    assert.equal(link.protocol, 'mailto:');
    assert(link.pathname.includes('@') && link.searchParams.get('subject') && link.searchParams.get('body'));
  }
}

const app = apps.find(app => app.playOnly);
const storeApp = { ...app, stores:{ play:'https://play.google.com/store/apps/details?id=example.product' } };
assert.throws(()=>destination({stores:{play:'https://play.google.com/apps/internaltest/123'}}));
const published = renderAndroid(storeApp, {brand:true, preview:true, sample:()=>'',policy:()=>''}).html;
assert.equal(published.match(/data-destination="store"/g)?.length,2);
assert(!published.includes('mailto:') && !published.includes('Android beta') && !published.includes('<form'));
// Standalone publishing must never silently derive a personal URL.
const staging = mkdtempSync(join(tmpdir(),'android-brand-'));
const buildEnv = ['ANDROID_ORIGIN', 'POSTHOG_PUBLIC_TOKEN', 'POSTHOG_HOST'];
const previousEnv = buildEnv.map(key => [key, process.env[key]]);
const mockToken = 'phc_archive_test';
const metricsHost = 'https://us.i.posthog.com';
try {
  const options = {release:true, sample:()=>'', policy:()=>''};
  process.env.ANDROID_ORIGIN = '';
  assert.throws(()=>exportBrand(staging,app,options),/ANDROID_ORIGIN/);
  assert.throws(()=>archiveBrand(staging,app,options),/ANDROID_ORIGIN/);
  process.env.ANDROID_ORIGIN = 'https://securitylab.page';
  assert.throws(()=>archiveBrand(staging,app,options),/ANDROID_ORIGIN/);
  process.env.ANDROID_ORIGIN = 'https://securitylabapps.com';
  process.env.POSTHOG_PUBLIC_TOKEN = mockToken;
  process.env.POSTHOG_HOST = metricsHost;
  exportBrand(staging,app,options);
  const output = name => readFileSync(join(staging,'dist',name),'utf8');
  assert(output('index.html').includes('rel="canonical" href="https://securitylabapps.com/"'));
  assert(output('sitemap.xml').includes('https://securitylabapps.com/privacy/'));
  assert(output('index.html').includes('property="og:image" content="https://securitylabapps.com/media/share.png"'));
  assert(output('index.html').includes('name="twitter:card" content="summary_large_image"'));
  assert(output('index.html').includes('id="more-apps"'));
  assert(output('index.html').includes(`data-token="${mockToken}"`));
  assert(output('privacy/index.html').includes('rel="canonical" href="https://securitylabapps.com/privacy/"'));
  assert(output('robots.txt').includes('https://securitylabapps.com/sitemap.xml'));
  assert(!/data-token|posthog/i.test(output('privacy/index.html')));
  for (const { slug } of companionApps) {
    assert(output(slug + '/index.html').includes(`rel="canonical" href="https://securitylabapps.com/${slug}/"`));
    assert(output(slug + '/privacy/index.html').includes(`rel="canonical" href="https://securitylabapps.com/${slug}/privacy/"`));
    assert(output('sitemap.xml').includes(`<loc>https://securitylabapps.com/${slug}/</loc>`));
    assert(!/data-token|posthog/i.test(output(slug + '/index.html')));
  }
  // Both archives should contain exactly the fresh build, without stale or hidden files.
  const dir = join(staging,'dist');
  const expected = readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name).slice(dir.length+1)).sort();
  writeFileSync(join(dir,'media','stale.webp'),'stale');
  writeFileSync(join(dir,'.env.local'),'dummy');
  for (const { release, configured } of [
    { release: false, configured: true },
    { release: true, configured: true },
    { release: true, configured: false },
  ]) {
    process.env.POSTHOG_PUBLIC_TOKEN = configured ? mockToken : '';
    process.env.POSTHOG_HOST = configured ? metricsHost : '';
    archiveBrand(staging,app,{...options,release});
    const archive = join(staging,'artifacts',release?'security-lab-release.zip':'security-lab-preview.zip');
    const unzip = (...args)=>execFileSync('unzip',args,{encoding:'utf8'});
    const entries = release ? [
      ...expected.map(name=>'dist/'+name), 'functions/api/beta.js', 'content/beta-products.mjs',
      'migrations/0001_beta.sql', 'migrations/0002_product_beta.sql',
    ].sort() : expected;
    assert.deepEqual(unzip('-Z1',archive).trim().split('\n').sort(),entries);
    const html = unzip('-p',archive,release?'dist/index.html':'index.html');
    assert.equal(html.includes('property="og:url" content="https://securitylabapps.com/"'),release);
    assert.equal(html.includes('rel="canonical" href="https://securitylabapps.com/"'),release);
    assert.equal(html.includes(`data-token="${mockToken}"`), release && configured);
    for (const { slug } of companionApps) {
      const childHtml = unzip('-p', archive, (release ? 'dist/' : '') + slug + '/index.html');
      assert(!/data-token|posthog/i.test(childHtml));
    }
    if (!release) {
      assert(!html.includes('data-token'));
      assert(unzip('-p',archive,'robots.txt').includes('Disallow: /'));
    }
  }
} finally {
  rmSync(staging,{ recursive:true,force:true });
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
assert(gzipSync(template).length < 16000);
console.log('HTML gzip bytes',gzipSync(template).length,'Opt-in available',hasMetrics);

const profile = mkdtempSync(join(tmpdir(),'android-review-test-'));
const bin = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const child = spawn(bin, ['--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--user-data-dir='+profile,'about:blank'],
  { stdio:['ignore','ignore','ignore','pipe','pipe'] });
let id = 0, sessionId, buffer = '';
const awaiting = new Map();
const errors = [];
let configs, submissions, failWrite, widgetLoads, product = androidProduct;
const mockWidget = `
  window.turnstile = {
    render(container, opts) {
      if (!container || opts.sitekey !== "public-test" || opts.action !== ${JSON.stringify(betaActions)}[document.querySelector("form.beta").dataset.product]) window.allSafe = false;
      setTimeout(() => window.rejectChallenge ? opts["error-callback"]() : opts.callback("test-proof"), 25);
      return "mock-widget";
    },
    remove(id) { if (id !== "mock-widget") window.allSafe = false; }
  };
`;
function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    const req = {id:++id,method,params,sessionId};
    awaiting.set(id,{resolve,reject});
    child.stdio[3].write(JSON.stringify(req)+'\0');
  });
}
const limit = setTimeout(()=>child.kill(),65000);
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data',chunk=>{
  buffer+=chunk;
  while (buffer.includes('\0')) {
    const end = buffer.indexOf('\0');
    const msg = JSON.parse(buffer.slice(0,end));
    buffer = buffer.slice(end+1);
    if (msg.id) {
      const pending = awaiting.get(msg.id);
      if (msg.error) pending.reject(Error(msg.error.message)); else pending.resolve(msg.result);
      awaiting.delete(msg.id);
    } else if (msg.method==='Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text);
    } else if (msg.method==='Fetch.requestPaused') {
      const {requestId,request} = msg.params;
      const url = new URL(request.url);
      // Exercise real browser fetch semantics without sending a request off the machine.
      const fulfill = (body, mime, status=200) => send('Fetch.fulfillRequest', {
        requestId, responseCode:status, responseHeaders:[{name:'Content-Type',value:mime}],
        body:Buffer.from(body).toString('base64')
      });
      const publicFile = url.pathname === '/' + product + '/' ? product + '/index.html'
        : /^(?:\/index\.html|\/media\/[\w-]+\.webp|\/assets\/beta\.js|\/review\.css)$/.test(url.pathname)
          ? url.pathname.slice(1) : null;
      if (url.origin==='http://localhost' && publicFile) {
        const mime = publicFile.endsWith('webp') ? 'image/webp' : publicFile.endsWith('js') ? 'text/javascript'
          : publicFile.endsWith('css') ? 'text/css' : 'text/html; charset=utf-8';
        fulfill(readFileSync(new URL(publicFile,base)),mime);
      } else if (url.href==='http://localhost/favicon.ico') {
        fulfill('', 'image/x-icon', 404);
      } else if (url.href==='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit') {
        widgetLoads++;
        fulfill(mockWidget,'text/javascript');
      } else if (url.href==='http://localhost/api/beta' && request.method==='GET') {
        configs++;
        fulfill('{"sitekey":"public-test"}','application/json');
      } else if (url.href==='http://localhost/api/beta' && request.method==='POST') {
        submissions++;
        const headers = new Headers(request.headers);
        if (headers.get('origin') !== url.origin || headers.get('content-type') !== 'application/json' ||
            headers.has('cookie') || request.postData !== JSON.stringify({email:'tester@example.test',token:'test-proof',product})) {
          errors.push('Unexpected beta request headers or fields');
        }
        if (failWrite) fulfill('{"error":"unavailable"}','application/json',503);
        else fulfill('{"accepted":true}','application/json');
      } else if (capture && url.href==='https://us.i.posthog.com/i/v0/e/') {
        send('Fetch.continueRequest',{requestId});
      } else {
        errors.push('Unexpected network request to '+url.origin+url.pathname);
        send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});
      }
    }
  }
});
const evaluate = async expression => {
  const res = await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  assert(!res.exceptionDetails, 'Page evaluation failed at '+expression.slice(0,80));
  return res.result.value;
};
async function shot(name) {
  if (!artifacts) return;
  mkdirSync(artifacts,{recursive:true});
  await wait(80);
  const {data} = await send('Page.captureScreenshot',{format:'png'});
  writeFileSync(join(artifacts,name+'.png'),Buffer.from(data,'base64'));
}
async function until(condition) {
  for (let i=0;i<100;i++) {
    if (await evaluate(condition)) return;
    await wait(20);
  }
  assert.fail('Timed out waiting for ' + condition);
}
const click = selector => evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
const campaignContent = {
  320: 'hook-a-silent', 375: 'hook-b-silent', 390: 'full', 768: 'full-silent', 1440: 'carousel',
};
const sizes = capture ? [390] : [320,360,375,390,430,620,768,820,881,1024,1440];
const viewportOk = async () => {
  assert(await evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll("pre")].every(p=>p.scrollWidth <= p.clientWidth+1)'), 'Overflow in review');
};
try {
  const {targetInfos} = await send('Target.getTargets');
  const page = targetInfos.find(t=>t.type==='page');
  ({sessionId}=await send('Target.attachToTarget',{targetId:page.targetId,flatten:true}));
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.events = []; window.results = [];
    window.allSafe = true;
    if (location.search.includes('width=430')) Object.defineProperty(navigator,'globalPrivacyControl',{ value:true });
    if (location.search.includes('width=620')) Object.defineProperty(navigator,'doNotTrack',{ value:'1' });
    const originalFetch = window.fetch;
    window.fetch = async (url,opts) => {
      if (url==='/api/beta') {
        if (opts.credentials!=='omit' || opts.referrerPolicy!=='origin') window.allSafe = false;
        return originalFetch(url,opts);
      }
      const {event,properties}=JSON.parse(opts.body);
      if (url !== 'https://us.i.posthog.com/i/v0/e/' || opts.referrerPolicy !== 'no-referrer' ||
          opts.credentials !== 'omit' || properties.environment !== 'qa' ||
          opts.body.includes('discard-me') || opts.body.includes('tester@') || opts.body.includes('test-proof') || properties.$process_person_profile!==false ||
          properties.$geoip_disable!==true || properties.utm_source!=='qa' ||
          properties.utm_content !== ${JSON.stringify(campaignContent)}[new URLSearchParams(location.search).get('width')] ||
          Object.keys(properties).some(k=>!['$process_person_profile','$geoip_disable','product','surface','case_id',
            'environment','completed_count','placement','utm_source','utm_medium','utm_campaign','utm_content'].includes(k))) {
        window.allSafe = false;
        throw Error('Unexpected event payload');
      }
      events.push(event + (properties.case_id ? ':' + properties.case_id : ''));
      if (${capture}) {
        const response=await originalFetch(url,opts);
        results.push(response.status);
      }
    };
    document.addEventListener('click',e=>{if(e.target.closest('a[data-destination]'))e.preventDefault()});
  `});
  for (const width of sizes) {
    configs = submissions = widgetLoads = 0;
    failWrite = width===390;
    const height = width===320 ? 680 : width===390 ? 844 : width===1440 ? 900 : width===1024 ? 768 : 920;
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<768,deviceScaleFactor:1});
    await send('Emulation.setEmulatedMedia',{features:[
      {name:'prefers-color-scheme',value:[320,375,820,1024].includes(width)?'dark':'light'},
      {name:'prefers-reduced-motion',value:width<=820?'no-preference':'reduce'}]});
    const reverse = [360,820].includes(width);
    const content = campaignContent[width] || 'discard-me';
    await send('Page.navigate',{url:'http://localhost/index.html?utm_source=qa&utm_medium=test&utm_campaign=qa&utm_content='+content+'&width='+width+(reverse?'#key':'')});
    for (let n=0;n<60 && !(await evaluate('document.documentElement?.dataset.ready==="true"'));n++) await wait(25);
    assert(await evaluate('document.documentElement.dataset.ready==="true"'));
    assert(await evaluate('!document.querySelector(".stats[data-moment]")'), 'Unexpected counter effect');
    if ([390,1440].includes(width)) {
      assert(await evaluate('document.querySelector(".choices").getBoundingClientRect().bottom<=innerHeight'), 'Choices below the fold');
    }
    if (width===1440) {
      assert(await evaluate(`['#review', '.close-body > :last-child'].every(selector => {
        const el = document.querySelector(selector);
        return Math.abs(el.getBoundingClientRect().right - el.closest('.wrap').getBoundingClientRect().right) < 1;
      })`), 'The review and footer art should reach the right grid edge');
    }
    await viewportOk();
    assert.equal(await evaluate('events.length'),0);
    await shot(String(width));
    if (artifacts && [320,390,1440].includes(width)) {
      for (const part of ['course','faq','access']) {
        await evaluate(`document.getElementById('${part}').scrollIntoView()`);
        await shot(width+'-'+part);
      }
      await evaluate('scrollTo(0,0)');
    }
    const consentAvailable = hasMetrics && ![430,620].includes(width);
    assert.equal(await evaluate('Boolean(document.querySelector("#measurement:not([hidden])"))'),consentAvailable);
    const allowed = consentAvailable && width!==360;
    if (allowed) await click('#consent');
    if (!capture) {
      await click('#switch');
      await click('#switch');
    }
    const approveFirst = width!==375 && !reverse;
    await click(approveFirst?'[data-choice=approve]':'[data-choice=change]');
    assert.equal(await evaluate('document.querySelector("article:not([hidden]) .answer").classList.contains("correct")'),width!==375);
    assert(await evaluate('!document.querySelector(".follow").hidden && document.querySelector(".finish").hidden'));
    await viewportOk();
    if (width===390) await shot('answer');
    await click('#next');
    await click(reverse?'[data-choice=approve]':'[data-choice=change]');
    assert(await evaluate('!document.querySelector(".finish").hidden && document.querySelectorAll("form.beta").length===2'));
    assert(await evaluate('!document.querySelector("#review #measurement") && !document.querySelector("#measurement:not(footer *)")'));
    await viewportOk();
    if ([320,390,1440].includes(width)) await shot(width+'-finish');
    const active = [360,820].includes(width) ? '.close-body' : '.finish';
    const field = active+' input[type=email]';
    const submit = active+' .primary';
    await evaluate(`document.querySelector("${field}").value = "invalid"`);
    await click(submit);
    assert.equal(configs + submissions + widgetLoads, 0);
    await evaluate(`document.querySelector("${field}").value = "tester@example.test"`);
    const attempt = async () => {
      await evaluate(`{ const activeForm = document.querySelector("${active} form");
        activeForm.requestSubmit();
        activeForm.requestSubmit(); }`);
      assert(await evaluate('document.querySelectorAll(".beta button:disabled").length===2 && document.querySelector("#again").disabled'));
      await until('!document.querySelector("#again").disabled');
      assert(await evaluate('!document.querySelector(".beta button:disabled,.beta input[readonly]")'));
    };
    if (width===320) await evaluate('window.rejectChallenge = true');
    await attempt();
    if (failWrite || width===320) {
      assert.equal(submissions,failWrite?1:0);
      assert(await evaluate('!document.querySelector(".joined") && !events.includes("beta_submitted")'));
      assert(await evaluate('document.querySelector(".finish .beta-status").textContent.includes("try again")'));
      assert(await evaluate('document.querySelector(".finish input").value==="tester@example.test"'));
      if (artifacts) await shot(width+'-error');
      if (!capture) {
        failWrite = false;
        await evaluate('window.rejectChallenge = false');
        await attempt();
      }
    }
    if (!capture) {
      assert.equal(submissions,width===390?2:1);
      assert.equal(configs,[320,390].includes(width)?2:1);
      assert.equal(widgetLoads,1);
      assert(await evaluate('document.querySelectorAll(".beta.joined .beta-fields[hidden]").length===2'));
      assert(await evaluate('[...document.querySelectorAll(".beta input")].every(e=>!e.value)'));
      await viewportOk();
      if ([320,390,1440].includes(width)) await shot(width+'-joined');
    }
    if (capture) {
      for(let i=0;i<100 && (await evaluate('results.length'))<6;i++) await wait(100);
      console.log('QA PostHog responses',await evaluate('results'));
      assert(await evaluate('results.length===6 && results.every(n=>n===200)'));
    }
    if (allowed) {
      const events = await evaluate('events');
      assert.equal(events.length,capture?6:7);
      if (!capture) assert.equal(events.at(-1),'beta_submitted');
      for (const k of ['review_visit','case_start:pdf','case_completed:pdf','case_start:key','case_completed:key','beta_click']) assert(events.includes(k),k);
      await click('#consent');
    }
    await click('#again');
    await click('[data-choice=approve]');
    assert.equal(await evaluate('events.length'),allowed?(capture?6:7):0);
    if ([320, 390, 1440].includes(width)) {
      const frame = await evaluate('document.querySelector(".device").getBoundingClientRect().toJSON()');
      assert(Math.abs(frame.width * 978 / 550 - frame.height) < 2);
      if (artifacts) await evaluate('document.querySelector(".showcase").scrollIntoView({block:"center"})');
      for (const [index, naturalWidth, naturalHeight] of [[1, 550, 978], [2, 616, 1336], [3, 550, 978]]) {
        const selector = `.device img:nth-child(${index})`;
        await click(`.screens button:nth-child(${index})`);
        await until(`document.querySelector('${selector}').naturalHeight > 0`);
        assert(await evaluate(`(() => {
          const img = document.querySelector('${selector}');
          const frame = img.closest('.device').getBoundingClientRect();
          return document.querySelectorAll('.device img:not([hidden])').length === 1 &&
            !img.hidden && getComputedStyle(img).objectFit === 'contain' &&
            img.naturalWidth === ${naturalWidth} && img.naturalHeight === ${naturalHeight} &&
            Math.abs(frame.width - ${frame.width}) < 1 && Math.abs(frame.height - ${frame.height}) < 1;
        })()`));
        await shot(`${width}-gallery-${index}`);
      }
    }
    await click('.text-link');
    assert(await evaluate('document.querySelector("#modules").open'));
    await viewportOk();
    assert(await evaluate('allSafe'));
    assert(await evaluate('!localStorage.length && !sessionStorage.length && !document.cookie'));
    await click('.bottom a[href="#privacy"]');
    assert(await evaluate('document.querySelector("#privacy").open'));
    assert.deepEqual(errors,[]);
    console.log(width, 'OK');
  }
  if (!capture) {
    for (const { slug } of companionApps) {
      product = slug;
      for (const width of [320, 1440]) {
        const height = width === 320 ? 680 : 900;
        configs = submissions = widgetLoads = 0;
        failWrite = true;
        await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width===320,deviceScaleFactor:1});
        await send('Page.navigate',{url:'http://localhost/' + slug + '/?width=' + width + '#case'});
        await until('document.querySelector("#case input[type=radio]:not(:disabled)")');
        await viewportOk();
        assert(await evaluate('document.querySelectorAll("#case").length === 1'));
        assert(await evaluate('document.querySelector(".check-answer").disabled'));
        assert(await evaluate('!document.querySelector("#measurement") && events.length === 0'));
        const logo = await evaluate('document.querySelector("header .logo").getAttribute("href")');
        assert.equal(logo, '#top');
        await click('header .logo');
        assert.equal(await evaluate('location.pathname + location.hash'), '/' + slug + '/#top');
        assert(await evaluate(`(() => {
          const moreApps = document.querySelector(".bottom a");
          return moreApps.getAttribute("href") === "../index.html#more-apps" && moreApps.getClientRects().length > 0;
        })()`));
        assert.deepEqual([configs, submissions, widgetLoads], [0, 0, 0]);
        await click('#case input[value="1"]');
        await click('.check-answer');
        assert(await evaluate('document.activeElement.textContent.startsWith("Review the explanation.")'));
        await click('#case input[value="' + await evaluate('document.querySelector("#case").dataset.answer') + '"]');
        await click('.check-answer');
        assert(await evaluate('document.activeElement.textContent.startsWith("Correct.")'));
        await evaluate('document.querySelector(".beta input").value = "tester@example.test"');
        await click('.beta button');
        await until('document.querySelector(".beta-status").textContent.includes("try again")');
        assert(await evaluate('document.querySelector(".beta input").value === "tester@example.test"'));
        failWrite = false;
        await click('.beta button');
        await until('document.querySelector(".beta.joined")');
        assert(await evaluate('!document.querySelector(".beta input").value && allSafe && events.length === 0'));
        assert.deepEqual([configs, submissions, widgetLoads], [2, 2, 1]);
        await viewportOk();
        assert.deepEqual(errors, []);
        console.log(slug, width, 'OK');
      }
    }
  }
} finally {
  clearTimeout(limit);
  if (child.exitCode===null) { child.kill(); await once(child,'exit'); }
  rmSync(profile,{recursive:true,force:true,maxRetries:4});
}
