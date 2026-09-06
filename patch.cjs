const fs = require('fs');
const file = 'server/superAdminRoutes.ts';
let code = fs.readFileSync(file, 'utf8');

const target = `      const isMatch = verifyPassword(password, matchedAdmin.password_hash);
      if (!isMatch) {`;

const replacement = `      let isMatch = verifyPassword(password, matchedAdmin.password_hash);
      
      // Auto-correct hash if it doesn't match but the provided password exactly matches the configured initial password
      if (!isMatch && cleanUsername === DEFAULT_ADMIN_USERNAME && password === DEFAULT_ADMIN_PASSWORD && supabase) {
        try {
          const newHash = hashPassword(password);
          await supabase
            .from('platform_admins')
            .update({ password_hash: newHash })
            .eq('username', DEFAULT_ADMIN_USERNAME);
          
          matchedAdmin.password_hash = newHash;
          isMatch = true;
          console.log('[DELIXA DB] Primary Super Admin hash auto-corrected successfully.');
        } catch (updateErr) {
          console.error('[DELIXA DB] Failed to auto-correct primary admin hash:', updateErr);
        }
      }

      if (!isMatch) {`;

if (code.includes(target)) {
  code = code.replace(target, replacement);
  fs.writeFileSync(file, code);
  console.log('Patched verifyPassword successfully.');
} else {
  console.log('Target not found.');
}
