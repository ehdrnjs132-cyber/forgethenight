// Adds entries to src/i18n/en.json (kept sorted): node tools/i18n/add.cjs entries.json
const fs = require('fs');
const en = JSON.parse(fs.readFileSync('src/i18n/en.json', 'utf8'));
Object.assign(en, JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const sorted = Object.fromEntries(Object.entries(en).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
fs.writeFileSync('src/i18n/en.json', JSON.stringify(sorted, null, 1) + '\n');
console.log('entries', Object.keys(sorted).length);
