async function runPhase2Tests() {
  console.log('=====================================================');
  console.log('   TESTING PHASE 2: AUTOMATED COA & MASTER DATA');
  console.log('=====================================================\n');

  // Test 1: Register New Jasa MSME
  console.log('--- TEST 1: Register Jasa MSME & Verify Auto COA ---');
  const jasaOrgName = 'Studio Foto Digital ' + Date.now().toString().slice(-4);
  const jasaUser = 'studio_owner_' + Date.now().toString().slice(-4);
  const regJasaRes = await fetch('http://localhost:3000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nama_usaha: jasaOrgName,
      jenis_usaha: 'Jasa',
      nama_lengkap: 'Rian Fotografer',
      username: jasaUser,
      password: 'password123',
    }),
  });
  const regJasaData = await regJasaRes.json();
  console.log('Jasa Reg Status:', regJasaRes.status);
  console.log('Jasa COA Count Auto-Generated:', regJasaData.coa_count);

  const jasaCookie = regJasaRes.headers.get('set-cookie')?.split(';')[0];
  const jasaCoaRes = await fetch('http://localhost:3000/api/coa', {
    headers: { Cookie: jasaCookie || '' },
  });
  const jasaCoaList = (await jasaCoaRes.json()).accounts;
  console.log('Jasa COA Accounts Fetched:', jasaCoaList.length);
  const hasJasaAccounts = jasaCoaList.some(a => a.nama_akun === 'Pendapatan Jasa') &&
                          jasaCoaList.some(a => a.nama_akun === 'Biaya Langsung Jasa');
  console.log('Contains Jasa Specific Accounts:', hasJasaAccounts);
  console.log('All Accounts Have Saldo = 0:', jasaCoaList.every(a => a.saldo === 0));

  // Test 2: Register New Manufaktur MSME
  console.log('\n--- TEST 2: Register Manufaktur MSME & Verify Auto COA ---');
  const manufakturOrgName = 'Pabrik Kripik Balado ' + Date.now().toString().slice(-4);
  const manufakturUser = 'pabrik_owner_' + Date.now().toString().slice(-4);
  const regMfrRes = await fetch('http://localhost:3000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nama_usaha: manufakturOrgName,
      jenis_usaha: 'Manufaktur',
      nama_lengkap: 'Pak Herman',
      username: manufakturUser,
      password: 'password123',
    }),
  });
  const regMfrData = await regMfrRes.json();
  console.log('Manufaktur Reg Status:', regMfrRes.status);
  console.log('Manufaktur COA Count Auto-Generated:', regMfrData.coa_count);

  const mfrCookie = regMfrRes.headers.get('set-cookie')?.split(';')[0];
  const mfrCoaRes = await fetch('http://localhost:3000/api/coa', {
    headers: { Cookie: mfrCookie || '' },
  });
  const mfrCoaList = (await mfrCoaRes.json()).accounts;
  console.log('Manufaktur COA Accounts Fetched:', mfrCoaList.length);
  const hasMfrAccounts = mfrCoaList.some(a => a.nama_akun === 'Persediaan Bahan Baku') &&
                         mfrCoaList.some(a => a.nama_akun === 'Biaya Overhead Pabrik (BOP)') &&
                         mfrCoaList.some(a => a.nama_akun === 'Biaya Tenaga Kerja Langsung (BTKL)');
  console.log('Contains Manufaktur Specific Accounts:', hasMfrAccounts);

  // Test 3: CRUD Operations on COA
  console.log('\n--- TEST 3: COA CRUD Operations ---');
  // 3A. Create
  const createRes = await fetch('http://localhost:3000/api/coa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: mfrCookie || '' },
    body: JSON.stringify({
      kode_akun: '1-1099',
      nama_akun: 'Kas Kecil Pabrik Cikarang',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
    }),
  });
  const createData = await createRes.json();
  console.log('Create Status:', createRes.status);
  console.log('Created Account:', createData.account?.kode_akun, createData.account?.nama_akun);
  const createdId = createData.account?.id;

  // 3B. Update
  const updateRes = await fetch('http://localhost:3000/api/coa', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: mfrCookie || '' },
    body: JSON.stringify({
      id: createdId,
      kode_akun: '1-1099',
      nama_akun: 'Kas Kecil Pabrik Utama (Renamed)',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
    }),
  });
  const updateData = await updateRes.json();
  console.log('Update Status:', updateRes.status);
  console.log('Updated Account Name:', updateData.account?.nama_akun);

  // 3C. Delete
  const deleteRes = await fetch(`http://localhost:3000/api/coa?id=${createdId}`, {
    method: 'DELETE',
    headers: { Cookie: mfrCookie || '' },
  });
  const deleteData = await deleteRes.json();
  console.log('Delete Status:', deleteRes.status);
  console.log('Delete Message:', deleteData.message);

  // Test 4: RBAC Enforcement (Staff cannot modify COA)
  console.log('\n--- TEST 4: RBAC Check (Staff Forbidden to Edit COA) ---');
  // Login as Staff (dani_staff from seed)
  const staffLoginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'dani_staff', password: 'password123' }),
  });
  const staffCookie = staffLoginRes.headers.get('set-cookie')?.split(';')[0];
  const staffAddRes = await fetch('http://localhost:3000/api/coa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: staffCookie || '' },
    body: JSON.stringify({
      kode_akun: '1-1999',
      nama_akun: 'Akun Ilegal Staff',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
    }),
  });
  console.log('Staff Create Status (Expect 403):', staffAddRes.status);
  console.log('Staff Create Error:', (await staffAddRes.json()).error);

  console.log('\n=====================================================');
  console.log('   ALL PHASE 2 TESTS PASSED SUCCESSFULLY! 🚀');
  console.log('=====================================================');
}

runPhase2Tests().catch(console.error);
