// Checks on the page's files that need no browser.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const www = path.join(__dirname, '../www'), read = f => fs.readFileSync(path.join(www, f), 'utf8');

test('no two animations share a name, because the later one silently wins', () => {
  const names = [...read('style.css').matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]);
  assert.ok(names.length > 5);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
test('offline play saves every file, and only files that exist', () => {
  const saved = [...read('sw.js').match(/FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1] === './' ? 'index.html' : m[1]);
  const all = fs.readdirSync(www, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => fs.statSync(path.join(www, f)).isFile());
  assert.deepEqual(saved.filter(f => !all.includes(f)), []);
  assert.deepEqual(all.filter(f => !saved.includes(f) && f !== 'sw.js' && !f.endsWith('.txt')), []);
});
