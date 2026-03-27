const axios = require('axios');
const store = require('./settingsStore');

const CF_BASE = 'https://api.cloudflare.com/client/v4';

function cfHeaders() {
  return {
    Authorization: `Bearer ${store.get('CLOUDFLARE_API_TOKEN')}`,
    'Content-Type': 'application/json'
  };
}

async function getZoneId(domain) {
  const res = await axios.get(`${CF_BASE}/zones`, {
    headers: cfHeaders(),
    params: { name: domain }
  });
  const zones = res.data.result;
  if (!zones || zones.length === 0) throw new Error(`Zone not found in Cloudflare for: ${domain}`);
  return zones[0].id;
}

async function addRecord(zoneId, record) {
  try {
    const res = await axios.post(`${CF_BASE}/zones/${zoneId}/dns_records`, record, { headers: cfHeaders() });
    return { success: true, record: res.data.result };
  } catch (err) {
    const msg = err.response?.data?.errors?.[0]?.message || err.message;
    if (msg.includes('already exists')) return { success: true, skipped: true };
    return { success: false, error: msg };
  }
}

async function setupGoogleWorkspaceDNS(domain) {
  const results = [];
  const zoneId = await getZoneId(domain);

  const mxRecords = [
    { priority: 1,  content: 'aspmx.l.google.com' },
    { priority: 5,  content: 'alt1.aspmx.l.google.com' },
    { priority: 5,  content: 'alt2.aspmx.l.google.com' },
    { priority: 10, content: 'alt3.aspmx.l.google.com' },
    { priority: 10, content: 'alt4.aspmx.l.google.com' },
  ];

  for (const mx of mxRecords) {
    const r = await addRecord(zoneId, { type: 'MX', name: domain, content: mx.content, priority: mx.priority, ttl: 3600 });
    results.push({ type: 'MX', target: mx.content, ...r });
  }

  results.push({ type: 'SPF', ...await addRecord(zoneId, {
    type: 'TXT', name: domain, content: 'v=spf1 include:_spf.google.com ~all', ttl: 3600
  })});

  results.push({ type: 'DMARC', ...await addRecord(zoneId, {
    type: 'TXT', name: `_dmarc.${domain}`,
    content: `v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}; fo=1`, ttl: 3600
  })});

  return { domain, zoneId, records: results, allSuccess: results.every(r => r.success) };
}

module.exports = { setupGoogleWorkspaceDNS };
