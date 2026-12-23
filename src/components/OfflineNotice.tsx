import { Banner } from "@/components/ui";
import { formatDateTime } from "@/utils/time";

/**
 * "Offline – showing data saved at Tue 9 Dec, 14:05." Shown while a screen has a saved copy on display instead of fresh data.
 * Nothing when `savedAt` is null (the data is fresh).
 */
export function OfflineNotice({ savedAt }: { savedAt: string | null }) {
  if (savedAt === null) return null;
  return <Banner tone="info">{`Offline – showing data saved at ${formatDateTime(savedAt)}`}</Banner>;
}
