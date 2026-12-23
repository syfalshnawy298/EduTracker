// Strategy pattern (Open/Closed): every sending mode is its own object with the same send(to, text).
// A new mode = a new object here. The service that uses it does not change.
const cfg = require('../config');
const { maskPhone } = require('../utils/phone');

const wa = cfg.whatsapp;
const TIMEOUT_MS = 10000;

const offSender = {
  async send() { return { status: 'disabled' }; }
};

const mockSender = {
  async send(to, text) {
    if (!cfg.isTest) console.log('[whatsapp:mock] to ' + maskPhone(to) + ': ' + text);
    return { status: 'mock' };
  }
};

async function sendCloud(to, text) {
  const url = 'https://graph.facebook.com/' + wa.apiVersion + '/' + wa.phoneNumberId + '/messages';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + wa.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'text', text: { preview_url: false, body: text } }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { status: 'failed', error: (data && data.error && data.error.message) || ('HTTP ' + res.status) };
    return { status: 'sent', providerId: data && data.messages && data.messages[0] && data.messages[0].id };
  } catch (e) {
    return { status: 'failed', error: e.name === 'AbortError' ? 'Timeout' : e.message };
  } finally {
    clearTimeout(timer);
  }
}

const cloudSender = { send: sendCloud };

const senders = { off: offSender, mock: mockSender, cloud: cloudSender };

// Factory: same choice as before ('off', 'mock', anything else = cloud)
const createSender = (mode) => senders[mode] || cloudSender;

module.exports = { createSender };
