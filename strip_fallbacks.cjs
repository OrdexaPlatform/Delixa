const fs = require('fs');
let code = fs.readFileSync('server/superAdminRoutes.ts', 'utf8');

// 1. Remove memorySessions declaration
code = code.replace(/\/\/ In-memory fallback session store to guarantee continuous operation if remote session table is refreshing\nconst memorySessions = new Map<string, { admin: any; expires_at: Date }>();\n/g, '');

// 2. Remove memory cache retrieval
code = code.replace(/      \/\/ 1\. Check in-memory cache first for high performance\n      const mem = memorySessions\.get\(token\);\n      if \(mem && mem\.expires_at > new Date\(\)\) \{\n        admin = mem\.admin;\n      \}\n\n      \/\/ 2\. Query persistent Database platform_sessions in Supabase\n      if \(!admin\) \{/g, `      // 1. Query persistent Database platform_sessions in Supabase\n      if (!admin) {`);

// 3. Remove memory cache setting
code = code.replace(/              \/\/ Cache in memory\n              memorySessions\.set\(token, \{\n                admin,\n                expires_at: new Date\(sessionData\.expires_at\),\n              \}\);\n/g, '');

// 4. Remove memory storage on login
code = code.replace(/      \/\/ Store in memory\n      memorySessions\.set\(token, \{\n        admin: matchedAdmin,\n        expires_at: expiresAt,\n      \}\);\n\n      \/\/ Record in Database platform_sessions/g, `      // Record in Database platform_sessions`);

// 5. Remove memory storage on logout
code = code.replace(/      if \(token\) \{\n        memorySessions\.delete\(token\);\n/g, `      if (token) {\n`);

// 6. Remove virtual admin fallback
code = code.replace(/      \/\/ Virtual Fallback if DB table is missing or migration not run\n      if \(!matchedAdmin && cleanUsername === DEFAULT_ADMIN_USERNAME && password === DEFAULT_ADMIN_PASSWORD\) \{\n        matchedAdmin = \{\n          id: '00000000-0000-0000-0000-000000000000',\n          username: DEFAULT_ADMIN_USERNAME,\n          password_hash: hashPassword\(password\),\n          full_name: 'Super Admin \\(Virtual\\)',\n          role: 'super_admin',\n          permissions: \['\*'\],\n          status: 'active',\n          is_primary: true\n        \};\n        console\.warn\('\\[DELIXA DB Warning\\] Using Virtual Primary Admin because DB query failed or table missing\.'\);\n      \}\n/g, '');

fs.writeFileSync('server/superAdminRoutes.ts', code);
console.log('Fallbacks stripped!');
