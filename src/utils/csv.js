// CSV with BOM so Excel opens Arabic text correctly.
// Cells that start with = + - @ are prefixed with ' so Excel never runs them as formulas (CSV injection).
function cell(c) {
  let s = String(c == null ? '' : c);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function toCSV(rows) {
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
module.exports = { toCSV };
