function setupBeta(load, { track = () => {}, setBusy = () => {} } = {}) {
  const forms = [...document.querySelectorAll('form.beta')];
  let submitting = false;
  for (const form of forms) {
    const status = form.querySelector('.beta-status');
    form.querySelector('button').disabled = false;
    form.addEventListener('submit', async event => {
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
      setBusy(true);
      status.textContent = 'Preparing your request…';
      track('beta_click', placement);
      try {
        const { join } = await load();
        await join(form, status);
        for (const other of forms) {
          other.reset();
          other.classList.add('joined');
          other.querySelector('.beta-fields').hidden = true;
          other.querySelector('.beta-status').textContent = 'Request received. We’ll email you if we can offer you a spot.';
        }
        track('beta_submitted', placement);
      } catch (error) {
        status.textContent = error.message === 'email' ? 'Check the email address and try again.'
          : ['verification', 'widget'].includes(error.message) ? 'Spam check failed. Please try again.'
          : 'We couldn’t confirm your request. Please try again.';
      } finally {
        submitting = false;
        setBusy(false);
        for (const other of forms) {
          other.querySelector('button').disabled = false;
          other.elements.email.readOnly = false;
        }
      }
    });
  }
}
