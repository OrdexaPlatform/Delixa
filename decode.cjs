const jwt = require('jsonwebtoken');
console.log(jwt.decode(process.env.SUPABASE_SERVICE_ROLE_KEY));
