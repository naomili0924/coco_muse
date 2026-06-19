const state = { products: [], cart: new Map(), card: null, config: null };
const money = (m) => new Intl.NumberFormat('en-US', { style: 'currency', currency: m.currency }).format(m.amount / 100);

async function json(url, options) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed.');
  return body;
}

function render() {
  document.querySelector('#products').innerHTML = state.products.map((p) => `
    <article class="product"><span><strong>${escapeHtml(p.itemName)}</strong><br><small>${escapeHtml(p.variationName || '')}</small></span>
    <span>${money(p.price)} <button data-add="${p.id}">Add</button></span></article>`).join('') || 'No products are available.';
  document.querySelector('#cart').innerHTML = [...state.cart].map(([id, quantity]) => {
    const p = state.products.find((x) => x.id === id);
    return `<div class="cart-line"><span>${escapeHtml(p.itemName)} × ${quantity}</span><button data-remove="${id}" class="secondary">Remove</button></div>`;
  }).join('') || '<p>Your cart is empty.</p>';
}

function escapeHtml(value) {
  const div = document.createElement('div'); div.textContent = value; return div.innerHTML;
}

document.addEventListener('click', (event) => {
  const add = event.target.dataset.add;
  const remove = event.target.dataset.remove;
  if (add) state.cart.set(add, (state.cart.get(add) || 0) + 1);
  if (remove) state.cart.delete(remove);
  if (add || remove) render();
});

document.querySelector('#apply').addEventListener('click', async () => {
  const message = document.querySelector('#coupon-message');
  try {
    const result = await json('/api/coupons/validate', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ code:document.querySelector('#coupon').value }) });
    message.textContent = result.valid ? `${result.name}: ${money({ amount:result.amountCents, currency:result.currency })} off` : result.message;
  } catch (e) { message.textContent = e.message; }
});

document.querySelector('#pay').addEventListener('click', async () => {
  const button = document.querySelector('#pay'); const message = document.querySelector('#message');
  try {
    if (!state.cart.size) throw new Error('Add an item first.');
    button.disabled = true; message.textContent = 'Processing…';
    const token = await state.card.tokenize();
    if (token.status !== 'OK') throw new Error(token.errors?.[0]?.message || 'Card could not be verified.');
    const result = await json('/api/checkout', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
      sourceId:token.token, email:document.querySelector('#email').value, couponCode:document.querySelector('#coupon').value,
      items:[...state.cart].map(([catalogObjectId,quantity])=>({catalogObjectId,quantity}))
    }) });
    state.cart.clear(); render(); message.textContent = `Thank you! Order ${result.orderId} is confirmed.`;
  } catch (e) { message.textContent = e.message; } finally { button.disabled = false; }
});

async function start() {
  state.config = await json('/api/config');
  const sdk = state.config.environment === 'production' ? 'https://web.squarecdn.com/v1/square.js' : 'https://sandbox.web.squarecdn.com/v1/square.js';
  await new Promise((resolve, reject) => { const s=document.createElement('script'); s.src=sdk; s.onload=resolve; s.onerror=reject; document.head.append(s); });
  const payments = window.Square.payments(state.config.applicationId, state.config.locationId);
  state.card = await payments.card(); await state.card.attach('#card-container');
  state.products = (await json('/api/catalog')).items; render(); document.querySelector('#pay').disabled = false;
}
start().catch((e) => { document.querySelector('#message').textContent = e.message; });
