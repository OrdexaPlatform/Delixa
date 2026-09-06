import re

with open('src/index.css', 'r') as f:
    css = f.read()

new_css = """@import "tailwindcss";

@layer base {
  :root {
    --font-arabic: 'Tajawal', 'IBM Plex Sans Arabic', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    
    --bg-main: #f8fafc;
    --primary: #2563eb;
    --primary-hover: #1d4ed8;
  }
  html {
    -webkit-tap-highlight-color: transparent;
    scroll-behavior: smooth;
  }
  body {
    font-family: var(--font-arabic);
    overflow-x: hidden;
    background-color: var(--bg-main);
    color: #0f172a;
  }
  [dir="ltr"] body,
  [dir="ltr"] .font-latin {
    font-family: var(--font-sans);
  }
  
  /* Optimize touch target sizes for mobile */
  button, 
  a, 
  input[type="button"], 
  input[type="submit"], 
  select, 
  [role="button"] {
    touch-action: manipulation;
  }

  /* Form Elements SaaS Style */
  input[type="text"], input[type="password"], input[type="email"], input[type="number"], select, textarea {
    @apply border-slate-200 bg-white shadow-sm rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200;
  }
}

/* Custom scrollbars for clean SaaS UI */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 9999px;
}
::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

@layer utilities {
  .touch-target {
    min-height: 44px;
    min-width: 44px;
  }
  
  .hide-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  .hide-scrollbar::-webkit-scrollbar {
    display: none;
  }

  /* SaaS Card */
  .saas-card {
    @apply bg-white border border-slate-200 rounded-2xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] overflow-hidden;
  }
  
  /* SaaS Button Primary */
  .btn-primary {
    @apply bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-[0_4px_14px_0_rgba(37,99,235,0.39)] hover:shadow-[0_6px_20px_rgba(37,99,235,0.23)] hover:-translate-y-0.5 transition-all duration-200 px-5 py-2.5 flex items-center justify-center gap-2;
  }
  
  /* SaaS Button Secondary */
  .btn-secondary {
    @apply bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold rounded-xl shadow-sm hover:shadow transition-all duration-200 px-5 py-2.5 flex items-center justify-center gap-2;
  }

  .btn-danger {
    @apply bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-semibold rounded-xl transition-all duration-200 px-5 py-2.5 flex items-center justify-center gap-2;
  }
}
"""

with open('src/index.css', 'w') as f:
    f.write(new_css)

