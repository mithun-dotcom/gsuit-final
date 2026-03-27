const { parse } = require('csv-parse/sync');

function parseCSV(buffer) {
  const records = parse(buffer, { columns: true, skip_empty_lines: true, trim: true });
  if (records.length === 0) throw new Error('CSV is empty');

  const required = ['domain', 'username', 'password'];
  const missing = required.filter(r => !Object.keys(records[0]).includes(r));
  if (missing.length > 0) throw new Error(`CSV missing columns: ${missing.join(', ')}`);

  const domainMap = {};
  for (const row of records) {
    const domain = row.domain.toLowerCase().trim();
    if (!domainMap[domain]) domainMap[domain] = [];
    domainMap[domain].push({
      username: row.username.toLowerCase().trim(),
      firstName: row.firstName || row.firstname || row.username,
      lastName: row.lastName || row.lastname || domain.split('.')[0],
      password: row.password,
      email: `${row.username.toLowerCase().trim()}@${domain}`
    });
  }
  return domainMap;
}

module.exports = { parseCSV };
