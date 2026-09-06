const fs = require('fs');
let code = fs.readFileSync('src/pages/LandingPage.tsx', 'utf8');
code = code.replace(/<DelixaLogo theme="dark" size="sm" variant="full" badgeText="EG" \/>/g, `<DelixaLogo theme="dark" size="sm" variant="full" />`);
fs.writeFileSync('src/pages/LandingPage.tsx', code);
