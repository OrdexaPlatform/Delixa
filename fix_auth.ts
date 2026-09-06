import fs from 'fs';
let code = fs.readFileSync('src/contexts/AuthContext.tsx', 'utf-8');

const oldLoginAdmin = `const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });`;

const newLoginAdmin = `
      let authData: any = null;
      let authError: any = null;

      // Call our secure backend to handle username/email login
      try {
        const res = await fetch('/api/auth/employee-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: normalizedEmail, password })
        });
        const data = await res.json();
        
        if (data.success && data.session) {
          // Sync session to client
          const { data: setSessionData, error: setSessionError } = await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token
          });
          if (setSessionError) {
             authError = setSessionError;
          } else {
             authData = setSessionData;
          }
        } else {
          authError = { message: data.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة' };
        }
      } catch (err: any) {
        authError = { message: 'تعذر الاتصال بالخادم. يرجى المحاولة لاحقاً.' };
      }
`;

code = code.replace(oldLoginAdmin, newLoginAdmin);
fs.writeFileSync('src/contexts/AuthContext.tsx', code);
