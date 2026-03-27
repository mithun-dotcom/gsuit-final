const express = require('express');
const router = express.Router();
const { uploadAccountsToInstantly, listInstantlyAccounts } = require('./serviceInstantly');

router.post('/instantly/upload', async (req, res) => {
  const { accounts } = req.body;
  if (!accounts || !Array.isArray(accounts) || accounts.length === 0) {
    return res.status(400).json({ error: 'No accounts provided' });
  }
  try {
    const results = await uploadAccountsToInstantly(accounts);
    res.json({ total: results.length, succeeded: results.filter(r => r.success).length, failed: results.filter(r => !r.success).length, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/instantly/accounts', async (req, res) => {
  res.json(await listInstantlyAccounts());
});

module.exports = router;
