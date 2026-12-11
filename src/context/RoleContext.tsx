import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';

export type UserRole = 'owner' | 'viewer';

interface RoleContextValue {
  role: UserRole;
  isOwner: boolean;
  isViewer: boolean;
  showDemoToast: (message?: string) => void;
  getWriteErrorMessage: (err: unknown, fallback: string) => string;
}

const RoleContext = createContext<RoleContextValue>({
  role: 'viewer',
  isOwner: false,
  isViewer: true,
  showDemoToast: () => {},
  getWriteErrorMessage: (_err, fallback) => fallback,
});

export const RoleProvider: React.FC<{
  role: UserRole;
  children: React.ReactNode;
}> = ({ role, children }) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showDemoToast = useCallback((message = 'Read only in demo') => {
    setToastMessage(message);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      timerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const getWriteErrorMessage = useCallback(
    (err: unknown, fallback: string) => {
      const raw = err instanceof Error ? err.message : '';
      const isReadOnlyError =
        role === 'viewer' ||
        /read[- ]only|permission denied|not authorized|admin only|row-level security/i.test(
          raw
        );
      if (isReadOnlyError) {
        showDemoToast('Read only in demo');
        return 'Read only in demo';
      }
      return raw || fallback;
    },
    [role, showDemoToast]
  );

  const value: RoleContextValue = {
    role,
    isOwner: role === 'owner',
    isViewer: role === 'viewer',
    showDemoToast,
    getWriteErrorMessage,
  };

  return (
    <RoleContext.Provider value={value}>
      {children}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 px-4 py-3 rounded-lg bg-[#141A3C] text-white text-xs font-medium shadow-lg border border-white/10"
        >
          <AlertCircle className="w-4 h-4 text-[#8FA8FF] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </RoleContext.Provider>
  );
};

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}
