// Imported only on a valid signup attempt. No contact data in URLs or analytics.
const endpoint = '/api/beta';
const timeout = () => AbortSignal.timeout(12000);

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    const timer = setTimeout(failed, 12000);
    function failed() {
      clearTimeout(timer);
      script.remove();
      reject(new Error('widget'));
    }
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else failed();
    };
    document.head.append(script);
  });
}

async function challenge(container, sitekey, action) {
  const widget = await loadTurnstile();
  let widgetId, timer;
  try {
    return await new Promise((resolve, reject) => {
      const failed = () => reject(new Error('verification'));
      timer = setTimeout(failed, 120000);
      widgetId = widget.render(container, {
        sitekey, action, appearance: 'interaction-only',
        size: container.clientWidth < 310 ? 'compact' : 'flexible',
        callback: resolve, 'error-callback': failed, 'expired-callback': failed,
        'timeout-callback': failed, retry: 'never',
      });
    });
  } finally {
    clearTimeout(timer);
    if (widgetId != null) widget.remove(widgetId);
    container.replaceChildren();
  }
}

export async function join(form, status) {
  const options = { credentials: 'omit', referrerPolicy: 'origin', redirect: 'error' };
  const response = await fetch(endpoint, { ...options, signal: timeout() });
  if (!response.ok) throw new Error('unavailable');
  const { sitekey } = await response.json();
  if (!sitekey) throw new Error('unavailable');
  status.textContent = 'Checking for spam…';
  const token = await challenge(form.querySelector('.challenge'), sitekey, form.dataset.action);
  status.textContent = 'Saving your request…';
  const result = await fetch(endpoint, {
    ...options, method: 'POST', signal: timeout(),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.elements.email.value.trim(), token, product: form.dataset.product }),
  });
  if (result.status === 400 && (await result.json()).error === 'email') throw new Error('email');
  if (result.status === 403) throw new Error('verification');
  if (!result.ok || (await result.json()).accepted !== true) throw new Error('unavailable');
}
