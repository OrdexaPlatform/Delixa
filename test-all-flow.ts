import * as dotenv from 'dotenv';
dotenv.config();

async function run() {
  const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  console.log('1. Testing POST /api/super-admin/auth/login');
  let res = await fetch('http://localhost:3000/api/super-admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password })
  });
  let data = await res.json();
  console.log('Login Result:', data.success ? 'Success' : 'Failed', data.error || '');
  
  if (!data.success || !data.token) {
    console.log('Login failed, stopping tests.');
    return;
  }
  
  const token = data.token;
  console.log('\n2. Found admin and generated token successfully.');
  console.log('Session info:', data.session);

  console.log('\n3. Testing refresh GET /api/super-admin/auth/me');
  res = await fetch('http://localhost:3000/api/super-admin/auth/me', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  data = await res.json();
  console.log('Refresh Result:', data.success ? 'Success' : 'Failed');
  
  console.log('\n4. Testing GET /api/super-admin/analytics/dashboard');
  res = await fetch('http://localhost:3000/api/super-admin/analytics/dashboard', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  data = await res.json();
  console.log('API Result:', data.success ? 'Success' : 'Failed');

  console.log('\n5. Testing logout POST /api/super-admin/auth/logout');
  res = await fetch('http://localhost:3000/api/super-admin/auth/logout', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  data = await res.json();
  console.log('Logout Result:', data.success ? 'Success' : 'Failed');

  console.log('\n6. Testing refresh after logout (Should fail)');
  res = await fetch('http://localhost:3000/api/super-admin/auth/me', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  data = await res.json();
  console.log('Refresh after logout:', data.success ? 'Success (Bad)' : 'Failed (Good)');

  console.log('\n7. Login again');
  res = await fetch('http://localhost:3000/api/super-admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password })
  });
  data = await res.json();
  console.log('Login 2 Result:', data.success ? 'Success' : 'Failed');
}
run();
