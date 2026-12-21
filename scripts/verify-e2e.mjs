import fs from 'fs';
import path from 'path';
import assert from 'assert';

const BASE = 'http://127.0.0.1:3099';
const DB_PATH = path.join(process.cwd(), 'data', 'projekroom.json');

async function login(email) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'projekroom123' }),
  });
  assert.strictEqual(res.status, 200, `Login failed for ${email}`);
  const setCookie = res.headers.get('set-cookie');
  assert(setCookie, 'Missing session cookie');
  const cookie = setCookie.split(';')[0];
  const data = await res.json();
  return { cookie, user: data.user };
}

async function run() {
  // Backup existing DB if present
  const hadDb = fs.existsSync(DB_PATH);
  const backup = hadDb ? fs.readFileSync(DB_PATH, 'utf-8') : null;

  try {
    console.log('1. Testing Owner login & initial KPIs...');
    const owner = await login('adi@projekroom.id');
    const projRes = await fetch(`${BASE}/api/projects`, { headers: { Cookie: owner.cookie } });
    assert.strictEqual(projRes.status, 200);
    const projData = await projRes.json();
    assert.strictEqual(projData.summary.activeProjects, 4, 'Expected 4 active projects');
    assert.strictEqual(projData.summary.totalUnpaidInvoices, 12900000, 'Expected 12.9jt unpaid');
    assert.strictEqual(projData.summary.monthlySpend, 31200000, 'Expected 31.2jt monthly spend');
    const prj1 = projData.projects.find((p) => p.id === 'prj-1');
    assert.strictEqual(prj1.progress, 68, 'Expected PRJ-1 weighted progress 68%');

    console.log('2. Testing Staff RBAC restrictions...');
    const staff = await login('deni@projekroom.id');
    const s1 = await fetch(`${BASE}/api/finance/summary`, { headers: { Cookie: staff.cookie } });
    assert.strictEqual(s1.status, 403, 'Staff must not access finance summary');
    const s2 = await fetch(`${BASE}/api/finance/expenses`, { headers: { Cookie: staff.cookie } });
    assert.strictEqual(s2.status, 403, 'Staff must not access team expenses');
    const s3 = await fetch(`${BASE}/api/audit-logs`, { headers: { Cookie: staff.cookie } });
    assert.strictEqual(s3.status, 403, 'Staff must not access audit logs');

    console.log('3. Testing Finance RBAC & restrictions...');
    const finance = await login('siti@projekroom.id');
    assert.strictEqual(finance.user.canAccessMobile, false, 'Finance mobile access must be false by default');
    const f1 = await fetch(`${BASE}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: finance.cookie },
      body: JSON.stringify({ name: 'Test', clientName: 'Test' }),
    });
    assert.strictEqual(f1.status, 403, 'Finance must not create projects');
    const f2 = await fetch(`${BASE}/api/projects/prj-1/tasks`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: finance.cookie },
      body: JSON.stringify({ taskId: 'tsk-1', progressPercent: 50, notes: 'test' }),
    });
    assert.strictEqual(f2.status, 403, 'Finance must not modify work progress');

    console.log('4. Testing Procurement request -> Finance approval -> Realization -> Budget consistency...');
    const proc = await login('budi@projekroom.id');
    const reqCreate = await fetch(`${BASE}/api/finance/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: proc.cookie },
      body: JSON.stringify({
        projectId: 'prj-1',
        title: 'Batu Koral Putih 20 Karung',
        category: 'Material',
        estimatedAmount: 1000000,
        idempotencyKey: 'e2e-req-1',
      }),
    });
    assert.strictEqual(reqCreate.status, 201);
    const { request } = await reqCreate.json();

    // Verify realized expense did NOT change yet
    const sumBefore = await (await fetch(`${BASE}/api/finance/summary`, { headers: { Cookie: finance.cookie } })).json();
    assert.strictEqual(sumBefore.kpis.totalExpense, 31200000, 'Pending request must not count as realized expense');

    // Reject without reason must fail with 400
    const badReject = await fetch(`${BASE}/api/finance/requests`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: finance.cookie },
      body: JSON.stringify({ requestId: request.id, decision: 'rejected', reason: '' }),
    });
    assert.strictEqual(badReject.status, 400, 'Rejection without reason must be rejected');

    // Approve request
    const approveRes = await fetch(`${BASE}/api/finance/requests`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: finance.cookie },
      body: JSON.stringify({ requestId: request.id, decision: 'approved' }),
    });
    assert.strictEqual(approveRes.status, 200);

    // Realize expense
    const realizeRes = await fetch(`${BASE}/api/finance/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: finance.cookie },
      body: JSON.stringify({
        projectId: 'prj-1',
        expenseRequestId: request.id,
        title: request.title,
        category: request.category,
        amount: 1000000,
        cashAccountId: 'acc-1',
        idempotencyKey: 'e2e-realize-1',
      }),
    });
    assert.strictEqual(realizeRes.status, 201);

    const sumAfter = await (await fetch(`${BASE}/api/finance/summary`, { headers: { Cookie: finance.cookie } })).json();
    assert.strictEqual(sumAfter.kpis.totalExpense, 32200000, 'Realized expense must increase by 1,000,000');

    console.log('ALL E2E CHECKS PASSED!');
  } finally {
    // Restore pristine seed DB
    if (backup) {
      fs.writeFileSync(DB_PATH, backup, 'utf-8');
    } else if (fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
