// Settings are loaded from env vars at startup
// but can be overwritten via the /api/settings endpoint from the frontend dashboard
// Keys are kept in memory — on Render free tier this is fine (single instance)

const settings = {
  CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN || '',
  GOOGLE_SERVICE_ACCOUNT_JSON: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',
  GOOGLE_ADMIN_EMAIL: process.env.GOOGLE_ADMIN_EMAIL || '',
  INSTANTLY_API_KEY: process.env.INSTANTLY_API_KEY || '',
};

function get(key) {
  return settings[key] || '';
}

function getAll() {
  // Return all keys but mask secret values for display
  return {
    CLOUDFLARE_API_TOKEN: settings.CLOUDFLARE_API_TOKEN ? '••••••' + settings.CLOUDFLARE_API_TOKEN.slice(-4) : '',
    GOOGLE_SERVICE_ACCOUNT_JSON: settings.GOOGLE_SERVICE_ACCOUNT_JSON ? '[set]' : '',
    GOOGLE_ADMIN_EMAIL: settings.GOOGLE_ADMIN_EMAIL || '',
    INSTANTLY_API_KEY: settings.INSTANTLY_API_KEY ? '••••••' + settings.INSTANTLY_API_KEY.slice(-4) : '',
  };
}

function set(key, value) {
  if (!(key in settings)) throw new Error(`Unknown setting: ${key}`);
  settings[key] = value;
}

function setMany(obj) {
  for (const [key, value] of Object.entries(obj)) {
    if (key in settings && value) settings[key] = value;
  }
}

function isConfigured() {
  return !!(
    settings.CLOUDFLARE_API_TOKEN &&
    settings.GOOGLE_SERVICE_ACCOUNT_JSON &&
    settings.GOOGLE_ADMIN_EMAIL &&
    settings.INSTANTLY_API_KEY
  );
}

module.exports = { get, getAll, set, setMany, isConfigured };
