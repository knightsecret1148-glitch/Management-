import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { getOfflineQueue } from '../../lib/offlineQueue';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const pendingCount = getOfflineQueue().length;

  if (isOnline && pendingCount === 0) return null;

  return (
    <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      {!isOnline
        ? `Offline Mode — Attendance punches queue locally (${pendingCount} queued)`
        : `${pendingCount} offline attendance punch ready to sync`}
    </div>
  );
};
