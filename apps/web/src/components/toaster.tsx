'use client';

import { Toaster as Sonner } from 'sonner';

/** App-wide toasts. Successes fade after 4 seconds; errors stay for 8 (set in useAction) so there is time to read them. */
export function Toaster() {
  return (
    <Sonner
      position="top-right"
      richColors
      closeButton
      duration={4000}
      toastOptions={{ style: { fontFamily: 'var(--font-schibsted), system-ui, sans-serif' } }}
    />
  );
}
