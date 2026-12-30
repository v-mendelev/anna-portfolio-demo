/** The consent checkbox for the future feedback form, on its lab page. */
import { expect, test } from './fixtures';

const ERROR = 'Чтобы отправить форму, отметьте согласие на обработку персональных данных.';

test.describe('personal data consent', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('lab/data-consent/');
  });

  test('starts empty, also after a reload and with nothing stored', async ({ page }) => {
    const box = page.getByRole('checkbox');
    await expect(box).toHaveCount(1);
    await expect(box).not.toBeChecked();
    await box.check();
    await page.reload();
    await expect(box).not.toBeChecked();
    expect(await page.evaluate(() => localStorage.length + document.cookie.length)).toBe(0);
  });

  test('has a name of its own, a description and two separate documents', async ({ page }) => {
    const box = page.getByRole('checkbox', {
      name: 'Даю согласие на обработку персональных данных.',
      exact: true,
    });
    await expect(box).toHaveAccessibleDescription(/Политика обработки персональных данных/);
    const links = page.locator('[data-data-consent] a');
    await expect(links).toHaveCount(2);
    const hrefs = await links.evaluateAll((els) =>
      els.map((a) => (a as HTMLAnchorElement).pathname),
    );
    expect(hrefs[0]).toMatch(/\/lab\/consent-text\/$/);
    expect(hrefs[1]).toMatch(/\/privacy-policy\/$/);
    for (const link of await links.all()) await expect(link).toHaveAttribute('target', '_blank');
    // One purpose per checkbox.
    await expect(page.locator('[data-data-consent]')).not.toContainText(/оферт|cookie|аналитик/i);
  });

  test('the form is stopped without the tick, says why, and goes on with it', async ({ page }) => {
    const box = page.getByRole('checkbox');
    const alert = page.getByRole('alert');
    const out = page.locator('[data-lab-output]');
    const send = page.getByRole('button', { name: 'Отправить' });
    await page.getByLabel('Поле').fill('x');
    await expect(alert).toBeEmpty();
    await send.click();
    await expect(alert).toHaveText(ERROR);
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(box).toBeFocused();
    await expect(out).toBeEmpty();
    await box.check();
    await expect(alert).toBeEmpty();
    await expect(box).not.toHaveAttribute('aria-invalid');
    await send.click();
    await expect(out).toHaveText('submitted, consent: true');
  });

  test('an earlier empty field keeps the focus; novalidate does not get around it', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Отправить' }).click();
    await expect(page.getByRole('alert')).toHaveText(ERROR);
    await expect(page.getByLabel('Поле')).toBeFocused();
    await page.locator('form').evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await page.getByRole('button', { name: 'Отправить' }).click();
    await expect(page.getByRole('checkbox')).toBeFocused();
    await expect(page.locator('[data-lab-output]')).toBeEmpty();
  });

  test('a page brought back by the Back button starts empty again', async ({ page }) => {
    const box = page.getByRole('checkbox');
    await box.check();
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(box).not.toBeChecked();
  });

  test('a reset empties the tick and the error', async ({ page }) => {
    const box = page.getByRole('checkbox');
    const reset = page.getByRole('button', { name: 'Сбросить' });
    await box.check();
    await reset.click();
    await expect(box).not.toBeChecked();
    await page.getByRole('button', { name: 'Отправить' }).click();
    await expect(page.getByRole('alert')).toHaveText(ERROR);
    await reset.click();
    await expect(page.getByRole('alert')).toBeEmpty();
    await expect(box).not.toHaveAttribute('aria-invalid');
  });

  test('works from the keyboard and by its label, at a comfortable size', async ({ page }) => {
    const box = page.getByRole('checkbox');
    await box.focus();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
    await page.getByText('Даю согласие на обработку персональных данных.').click();
    await expect(box).not.toBeChecked();
    const size = await box.boundingBox();
    expect(Math.min(size?.width ?? 0, size?.height ?? 0)).toBeGreaterThanOrEqual(24);
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over).toBeLessThanOrEqual(0);
    }
  });
});
