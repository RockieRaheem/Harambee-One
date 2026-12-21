import { expect, test } from '@playwright/test';

const schoolWallet = 'G' + 'A'.repeat(55);

const campaign = {
  public_code: 'UX-TEST',
  title: 'Support a learner to stay in school',
  public_summary: 'A verified school-fee need with consented public information.',
  need_category: 'school_fees',
  target_amount: '815000',
  verified_amount: '150000',
  pending_amount: '0',
  remaining_amount: '665000',
  currency: 'UGX',
  status: 'published',
  school: 'Demo Community School',
  privacy: 'The learner account remains private.',
  learner_name: null,
  learner_photo_url: null,
  media_alt_text: null,
  ai_review: null,
  attestations: [],
  payment_destinations: [{
    id: 'demo-stellar-destination',
    channel: 'stellar',
    label: 'Stellar Testnet',
    provider_name: 'Stellar',
    account_name: 'Demo Community School',
    account_reference: schoolWallet,
    instructions: 'Send test XLM with the exact text memo.',
  }],
};

for (const width of [390, 768, 1440]) {
  test(`donor wallet fits within a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/support/campaigns/UX-TEST', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(campaign) }),
    );
    await page.goto('/support/UX-TEST');
    await expect(page.getByRole('heading', { name: 'Donate with test XLM' })).toBeVisible();
    await expect(page.getByText(schoolWallet)).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth,
      checkout: document.querySelector('.stellar-checkout')?.getBoundingClientRect().right,
    }));
    expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(dimensions.checkout).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
}

test('manual wallet details stay readable on a phone', async ({ page }) => {
  const sender = 'G' + 'B'.repeat(55);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.route('**/api/support/campaigns/UX-TEST', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(campaign) }),
  );
  await page.route('**/api/support/campaigns/UX-TEST/stellar-intents', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        public_reference: 'HSP-UX-TEST',
        sender_address: sender,
        recipient_address: schoolWallet,
        amount_xlm: '1.0000000',
        memo: 'HSP-UX-TEST',
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        transaction_hash: null,
      }),
    }),
  );
  await page.goto('/support/UX-TEST');
  await page.getByRole('button', { name: 'Another wallet' }).click();
  await page.getByLabel('Your testnet wallet public G-address').fill(sender);
  await page.getByLabel('Donation amount (UGX equivalent)').fill('600000');
  await page.getByRole('button', { name: 'Get exact testnet payment details' }).click();
  await expect(page.getByText('HSP-UX-TEST', { exact: true })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    details: document.querySelector('.stellar-manual')?.getBoundingClientRect().right,
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.details).toBeLessThanOrEqual(dimensions.viewport + 1);
});
