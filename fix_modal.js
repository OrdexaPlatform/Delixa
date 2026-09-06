const fs = require('fs');
let code = fs.readFileSync('src/pages/admin/EmployeesPage.tsx', 'utf-8');

// Replace the modal wrapper
const oldModal = `<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-8">`;
const newModal = `<div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 bg-slate-900/50 backdrop-blur-sm overflow-y-auto" style={{ alignItems: 'flex-start' }}>
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col relative my-4 sm:my-8" style={{ maxHeight: 'calc(100vh - 4rem)' }}>`;
code = code.replace(oldModal, newModal);

const oldHeader = `<div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white z-20 shrink-0 rounded-t-3xl">`;
const newHeader = `<div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white z-20 shrink-0 rounded-t-3xl">`;
// Wait, the header is already updated from my previous try! Let's check exactly what's in the file.
