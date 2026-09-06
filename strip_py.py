import re

with open('server/superAdminRoutes.ts', 'r') as f:
    content = f.read()

# Strip virtual fallback
content = re.sub(r'      // Virtual Fallback if DB table is missing or migration not run\n      if \(!matchedAdmin && cleanUsername === DEFAULT_ADMIN_USERNAME && password === DEFAULT_ADMIN_PASSWORD\) \{[\s\S]*?console\.warn\(\'\[DELIXA DB Warning\] Using Virtual Primary Admin because DB query failed or table missing\.\'\);\n      \}\n', '', content)

with open('server/superAdminRoutes.ts', 'w') as f:
    f.write(content)
