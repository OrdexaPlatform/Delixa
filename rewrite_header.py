import re

with open('src/components/common/Header.tsx', 'r') as f:
    code = f.read()

# Make Header cleaner
code = code.replace(
    'bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs', 
    'bg-white/80 backdrop-blur-xl border-b border-slate-100 shadow-sm'
)

# User menu styling
code = code.replace(
    'bg-white border-slate-200 shadow-xl',
    'bg-white border-slate-100 shadow-[0_4px_24px_rgba(0,0,0,0.06)]'
)

with open('src/components/common/Header.tsx', 'w') as f:
    f.write(code)
