import fs from 'fs';
let code = fs.readFileSync('src/types/index.ts', 'utf-8');

code = code.replace(
  /export interface Profile \{[\s\S]*?created_at: string;/g,
  `export interface Profile {
  id: string;
  auth_user_id: string;
  company_id: string;
  full_name: string;
  phone: string;
  role: UserRole;
  is_owner?: boolean;
  permissions?: string[];
  status?: 'active' | 'disabled' | 'suspended';
  created_at: string;`
);

fs.writeFileSync('src/types/index.ts', code);
