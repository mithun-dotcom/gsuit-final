const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const store = require('./settingsStore');
const { parseCSV } = require('./csvParser');
const { createJob, getJob, updateDomainStatus, addAccount, completeJob, addError, addSSEListener, removeSSEListener } = require('./jobStore');
const { setupGoogleWorkspaceDNS } = require('./serviceCloudflare');
const { createUsersForDomain } = require('./serviceGoogle');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.post('/run', upload.single('csv'), async (req, res) => {
  if (!store.isConfigured()) {
    return res.status(400).json({ error: 'API keys not configured. Go to Settings and add your keys first.' });
  }
  if (!req.file) return res.status(400).json({ error: 'No CSV file uploaded' });

  let domainMap;
  try {
    domainMap = parseCSV(req.file.buffer);
  } catch (err) {
    return res.status(400).json({ error: `CSV error: ${err.message}` });
  }

  const jobId = uuidv4();
  createJob(jobId);
  res.json({ jobId, domains: Object.keys(domainMap), totalUsers: Object.values(domainMap).flat().length });

  runPipeline(jobId, domainMap).catch(err => {
    addError(jobId, err.message);
    completeJob(jobId, 'failed');
  });
});

router.get('/progress/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'init', job: { ...job, listeners: undefined } })}\n\n`);
  addSSEListener(req.params.jobId, res);
  req.on('close', () => removeSSEListener(req.params.jobId, res));
});

router.get('/results/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ jobId: job.id, status: job.status, startedAt: job.startedAt, completedAt: job.completedAt, domains: job.domains, accounts: job.accounts, errors: job.errors });
});

async function runPipeline(jobId, domainMap) {
  for (const [domain, users] of Object.entries(domainMap)) {
    updateDomainStatus(jobId, domain, { status: 'dns_setup', message: 'Setting up DNS records...' });
    try {
      const dnsResult = await setupGoogleWorkspaceDNS(domain);
      updateDomainStatus(jobId, domain, {
        status: dnsResult.allSuccess ? 'dns_done' : 'dns_partial',
        dns: dnsResult.records,
        message: dnsResult.allSuccess ? 'DNS records created' : 'DNS partially set — check records'
      });
    } catch (err) {
      updateDomainStatus(jobId, domain, { status: 'dns_error', message: `DNS error: ${err.message}` });
      addError(jobId, `DNS failed for ${domain}: ${err.message}`);
      continue;
    }

    updateDomainStatus(jobId, domain, { status: 'creating_users', message: `Creating ${users.length} user(s)...` });
    try {
      const userResults = await createUsersForDomain(domain, users);
      const created = userResults.filter(u => u.createResult?.success);
      const failed  = userResults.filter(u => !u.createResult?.success);

      for (const ur of created) {
        const user = users.find(u => `${u.username}@${domain}` === ur.email);
        addAccount(jobId, { email: ur.email, firstName: user?.firstName || '', lastName: user?.lastName || '', domain, imapEnabled: ur.imapResult?.success || false });
      }

      updateDomainStatus(jobId, domain, {
        status: failed.length === 0 ? 'done' : 'partial',
        message: `${created.length}/${users.length} users created`,
        users: userResults.map(u => ({ email: u.email, success: u.createResult?.success, skipped: u.createResult?.skipped, imapEnabled: u.imapResult?.success, error: u.createResult?.error }))
      });

      for (const f of failed) addError(jobId, `User failed for ${f.email}: ${f.createResult?.error}`);
    } catch (err) {
      updateDomainStatus(jobId, domain, { status: 'user_error', message: `User error: ${err.message}` });
      addError(jobId, `Users failed for ${domain}: ${err.message}`);
    }
  }
  completeJob(jobId, 'completed');
}

module.exports = router;
