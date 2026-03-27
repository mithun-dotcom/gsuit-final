const express = require('express');
const router = express.Router();
const store = require('./settingsStore');

// Simple password middleware
// Only one env var needed in Render: SETTINGS_PASSWORD
function requirePassword(req, res, next) {
  const password = process.env.SETTINGS_PASSWORD;
  if (!password) return next(); // if no password set, open (dev mode)
  const provided = req.headers['x-settings-password'] || req.body?.password;
  if (provided !== password) {
    return res.status(401).json({ error: 'Invalid password' });
  }
  next();
}

// GET /api/settings — returns masked values + configured status
router.get('/', requirePassword, (req, res) => {
  res.json({
    settings: store.getAll(),
    configured: store.isConfigured()
  });
});

// POST /api/settings — save all settings at once
router.post('/', requirePassword, (req, res) => {
  const { CLOUDFLARE_API_TOKEN, GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_ADMIN_EMAIL, INSTANTLY_API_KEY } = req.body;

  // Validate Google JSON if provided
  if (GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = JSON.parse(GOOGLE_SERVICE_ACCOUNT_JSON);
      if (!parsed.client_email || !parsed.private_key) {
        return res.status(400).json({ error: 'Google Service Account JSON missing client_email or private_key' });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Google Service Account JSON is not valid JSON' });
    }
  }

  store.setMany({ CLOUDFLARE_API_TOKEN, GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_ADMIN_EMAIL, INSTANTLY_API_KEY });

  res.json({ success: true, settings: store.getAll(), configured: store.isConfigured() });
});

// GET /api/settings/status — quick check if configured (no password needed, used by dashboard)
router.get('/status', (req, res) => {
  res.json({ configured: store.isConfigured() });
});

module.exports = router;
