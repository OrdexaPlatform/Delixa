import os
import re

def process_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()
        
    original = content
    
    # 1. Sidebar specific (since it's a common component)
    if 'Sidebar.tsx' in filepath:
        content = content.replace('bg-slate-900', 'bg-white')
        content = content.replace('text-slate-200', 'text-slate-700')
        content = content.replace('border-slate-800/90', 'border-slate-200')
        content = content.replace('bg-slate-950/40', 'bg-white')
        content = content.replace('bg-slate-950/30', 'bg-slate-50')
        content = content.replace('border-slate-800/80', 'border-slate-100')
        content = content.replace('bg-slate-800/60', 'bg-slate-50')
        content = content.replace('border-slate-700/60', 'border-slate-200')
        content = content.replace('text-blue-400', 'text-blue-700')
        content = content.replace('text-blue-300', 'text-blue-600')
        content = content.replace('bg-blue-600 text-white shadow-md shadow-blue-600/25', 'bg-blue-50 text-blue-700 font-bold shadow-none')
        content = content.replace('text-slate-300 hover:bg-slate-800/80 hover:text-white', 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')
        content = content.replace("isActive ? 'text-white scale-105' : 'text-slate-400 group-hover:text-blue-300'", "isActive ? 'text-blue-600 scale-105' : 'text-slate-400 group-hover:text-blue-600'")
        content = content.replace('text-white', 'text-slate-900') # any leftover in sidebar
        content = content.replace('text-slate-400', 'text-slate-500')
        
    # 2. Header specific
    if 'Header.tsx' in filepath:
        content = content.replace('bg-slate-950/90', 'bg-white/90')
        content = content.replace('border-slate-800/80', 'border-slate-200/80')
        content = content.replace('text-white', 'text-slate-900')
        content = content.replace('text-slate-300', 'text-slate-600')
        content = content.replace('text-slate-200', 'text-slate-700')
        content = content.replace('bg-slate-800', 'bg-slate-100')
        content = content.replace('hover:bg-slate-700', 'hover:bg-slate-200')
        content = content.replace('border-slate-700', 'border-slate-200')
        content = content.replace('text-blue-400', 'text-blue-600')
        
    # 3. Generic UI improvements across all files
    # Buttons
    content = content.replace('rounded-lg', 'rounded-xl')
    content = content.replace('rounded-md', 'rounded-lg')
    content = re.sub(r'bg-blue-600 hover:bg-blue-700', r'bg-[#2563EB] hover:bg-[#1D4ED8] shadow-[0_4px_12px_rgba(37,99,235,0.2)] hover:shadow-[0_4px_16px_rgba(37,99,235,0.3)] hover:-translate-y-0.5 transition-all duration-200', content)
    
    # Cards
    content = re.sub(r'bg-white border border-slate-200/80 shadow-sm', r'bg-white border border-slate-100 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-300', content)
    content = re.sub(r'bg-white rounded-2xl shadow-sm border border-slate-200/80', r'bg-white rounded-3xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-slate-100', content)
    content = re.sub(r'bg-white rounded-xl shadow-sm border border-slate-200', r'bg-white rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-slate-100', content)
    content = re.sub(r'bg-white rounded-xl border border-slate-200/80 shadow-sm', r'bg-white rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-slate-100', content)

    # Tables
    content = content.replace('divide-slate-200/80', 'divide-slate-100')
    content = content.replace('bg-slate-50/50', 'bg-slate-50')
    content = content.replace('text-slate-500', 'text-slate-500 font-medium')
    content = content.replace('text-slate-900 font-semibold', 'text-slate-900 font-bold')
    
    # Inputs
    content = re.sub(r'border-slate-300 focus:border-blue-500 focus:ring-blue-500', r'border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all duration-200', content)
    
    # Badges
    content = content.replace('rounded-full', 'rounded-xl') # more SaaS squircle look

    if content != original:
        with open(filepath, 'w') as f:
            f.write(content)

for root, _, files in os.walk('src'):
    for file in files:
        if file.endswith('.tsx') and file != 'LandingPage.tsx':
            process_file(os.path.join(root, file))

