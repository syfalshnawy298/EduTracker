/**
 * Sends WhatsApp messages to parents.
 *   mode "cloud": real send through Meta WhatsApp Cloud API
 *   mode "mock" : only logs (default - safe for development and for the demo)
 *   mode "off"  : server never sends; staff can still use the wa.me links
 * send() NEVER throws: it always returns { status: 'sent'|'failed'|'mock'|'disabled', providerId?, error? }.
 * Messages go through a small queue (one at a time with a gap) so we never hit WhatsApp rate limits.
 */
const cfg = require('../config');
const { toWhatsAppNumber } = require('../utils/phone');
const { createSender } = require('./whatsappSenders');

const wa = cfg.whatsapp;

// Click-to-chat link (what the frontend's WhatsApp buttons use). Opens WhatsApp with the text ready.
function link(phone, text) {
  return 'https://wa.me/' + toWhatsAppNumber(phone) + '?text=' + encodeURIComponent(text);
}

// Dependency Injection: the service receives its sender, so a test can pass a fake one
function createSendFunction(sender) {
  return (phone, text) => sender.send(toWhatsAppNumber(phone), text);
}
const send = createSendFunction(createSender(wa.mode));

// Tiny in-process queue. For a bigger system replace it with a real job queue (BullMQ, RabbitMQ...).
let chain = Promise.resolve();
function enqueue(job) {
  chain = chain
    .then(job)
    .catch((e) => console.error('[whatsapp] job failed:', e.message))
    .then(() => new Promise((r) => setTimeout(r, wa.gapMs)));
  return chain;
}
const idle = () => chain; // lets tests wait until all queued messages are processed

module.exports = { link, send, enqueue, idle, createSendFunction };
