const { google } = require('googleapis');
const store = require('./settingsStore');

function getCredentials() {
  const json = store.get('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!json) throw new Error('Google Service Account not configured. Go to Settings and add it.');
  return JSON.parse(json);
}

function getAdminClient() {
  const creds = getCredentials();
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: [
      'https://www.googleapis.com/auth/admin.directory.user',
      'https://www.googleapis.com/auth/admin.directory.domain',
    ],
    subject: store.get('GOOGLE_ADMIN_EMAIL')
  });
  return google.admin({ version: 'directory_v1', auth });
}

function getGmailClient(userEmail) {
  const creds = getCredentials();
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ['https://www.googleapis.com/auth/gmail.settings.basic'],
    subject: userEmail
  });
  return google.gmail({ version: 'v1', auth });
}

async function createUser({ email, firstName, lastName, password }) {
  const admin = getAdminClient();
  try {
    const res = await admin.users.insert({
      requestBody: {
        primaryEmail: email,
        name: { givenName: firstName, familyName: lastName },
        password,
        changePasswordAtNextLogin: false,
        orgUnitPath: '/'
      }
    });
    return { success: true, user: res.data };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    if (msg.includes('Entity already exists')) return { success: true, skipped: true, email };
    return { success: false, error: msg, email };
  }
}

async function enableIMAP(userEmail) {
  await new Promise(r => setTimeout(r, 4000));
  try {
    const gmail = getGmailClient(userEmail);
    await gmail.users.settings.updateImap({
      userId: 'me',
      requestBody: { enabled: true, autoExpunge: true, expungeBehavior: 'archive' }
    });
    return { success: true, email: userEmail };
  } catch (err) {
    return { success: false, error: err.message, email: userEmail };
  }
}

async function createUsersForDomain(domain, users) {
  const results = [];
  for (const user of users) {
    const email = `${user.username}@${domain}`;
    const createResult = await createUser({
      email,
      firstName: user.firstName || user.username,
      lastName: user.lastName || domain.split('.')[0],
      password: user.password
    });
    const entry = { email, createResult };
    if (createResult.success && !createResult.skipped) {
      entry.imapResult = await enableIMAP(email);
    }
    results.push(entry);
  }
  return results;
}

module.exports = { createUsersForDomain };
