import React from 'react';
export function GmailIcon({ size = 40, className }: { size?: number | string; className?: string }) {
  return <svg width={size} height={size} className={className} viewBox="0 0 48 48">
    <path fill="#4285f4" d="M4 15v22q0 3 3 3h6V21z"/>
    <path fill="#34a853" d="M44 15v22q0 3-3 3h-6V21z"/>
    <path fill="#ea4335" d="m13 12 11 8 11-8v10l-11 8-11-8z"/>
    <path fill="#c5221f" d="M4 15v-2a5 5 0 0 1 8-2l1 1v10z"/>
    <path fill="#fbbc04" d="M44 15v-2a5 5 0 0 0-8-2l-1 1v10z"/>
  </svg>;
}
