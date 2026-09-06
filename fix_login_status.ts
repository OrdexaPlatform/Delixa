import fs from 'fs';
let code = fs.readFileSync('src/contexts/AuthContext.tsx', 'utf-8');

code = code.replace(
  /let profile = await db\.getProfileByAuthUserId\(authUser\.id\);([\s\S]*?if \(!profile\) \{)/,
  `let profile = await db.getProfileByAuthUserId(authUser.id);
      
      if (profile && profile.status === 'disabled') {
        return { success: false, error: 'تم تعطيل هذا الحساب من قبل إدارة الشركة.' };
      }
      
      $1`
);

fs.writeFileSync('src/contexts/AuthContext.tsx', code);
