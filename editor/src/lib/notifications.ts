import type { Pengajuan } from "@konseling/domain";

export const NOTIFICATION_PREF_KEY = "konseling-ta-notifications";

export type NotificationState =
  | "unsupported"
  | "default"
  | "granted-on"
  | "granted-off"
  | "denied";

const listeners = new Set<() => void>();

function emitNotificationChange() {
  for (const listener of listeners) listener();
}

export function readNotificationPref(): boolean {
  try {
    return window.localStorage.getItem(NOTIFICATION_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeNotificationPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(NOTIFICATION_PREF_KEY, enabled ? "on" : "off");
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

export function getNotificationState(): NotificationState {
  if (typeof window === "undefined" || !("Notification" in window))
    return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted")
    return readNotificationPref() ? "granted-on" : "granted-off";
  return "default";
}

export function subscribeNotificationState(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === NOTIFICATION_PREF_KEY || event.key === null) listener();
  };
  const onVisibility = () => {
    if (!document.hidden) listener();
  };
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export async function toggleNotifications(): Promise<NotificationState> {
  if (typeof window === "undefined" || !("Notification" in window))
    return "unsupported";
  if (Notification.permission === "default") {
    const permission = await Notification.requestPermission();
    if (permission === "granted") writeNotificationPref(true);
  } else if (Notification.permission === "granted") {
    writeNotificationPref(!readNotificationPref());
  }
  emitNotificationChange();
  return getNotificationState();
}

export function findNewSubmissions(
  knownIds: Set<string> | null,
  incoming: Pengajuan[],
): Pengajuan[] {
  if (!knownIds) return [];
  return incoming.filter(
    (item) => !knownIds.has(item.id) && item.source !== "editor",
  );
}

export function formatSubmissionNotification(
  items: Pengajuan[],
  formatDate: (date: string) => string,
): { title: string; body: string; tag: string; targetId: string } | null {
  if (!items.length) return null;
  if (items.length === 1) {
    const item = items[0];
    const schedule = item.tanggal
      ? `${formatDate(item.tanggal)}, ${item.waktu}`
      : item.waktu;
    return {
      title: "Pengajuan Konseling Baru",
      body: `${item.nama} (${item.brand}) · ${item.kode}\nJadwal diminta: ${schedule}`,
      tag: `pengajuan-${item.id}`,
      targetId: item.id,
    };
  }
  const names = items
    .slice(0, 3)
    .map((item) => item.nama)
    .join(", ");
  const extra = items.length > 3 ? ` +${items.length - 3} lainnya` : "";
  return {
    title: `${items.length} Pengajuan Konseling Baru`,
    body: `${names}${extra}`,
    tag: `pengajuan-batch-${items[0].id}`,
    targetId: items[0].id,
  };
}
