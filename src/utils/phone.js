// Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> 0-9
function normalizeDigits(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
}
const isEgyptMobile = (s) => /^01\d{9}$/.test(s);

// 01012345678 -> 201012345678 (the format WhatsApp wants: country code, no + or spaces)
function toWhatsAppNumber(phone) {
  let p = String(phone).replace(/\D/g, '');
  if (p.charAt(0) === '0') p = '20' + p.slice(1);
  return p;
}
const maskPhone = (p) => String(p).replace(/\d(?=\d{3})/g, '*');

module.exports = { normalizeDigits, isEgyptMobile, toWhatsAppNumber, maskPhone };
