const axios = require('axios');
const store = require('./settingsStore');

const BASE = 'https://api.instantly.ai/api/v2';

function headers() {
  return {
    Authorization: `Bearer ${store.get('INSTANTLY_API_KEY')}`,
    'Content-Type': 'application/json'
  };
}

async function addAccountToInstantly(account) {
  try {
    const res = await axios.post(`${BASE}/accounts`, {
      email: account.email,
      first_name: account.firstName || '',
      last_name: account.lastName || '',
      provider: 'google',
      daily_limit: 40,
      warmup_enabled: true,
      warmup_limit: 20,
      warmup_reply_rate: 30
    }, { headers: headers() });
    return { success: true, data: res.data, email: account.email };
  } catch (err) {
    const msg = err.response?.data?.message || err.response?.data?.error || err.message;
    return { success: false, error: msg, email: account.email };
  }
}

async function uploadAccountsToInstantly(accounts) {
  const results = [];
  for (const account of accounts) {
    results.push(await addAccountToInstantly(account));
    await new Promise(r => setTimeout(r, 500));
  }
  return results;
}

async function listInstantlyAccounts() {
  try {
    const res = await axios.get(`${BASE}/accounts`, { headers: headers(), params: { limit: 100, skip: 0 } });
    return { success: true, accounts: res.data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = { uploadAccountsToInstantly, addAccountToInstantly, listInstantlyAccounts };
