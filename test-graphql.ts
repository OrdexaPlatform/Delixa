import * as dotenv from 'dotenv';
dotenv.config();

function normalizeUrl(rawUrl: string): string {
  let trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed.includes('.') && !trimmed.includes('/')) return `https://${trimmed}.supabase.co`;
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `https://${trimmed}`;
  return trimmed;
}

const supabaseUrl = normalizeUrl(process.env.VITE_SUPABASE_URL || '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

async function check() {
  const query = `
    query {
      __schema {
        types {
          name
        }
      }
    }
  `;
  const res = await fetch(`${supabaseUrl}/graphql/v1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`
    },
    body: JSON.stringify({ query })
  });
  const data = await res.json();
  const types = data.data?.__schema?.types?.map((t: any) => t.name) || [];
  console.log('platform_admins in graphql?', types.includes('platform_admins'));
}
check();
