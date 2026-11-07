async function testAuth() {
  console.log('--- 1. Testing Registration Flow ---');
  const regPayload = {
    nama_usaha: 'CV Berkah Teknologi',
    jenis_usaha: 'Jasa',
    alamat: 'Jl. Merdeka 101, Surabaya',
    nama_lengkap: 'Ahmad Faiz',
    username: 'ahmad_owner_' + Date.now().toString().slice(-4),
    password: 'password123',
  };

  const regRes = await fetch('http://localhost:3000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(regPayload),
  });

  const regData = await regRes.json();
  console.log('Registration Status:', regRes.status);
  console.log('Registration Data:', regData);

  const rawSetCookie = regRes.headers.get('set-cookie');
  console.log('Set-Cookie Header:', rawSetCookie);

  const cookieVal = rawSetCookie ? rawSetCookie.split(';')[0] : '';

  console.log('\n--- 2. Testing /api/auth/me with Cookie ---');
  const meRes = await fetch('http://localhost:3000/api/auth/me', {
    headers: {
      Cookie: cookieVal,
    },
  });
  const meData = await meRes.json();
  console.log('/api/auth/me Status:', meRes.status);
  console.log('/api/auth/me Data:', meData);

  console.log('\n--- 3. Testing Login Flow with Existing Seed User ---');
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'budi_owner',
      password: 'password123',
    }),
  });
  const loginData = await loginRes.json();
  console.log('Login Status:', loginRes.status);
  console.log('Login User:', loginData.pengguna);
  console.log('Login Org:', loginData.organisasi);

  const loginCookie = loginRes.headers.get('set-cookie')?.split(';')[0];
  const loginMeRes = await fetch('http://localhost:3000/api/auth/me', {
    headers: { Cookie: loginCookie || '' },
  });
  console.log('Login /me Status:', loginMeRes.status);
  console.log('Login /me Org ID:', (await loginMeRes.json()).organisasi?.id);

  console.log('\n--- 4. Testing Owner Adding Member to Organization ---');
  const addMemberRes = await fetch('http://localhost:3000/api/organization/members', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: loginCookie || '',
    },
    body: JSON.stringify({
      username: 'staff_baru_' + Date.now().toString().slice(-4),
      password: 'password123',
      nama_lengkap: 'Staff Kasir Baru',
      role: 'Staff',
    }),
  });
  const memberData = await addMemberRes.json();
  console.log('Add Member Status:', addMemberRes.status);
  console.log('Add Member Data:', memberData);

  console.log('\n--- 5. Testing Multi-Tenant Data Isolation ---');
  const listMembersRes = await fetch('http://localhost:3000/api/organization/members', {
    headers: { Cookie: loginCookie || '' },
  });
  const listMembers = await listMembersRes.json();
  console.log('Members count in CV Solusi Digital:', listMembers.members?.length);
  const allBelongToTenant = listMembers.members?.every(m => m.id_organisasi === loginData.organisasi.id);
  console.log('All members strictly match id_organisasi:', allBelongToTenant);
}

testAuth().catch(console.error);
