export interface QueuedAttendancePunch {
  id: string;
  action: 'check_in' | 'check_out';
  employeeId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  selfieDataUrl: string;
  faceMatchScore: number;
  outsideReason?: string;
  queuedAtIso: string;
}

const QUEUE_KEY = 'collegehr_offline_attendance_queue_v1';

export function getOfflineQueue(): QueuedAttendancePunch[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedAttendancePunch[]) : [];
  } catch {
    return [];
  }
}

export function enqueueAttendancePunch(item: QueuedAttendancePunch): void {
  const queue = getOfflineQueue();
  queue.push(item);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function removeQueuedPunch(id: string): void {
  const queue = getOfflineQueue().filter((q) => q.id !== id);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function clearOfflineQueue(): void {
  localStorage.removeItem(QUEUE_KEY);
}
