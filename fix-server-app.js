import fs from 'fs';
let code = fs.readFileSync('server/app.ts', 'utf-8');

const oldCode = `      // Create profile using service role (bypass RLS)
      const { data: profile, error: profileError } = await adminAuthClient.from('profiles').insert([{
        auth_user_id: authData.user.id,
        company_id,
        username: normalizedUsername,
        full_name,
        phone: phone || '',
        role: 'admin',
        is_owner: false,
        permissions: permissions || [],
        status: 'active'
      }]).select().single();

      if (profileError) {
        // Rollback
        await adminAuthClient.auth.admin.deleteUser(authData.user.id);
        console.error("Profile creation error:", profileError); return res.status(400).json({ success: false, error: profileError.message || "فشل إنشاء ملف الموظف" });
      }`;

const newCode = `      // When auth user is created, a database trigger automatically creates a profile.
      // We need to fetch it to see if a dummy company was created.
      const { data: triggerProfile } = await adminAuthClient.from('profiles').select('company_id').eq('auth_user_id', authData.user.id).single();
      const dummyCompanyId = triggerProfile?.company_id;

      // Update the profile instead of insert, to prevent unique constraint violation
      const { data: profile, error: profileError } = await adminAuthClient.from('profiles').update({
        company_id,
        username: normalizedUsername,
        full_name,
        phone: phone || '',
        role: 'admin',
        is_owner: false,
        permissions: permissions || [],
        status: 'active'
      }).eq('auth_user_id', authData.user.id).select().single();

      // Cleanup dummy company if the trigger created one
      if (dummyCompanyId && dummyCompanyId !== company_id) {
         await adminAuthClient.from('companies').delete().eq('id', dummyCompanyId);
      }

      if (profileError) {
        // Rollback
        await adminAuthClient.auth.admin.deleteUser(authData.user.id);
        console.error("Profile creation error:", profileError); return res.status(400).json({ success: false, error: profileError.message || "فشل إنشاء ملف الموظف" });
      }`;

if (code.includes(oldCode)) {
  code = code.replace(oldCode, newCode);
  fs.writeFileSync('server/app.ts', code);
  console.log("Success: Replaced old code with new code");
} else {
  console.log("Error: Could not find old code");
}
