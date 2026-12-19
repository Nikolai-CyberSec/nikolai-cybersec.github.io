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

const base = new URL('../dist/',import.meta.url);
const template = readFileSync(new URL('index.html',base),'utf8');
const privacy = readFileSync(new URL('privacy/index.html',base),'utf8');
const capture = process.argv.includes('--live-qa');
const artifacts = process.env.REVIEW_SCREENSHOTS;
const hasMetrics = template.includes('data-token=');
assert(!capture || hasMetrics, 'The local brand build has no public token.');
assert(!/posthog|<script/i.test(privacy));
assert(!/github\.io|internaltest|utm_email/.test(template + privacy));
assert(!/phc_/.test(readFileSync(new URL('../docs/security-lab-android/index.html',import.meta.url),'utf8')));
const app = apps.find(app => app.playOnly);
const storeApp = { ...app, stores:{ play:'https://play.google.com/store/apps/details?id=example.product' } };
assert.throws(()=>destination({stores:{play:'https://play.google.com/apps/internaltest/123'}}));
const published = renderAndroid(storeApp, {sample:()=>'',policy:()=>''}).html;
assert.equal(published.match(/data-destination="store"/g)?.length,2);
assert(!published.includes('mailto:') && !published.includes('Android beta'));
// Standalone publishing must never silently derive a personal URL.
const staging = mkdtempSync(join(tmpdir(),'android-brand-'));
const previousOrigin = process.env.ANDROID_ORIGIN;
try {
  const options = {release:true, sample:()=>'', policy:()=>''};
  process.env.ANDROID_ORIGIN = '';
  assert.throws(()=>exportBrand(staging,app,options),/ANDROID_ORIGIN/);
  assert.throws(()=>archiveBrand(staging,app,options),/ANDROID_ORIGIN/);
  process.env.ANDROID_ORIGIN = 'https://brand.test';
  exportBrand(staging,app,options);
  const output = name => readFileSync(join(staging,'dist',name),'utf8');
  assert(output('index.html').includes('rel="canonical" href="https://brand.test/"'));
  assert(output('sitemap.xml').includes('https://brand.test/privacy/'));
  assert(output('robots.txt').includes('https://brand.test/sitemap.xml'));
  assert(!/data-token|posthog/i.test(output('privacy/index.html')));
  // Both archives should contain exactly the fresh build, without stale or hidden files.
  const dir = join(staging,'dist');
  const expected = readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name).slice(dir.length+1)).sort();
  writeFileSync(join(dir,'media','stale.webp'),'stale');
  writeFileSync(join(dir,'.env.local'),'dummy');
  for (const release of [false,true]) {
    archiveBrand(staging,app,{...options,release});
    const archive = join(staging,'artifacts',release?'security-lab-release.zip':'security-lab-preview.zip');
    const unzip = (...args)=>execFileSync('unzip',args,{encoding:'utf8'});
    assert.deepEqual(unzip('-Z1',archive).trim().split('\n').sort(),expected);
    const html = unzip('-p',archive,'index.html');
    assert.equal(html.includes('rel="canonical" href="https://brand.test/"'),release);
    if (!release) {
      assert(!html.includes('data-token'));
      assert(unzip('-p',archive,'robots.txt').includes('Disallow: /'));
    }
  }
} finally {
  rmSync(staging,{ recursive:true,force:true });
  if (previousOrigin === undefined) delete process.env.ANDROID_ORIGIN;
  else process.env.ANDROID_ORIGIN = previousOrigin;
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
      // Fulfill only the local static files, without a web server.
      if (url.origin==='http://localhost' && /^\/(index\.html|media\/[\w-]+\.webp)$/.test(url.pathname)) {
        const mime=url.pathname.endsWith('webp')?'image/webp':'text/html; charset=utf-8';
        send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:mime}],
          body:readFileSync(new URL(url.pathname.slice(1),base)).toString('base64')});
      } else if (capture && url.href==='https://us.i.posthog.com/i/v0/e/') {
        send('Fetch.continueRequest',{requestId});
      } else {
        errors.push('Unexpected network request to '+url.origin);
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
const click = selector => evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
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
      const {event,properties}=JSON.parse(opts.body);
      if (url !== 'https://us.i.posthog.com/i/v0/e/' || opts.referrerPolicy !== 'no-referrer' ||
          opts.credentials !== 'omit' || properties.environment !== 'qa' ||
          JSON.stringify(properties).includes('discard-me') || properties.$process_person_profile!==false ||
          properties.$geoip_disable!==true || properties.utm_source!=='qa' ||
          Object.keys(properties).some(k=>!['$process_person_profile','$geoip_disable','product','surface','case_id',
            'environment','completed_count','placement','utm_source','utm_medium','utm_campaign'].includes(k))) {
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
    const height = width===320 ? 680 : width===390 ? 844 : width===1440 ? 900 : width===1024 ? 768 : 920;
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<768,deviceScaleFactor:1});
    await send('Emulation.setEmulatedMedia',{features:[
      {name:'prefers-color-scheme',value:[320,375,820,1024].includes(width)?'dark':'light'},
      {name:'prefers-reduced-motion',value:width<=820?'no-preference':'reduce'}]});
    const reverse = [360,820].includes(width);
    await send('Page.navigate',{url:'http://localhost/index.html?utm_source=qa&utm_medium=test&utm_campaign=qa&utm_content=discard-me&width='+width+(reverse?'#key':'')});
    for (let n=0;n<60 && !(await evaluate('document.documentElement?.dataset.ready==="true"'));n++) await wait(25);
    assert(await evaluate('document.documentElement.dataset.ready==="true"'));
    assert(await evaluate('!document.querySelector(".stats[data-moment]")'), 'Unexpected counter effect');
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
    assert(await evaluate('!document.querySelector(".finish").hidden && document.querySelector(".finish .primary").protocol==="mailto:"'));
    await viewportOk();
    if ([320,390,1440].includes(width)) await shot(width+'-finish');
    await click('.finish .primary');
    if (capture) {
      for(let i=0;i<100 && (await evaluate('results.length'))<6;i++) await wait(100);
      console.log('QA PostHog responses',await evaluate('results'));
      assert(await evaluate('results.length===6 && results.every(n=>n===200)'));
    }
    if (allowed) {
      const events = await evaluate('events');
      assert.equal(events.length,6);
      for (const k of ['review_visit','case_start:pdf','case_completed:pdf','case_start:key','case_completed:key','beta_click']) assert(events.includes(k),k);
      await click('#consent');
    }
    await click('#again');
    await click('[data-choice=approve]');
    assert.equal(await evaluate('events.length'),allowed?6:0);
    await click('.screens button:last-child');
    assert(await evaluate('document.querySelector(".device img:last-child").hidden===false'));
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
} finally {
  clearTimeout(limit);
  if (child.exitCode===null) { child.kill(); await once(child,'exit'); }
  rmSync(profile,{recursive:true,force:true,maxRetries:4});
}
