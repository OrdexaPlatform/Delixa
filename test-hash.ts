import { hashPassword, verifyPassword } from './server/crypto';

const pwd = 'admin';
const hash = hashPassword(pwd);
console.log('hash', hash);
const match = verifyPassword(pwd, hash);
console.log('match', match);
const match2 = verifyPassword('wrong', hash);
console.log('match2', match2);
