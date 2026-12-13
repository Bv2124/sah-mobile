import { AvailabilityLink } from "@/components/availability/AvailabilityLink";
import { ProfileView } from "@/components/ProfileView";
import { TrainingHistory } from "@/components/training/TrainingHistory";

export default function ProfileTab() {
  return <ProfileView
      extra={
        <>
          <AvailabilityLink role="technician" />
          <TrainingHistory />
        </>
      }
    />;
}
