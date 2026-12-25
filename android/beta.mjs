import { readFileSync } from 'node:fs';
import { betaActions } from '../content/beta-products.mjs';

export const betaControls = readFileSync(new URL('./beta-controls.js', import.meta.url), 'utf8').trim();

export function betaForm(product, name, placement) {
  return `<form class="beta" data-placement="${placement}" data-product="${product}" data-action="${betaActions[product]}" action="/api/beta" method="post" aria-label="Join the beta for ${name}">
      <div class="beta-fields">
        <label for="email-${placement}">Email address</label>
        <div class="beta-row">
          <input id="email-${placement}" type="email" name="email" autocomplete="email" inputmode="email"
            autocapitalize="none" spellcheck="false" required maxlength="254" placeholder="you@example.com" aria-describedby="info-${placement}">
          <button type="submit" class="primary" disabled>Join the beta <span aria-hidden="true">→</span></button>
        </div>
        <div class="challenge"></div>
        <div class="fine" id="info-${placement}">Request an invitation. We’ll email you if we can offer you a spot. <a href="#privacy">Privacy</a></div>
        <noscript>Enable JavaScript to request an invitation.</noscript>
      </div>
      <div class="beta-status" role="status" aria-live="polite" aria-atomic="true"></div>
    </form>`;
}
