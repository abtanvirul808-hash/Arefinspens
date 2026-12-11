import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const ToastBanner: React.FC = () => {
  const { toast } = useStore();
  if (!toast) return null;

  return (
    <div
      key={toast.id}
      className="animate-toast-in fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 max-w-sm mx-auto sm:mx-0 px-4 py-3 rounded-xl bg-[var(--bg-secondary)]/95 border border-accent/60 text-[var(--text-main)] shadow-[0_12px_32px_rgba(var(--accent-rgb),0.25)] flex items-center gap-2.5 text-sm backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <CheckCircle2 className="w-4 h-4 text-accent-bright shrink-0" />
      <span>{toast.message}</span>
    </div>
  );
};
