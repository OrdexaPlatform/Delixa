import * as dotenv from 'dotenv';
dotenv.config();

async function run() {
  const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  let res = await fetch('http://localhost:3000/api/super-admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password })
  });
  let data = await res.json();
  const token = data.token;
  
  res = await fetch('http://localhost:3000/api/super-admin/analytics/dashboard', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  console.log('Status:', res.status);
  console.log('Response:', await res.text());
}
run();
