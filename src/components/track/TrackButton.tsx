import { Button } from "@/components/ui";
import { usePushOnce } from "@/hooks/usePushOnce";
import type { ServiceDetail } from "@/types/api";

/** "Track technician" – shown only when the API lists `track` for this person (the live-location window is open). */
export function TrackButton({ service }: { service: Pick<ServiceDetail, "id" | "allowedActions"> }) {
  const open = usePushOnce();
  if (!service.allowedActions.includes("track")) return null;
  return (
    <Button
      label="Track technician"
      accessibilityLabel="Track technician on a map"
      onPress={() => open(`/client/service/${service.id}/track`)}
    />
  );
}
