import { useLocalSearchParams } from "expo-router";
import { TrackView } from "@/components/track/TrackView";

/** Track the technician on a map, from 2 hours before the start (shared screen logic: src/components/track). */
export default function ClientTrack() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TrackView serviceId={id ?? ""} />;
}
