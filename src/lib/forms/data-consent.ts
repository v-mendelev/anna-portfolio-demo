/**
 * Behaviour of components/forms/DataConsent.astro: the form is not submitted
 * without the tick, the reason is said next to it, and a reset empties both.
 * Stores and sends nothing: the form passes `isDataConsentGiven()` on as
 * `LeadInput.consent`, and the backend records the fact, time and text version.
 */
export const DATA_CONSENT_ERROR =
  'Чтобы отправить форму, отметьте согласие на обработку персональных данных.';

const boxIn = (root: ParentNode): HTMLInputElement | null =>
  root.querySelector<HTMLInputElement>('[data-data-consent] input[type="checkbox"]');

/** False also when the form has no consent checkbox at all. */
export function isDataConsentGiven(form: HTMLFormElement): boolean {
  return boxIn(form)?.checked ?? false;
}

/** `:invalid` alone would also find a <fieldset> around the fields. */
const firstInvalid = (form: HTMLFormElement): Element | undefined =>
  [...form.elements].find((el) => el.tagName !== 'FIELDSET' && el.matches(':invalid'));

export function initDataConsent(root: ParentNode = document): void {
  for (const block of root.querySelectorAll<HTMLElement>('[data-data-consent]')) {
    const box = block.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const error = block.querySelector<HTMLElement>('[data-data-consent-error]');
    const form = box?.form;
    if (!box || !error || !form) continue;

    const show = (message: string): void => {
      error.textContent = message;
      if (message) box.setAttribute('aria-invalid', 'true');
      else box.removeAttribute('aria-invalid');
    };

    // The browser's own check of `required`: our words instead of its bubble.
    box.addEventListener('invalid', (event) => {
      event.preventDefault();
      show(DATA_CONSENT_ERROR);
      // An earlier field with an error keeps the focus.
      if (firstInvalid(form) === box) box.focus();
    });
    // Capture: before the form's own handler, also when it is `novalidate`.
    form.addEventListener(
      'submit',
      (event) => {
        if (box.checked) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        show(DATA_CONSENT_ERROR);
        box.focus();
      },
      true,
    );
    box.addEventListener('change', () => {
      if (box.checked) show('');
    });
    form.addEventListener('reset', () => show(''));
    // Back button: the browser may bring the page back with the tick still set.
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) box.checked = false;
    });
  }
}
