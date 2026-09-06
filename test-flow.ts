import * as dotenv from 'dotenv';
dotenv.config();

async function run() {
  const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  console.log('Sending login request for admin...');
  const res = await fetch('http://localhost:3000/api/super-admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password })
  });
  const data = await res.json();
  console.log('Login Response:', data);

  if (data.success && data.token) {
    const token = data.token;
    
    console.log('\nTesting refresh with token...');
    const refreshRes = await fetch('http://localhost:3000/api/super-admin/auth/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    console.log('Refresh Response:', await refreshRes.json());
    
    console.log('\nTesting logout...');
    const logoutRes = await fetch('http://localhost:3000/api/super-admin/auth/logout', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    console.log('Logout Response:', await logoutRes.json());
  }
}
run();
