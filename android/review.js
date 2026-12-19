(() => {
  const byId = id => document.getElementById(id);
  const cases = [byId('pdf'), byId('key')];
  const switcher = byId('switch');
  const choices = document.querySelector('.choices');
  const follow = document.querySelector('.follow');
  const finish = document.querySelector('.finish');
  const completed = new Set();
  let current = byId(location.hash === '#key' ? 'key' : 'pdf');

  // A fresh, opt-in visit. Keep the quiz independent of analytics and network failures.
  const measurement = byId('measurement');
  const consent = byId('consent');
  let visit;
  const sent = new Set();
  function track(event, item, placement) {
    if (!visit) return;
    const tag = event + (item?.id || '');
    if (sent.has(tag)) return;
    sent.add(tag);
    const fields = {
      $process_person_profile: false, $geoip_disable: true,
      product: 'security_lab_android', surface: 'web_review',
      environment: ['localhost', '127.0.0.1'].includes(location.hostname) ? 'qa' : 'production',
    };
    if (placement) fields.placement = placement;
    if (item) fields.case_id = item.id;
    fields.completed_count = completed.size;
    const tags = new URLSearchParams(location.search);
    const allowed = {
      utm_source: ['youtube','instagram','tiktok','reddit','google','threads','x','bluesky','qa'],
      utm_medium: ['organic_social','organic','shorts','reels','profile','social','video','test'],
      utm_campaign: ['security-lab-first-wave','android-review','qa'],
      utm_content: ['hook-a','hook-b','profile','short-a','short-b','qa'],
    };
    for (const [key, values] of Object.entries(allowed)) {
      if (values.includes(tags.get(key))) fields[key] = tags.get(key);
    }
    const body = JSON.stringify({ api_key: measurement.dataset.token, event, distinct_id: visit,
      properties: fields, timestamp: new Date().toISOString() });
    fetch(measurement.dataset.host + '/i/v0/e/', {
      method: 'POST', body, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {});
  }

  function show(item, focus = true) {
    current = item;
    for (const entry of cases) {
      entry.hidden = entry !== item;
      const explanation = entry.querySelector('.answer');
      explanation.hidden = !completed.has(entry);
      explanation.open = !explanation.hidden;
      explanation.querySelector('summary').hidden = true;
    }
    const done = completed.has(item);
    byId('progress').textContent = done ? completed.size + ' of 2 complete' : 'Review ' + (completed.size + 1) + ' of 2';
    switcher.hidden = completed.size > 0;
    switcher.firstChild.textContent = item.id === 'pdf' ? 'Case from the video ' : 'Try the PDF review ';
    choices.hidden = done;
    follow.hidden = !done || completed.size === 2;
    finish.hidden = completed.size !== 2;
    if (focus) {
      item.querySelector('.case-title').focus({ preventScroll:true });
      const card = byId('review');
      if (card.getBoundingClientRect().top < 0 || card.getBoundingClientRect().bottom > innerHeight) {
        card.scrollIntoView({ block: 'start' });
      }
    }
    track('case_start', item);
  }

  function choose(button) {
    if (completed.has(current)) return;
    completed.add(current);
    const answer = current.querySelector('.answer');
    const title = answer.querySelector('.verdict');
    const correct = button.dataset.choice === current.dataset.answer;
    title.textContent = (correct ? 'Correct. ' : 'Reconsider. ') + title.dataset.label;
    answer.classList.toggle('correct', correct);
    show(current, false);
    title.focus({ preventScroll: true });
    const card = byId('review');
    const top = title.getBoundingClientRect().top;
    if (card.getBoundingClientRect().bottom > innerHeight || top < 0) {
      // Keep code and feedback together whenever they fit the viewport.
      card.scrollIntoView({ block:'end' });
      if (title.getBoundingClientRect().top < 0) title.scrollIntoView({ block:'start' });
    }
    track('case_completed', current);
  }

  for (const heading of document.querySelectorAll('.answer .verdict')) heading.dataset.label = heading.textContent;
  for (const button of choices.children) button.addEventListener('click', () => choose(button));
  switcher.onclick = byId('next').onclick = () => show(cases.find(item => item !== current));
  byId('again').onclick = () => { completed.clear(); show(cases[0]); };
  document.querySelector('.review-head').hidden = false;
  show(current, false);
  document.documentElement.dataset.ready = 'true';
  const screens = document.querySelector('.screens');
  const shots = document.querySelectorAll('.device img');
  [...screens.children].forEach((button, index) => {
    button.onclick = () => shots.forEach((image, i) => {
      if (index === i && !image.hasAttribute('src')) image.src = image.dataset.src;
      image.hidden = index !== i;
      screens.children[i].setAttribute('aria-pressed', String(!image.hidden));
    });
  });
  screens.hidden = false;

  const forms = [...document.querySelectorAll('form.beta')];
  let submitting = false;
  for (const form of forms) {
    const status = form.querySelector('.beta-status');
    form.querySelector('button').disabled = false;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submitting || form.classList.contains('joined')) return;
      if (location.protocol === 'file:') {
        status.textContent = 'Local preview only. Your address was not sent.';
        return;
      }
      submitting = true;
      const placement = form.dataset.placement;
      for (const other of forms) {
        other.querySelector('button').disabled = true;
        other.elements.email.readOnly = true;
        other.querySelector('.beta-status').textContent = '';
      }
      byId('again').disabled = true;
      status.textContent = 'Preparing your request…';
      track('beta_click', null, placement);
      try {
        const { join } = await import('./assets/beta.js');
        await join(form, status);
        for (const other of forms) {
          other.reset();
          other.classList.add('joined');
          other.querySelector('.beta-fields').hidden = true;
          other.querySelector('.beta-status').textContent = 'You’re on the list. We’ll email you when testing opens.';
        }
        track('beta_submitted', null, placement);
      } catch (error) {
        status.textContent = error.message === 'email' ? 'Check the email address and try again.'
          : ['verification', 'widget'].includes(error.message) ? 'Spam check failed. Please try again.'
          : 'We couldn’t confirm your request. Please try again.';
      } finally {
        submitting = false;
        byId('again').disabled = false;
        for (const other of forms) {
          other.querySelector('button').disabled = false;
          other.elements.email.readOnly = false;
        }
      }
    };
  }

  const openSection = () => {
    const section = byId(location.hash.slice(1));
    if (section instanceof HTMLDetailsElement) section.open = true;
  };
  openSection();
  addEventListener('hashchange', openSection);
  document.querySelectorAll('a[href="#modules"], a[href="#privacy"]').forEach(link => {
    link.onclick = () => { byId(link.hash.slice(1)).open = true; };
  });

  if (measurement && isSecureContext && location.protocol !== 'file:' && crypto.randomUUID &&
      navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl && window.fetch) {
    measurement.hidden = false;
    consent.checked = false;
    consent.onchange = () => {
      visit = consent.checked ? crypto.randomUUID() : null;
      sent.clear();
      if (visit) {
        track('review_visit');
        if (!completed.has(current)) track('case_start', current);
      }
    };
    for (const link of document.querySelectorAll('[data-destination]')) {
      link.addEventListener('click', () => track(link.dataset.destination + '_click', null, finish.contains(link) ? 'after_reviews' : 'footer'));
    }
  }
})();
