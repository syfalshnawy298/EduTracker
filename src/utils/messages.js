// Texts that go to the parent on WhatsApp. Switch language with MESSAGE_LANG=en|ar in .env
const cfg = require('../config');

const T = {
  en: {
    absent: (s, g, d) => 'Hello, parent of student ' + s.name + '. We inform you that the student was absent from the ' + g.subject + ' on ' + d + '.',
    fee: (s, g, m) => 'Hello, reminder about the fees for month ' + m + ' for subject ' + g.subject + ' for student ' + s.name + ' (' + g.price + ' EGP).',
    grade: (s, g, e, score, pct) => 'Hello, parent of ' + s.name + ': the student scored ' + score + '/' + e.max + ' (' + pct + '%) in ' + g.subject + ' - ' + e.type + '.',
    generic: (s, text) => 'Hello, parent of ' + s.name + ': ' + text,
    greet: (s) => 'Hello, parent of ' + s.name + ','
  },
  ar: {
    absent: (s, g, d) => 'السلام عليكم، ولي أمر الطالب/ة ' + s.name + '. نحيطكم علمًا بأن الطالب/ة تغيّب عن حصة ' + g.subject + ' بتاريخ ' + d + '.',
    fee: (s, g, m) => 'السلام عليكم، تذكير بمصروفات شهر ' + m + ' لمادة ' + g.subject + ' للطالب/ة ' + s.name + ' (' + g.price + ' جنيه).',
    grade: (s, g, e, score, pct) => 'السلام عليكم، ولي أمر الطالب/ة ' + s.name + ': حصل/ت الطالب/ة على ' + score + ' من ' + e.max + ' (' + pct + '%) في مادة ' + g.subject + '.',
    generic: (s, text) => 'السلام عليكم، ولي أمر الطالب/ة ' + s.name + ': ' + text,
    greet: (s) => 'السلام عليكم، ولي أمر الطالب/ة ' + s.name + '،'
  }
};
module.exports = T[cfg.messageLang];
