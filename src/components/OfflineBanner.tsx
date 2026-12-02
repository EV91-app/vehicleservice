import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return online;
}

interface OfflineBannerProps {
  pendingCount: number;
  onSyncPending?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ pendingCount, onSyncPending }) => {
  const isOnline = useOnlineStatus();
  if (isOnline && pendingCount === 0) return null;

  return (
    <div className="fixed bottom-[72px] md:bottom-4 left-4 right-4 md:left-auto md:right-4 z-40 flex items-center justify-between gap-3 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-medium shadow-lg border border-slate-700 md:max-w-sm">
      <div className="flex items-center gap-2 min-w-0">
        {isOnline ? (
          <>
            <RefreshCw className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="truncate">
              {pendingCount} offline record{pendingCount === 1 ? '' : 's'} ready to sync
            </span>
          </>
        ) : (
          <>
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Offline Mode — Saved locally{pendingCount > 0 ? ` (${pendingCount} queued)` : ''}
            </span>
          </>
        )}
      </div>
      {isOnline && pendingCount > 0 && onSyncPending && (
        <button
          type="button"
          onClick={onSyncPending}
          className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Sync Now
        </button>
      )}
    </div>
  );
};
