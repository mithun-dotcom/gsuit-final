const jobs = {};

function createJob(id) {
  jobs[id] = { id, status: 'running', startedAt: new Date().toISOString(), completedAt: null, domains: {}, accounts: [], errors: [], listeners: [] };
  return jobs[id];
}

function getJob(id) { return jobs[id] || null; }

function updateDomainStatus(jobId, domain, update) {
  if (!jobs[jobId]) return;
  if (!jobs[jobId].domains[domain]) jobs[jobId].domains[domain] = {};
  Object.assign(jobs[jobId].domains[domain], update);
  broadcast(jobId, { type: 'domain_update', domain, ...update });
}

function addAccount(jobId, account) {
  if (!jobs[jobId]) return;
  jobs[jobId].accounts.push(account);
  broadcast(jobId, { type: 'account_created', account });
}

function completeJob(jobId, status = 'completed') {
  if (!jobs[jobId]) return;
  jobs[jobId].status = status;
  jobs[jobId].completedAt = new Date().toISOString();
  broadcast(jobId, { type: 'job_complete', status, jobId });
  jobs[jobId].listeners.forEach(res => { try { res.end(); } catch(e){} });
  jobs[jobId].listeners = [];
}

function addError(jobId, error) {
  if (!jobs[jobId]) return;
  jobs[jobId].errors.push(error);
  broadcast(jobId, { type: 'error', error });
}

function addSSEListener(jobId, res) {
  if (!jobs[jobId]) return false;
  jobs[jobId].listeners.push(res);
  return true;
}

function removeSSEListener(jobId, res) {
  if (!jobs[jobId]) return;
  jobs[jobId].listeners = jobs[jobId].listeners.filter(l => l !== res);
}

function broadcast(jobId, data) {
  if (!jobs[jobId]) return;
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  jobs[jobId].listeners.forEach(res => { try { res.write(payload); } catch(e){} });
}

module.exports = { createJob, getJob, updateDomainStatus, addAccount, completeJob, addError, addSSEListener, removeSSEListener };
