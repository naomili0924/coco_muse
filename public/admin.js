let generatedCodes = [];

const form = document.querySelector('#coupon-form');
const message = document.querySelector('#admin-message');
const result = document.querySelector('#result');
const generateButton = document.querySelector('#generate');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = 'Generating…';
  result.hidden = true;
  generateButton.disabled = true;

  try {
    const amountCents = Math.round(Number(document.querySelector('#amount').value) * 100);
    const response = await fetch('/api/admin/coupons/generate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${document.querySelector('#admin-key').value}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        count: Number(document.querySelector('#count').value),
        prefix: document.querySelector('#prefix').value,
        name: document.querySelector('#name').value,
        amountCents,
        maxRedemptions: Number(document.querySelector('#uses').value)
      })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || (response.status === 401 ? 'The admin key is incorrect.' : 'Coupons could not be generated.'));

    generatedCodes = body.codes;
    message.textContent = `${generatedCodes.length} coupons generated successfully.`;
    result.hidden = false;
  } catch (error) {
    message.textContent = error.message;
  } finally {
    generateButton.disabled = false;
  }
});

document.querySelector('#download').addEventListener('click', () => {
  if (!generatedCodes.length) return;
  const campaign = document.querySelector('#name').value;
  const amount = Number(document.querySelector('#amount').value).toFixed(2);
  const uses = document.querySelector('#uses').value;
  const escapeCsv = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = [
    ['code', 'campaign', 'discount_usd', 'uses'],
    ...generatedCodes.map((code) => [code, campaign, amount, uses])
  ];
  const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `coco-muse-coupons-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
});
