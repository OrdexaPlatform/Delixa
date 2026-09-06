import fs from 'fs';
let code = fs.readFileSync('server/app.ts', 'utf-8');

const loginEndpoint = `
  app.post('/api/auth/employee-login', async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ success: false, error: 'اسم المستخدم وكلمة المرور مطلوبة' });
      }
      
      const adminAuthClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      
      const normalizedUsername = username.trim().toLowerCase();
      
      // Query profile by username directly
      const { data: profiles, error: profileError } = await adminAuthClient
        .from('profiles')
        .select('*')
        .eq('username', normalizedUsername)
        .eq('role', 'admin')
        .not('username', 'is', null);
        
      if (profileError) {
        console.error('Error finding profile by username:', profileError);
        return res.status(500).json({ success: false, error: 'حدث خطأ أثناء تسجيل الدخول' });
      }
      
      if (!profiles || profiles.length === 0) {
        // Fallback: Check if it's an email (owner login)
        if (normalizedUsername.includes('@')) {
           const { data: authData, error: authError } = await adminAuthClient.auth.signInWithPassword({
             email: normalizedUsername,
             password
           });
           
           if (authError || !authData.session) {
             return res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
           }
           
           return res.json({ success: true, session: authData.session });
        }
        return res.status(401).json({ success: false, error: 'المستخدم غير موجود' });
      }
      
      // If we found profiles with this username, try to log in to each one
      for (const profile of profiles) {
        if (profile.status === 'disabled') {
           continue; // Skip disabled profiles
        }
        
        // We need to find the user's email from Auth Admin
        const { data: userResp } = await adminAuthClient.auth.admin.getUserById(profile.auth_user_id);
        if (userResp?.user?.email) {
          // Attempt to login
          const { data: authData, error: authError } = await adminAuthClient.auth.signInWithPassword({
            email: userResp.user.email,
            password
          });
          
          if (!authError && authData.session) {
            return res.json({ success: true, session: authData.session });
          }
        }
      }
      
      // If all failed
      return res.status(401).json({ success: false, error: 'بيانات الدخول غير صحيحة أو الحساب معطل' });
      
    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

`;

// Insert the login endpoint after requirePermission
code = code.replace(
  '// ==========================================\n  // EMPLOYEES MANAGEMENT',
  loginEndpoint + '\n  // ==========================================\n  // EMPLOYEES MANAGEMENT'
);

// Update create-employee
const oldCreate = `const actualEmail = email || \`\${username || Date.now()}@employee.delixa.app\`;`;
const newCreate = `
      const normalizedUsername = username.trim().toLowerCase();
      // Generate a valid email format for Supabase Auth using Hex encoding of the username
      const encodedUsername = Buffer.from(normalizedUsername).toString('hex');
      const actualEmail = email ? email.trim().toLowerCase() : \`\${company_id.substring(0,8)}_\${encodedUsername}@employee.delixa.app\`;
`;
code = code.replace(oldCreate, newCreate);

// Update create-employee insert to include username
const oldInsert = `auth_user_id: authData.user.id,
        company_id,
        full_name,
        phone: phone || '',
        role: 'admin',
        is_owner: false,
        permissions: permissions || [],
        status: 'active'`;
const newInsert = `auth_user_id: authData.user.id,
        company_id,
        username: normalizedUsername,
        full_name,
        phone: phone || '',
        role: 'admin',
        is_owner: false,
        permissions: permissions || [],
        status: 'active'`;
code = code.replace(oldInsert, newInsert);

// Update update-employee to include username
const oldUpdate = `const { full_name, phone, status, permissions } = req.body;`;
const newUpdate = `const { full_name, phone, status, permissions, username } = req.body;`;
code = code.replace(oldUpdate, newUpdate);

const oldUpdateInsert = `full_name,
        phone: phone || '',
        status: status || 'active',
        permissions: permissions || []`;
const newUpdateInsert = `full_name,
        username: username ? username.trim().toLowerCase() : undefined,
        phone: phone || '',
        status: status || 'active',
        permissions: permissions || []`;
code = code.replace(oldUpdateInsert, newUpdateInsert);

fs.writeFileSync('server/app.ts', code);
