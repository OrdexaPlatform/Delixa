import * as dotenv from 'dotenv';
dotenv.config();

async function run() {
  const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  const res = await fetch('http://localhost:3000/api/super-admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password })
  });
  const data = await res.json();
  console.log('Login Response:', data);
}
run();
