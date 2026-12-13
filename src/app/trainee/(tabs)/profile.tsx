import { AvailabilityLink } from "@/components/availability/AvailabilityLink";
import { ProfileView } from "@/components/ProfileView";
import { PromotionCard } from "@/components/training/PromotionCard";

export default function ProfileTab() {
  return <ProfileView
      extra={
        <>
          <AvailabilityLink role="trainee" />
          <PromotionCard />
        </>
      }
    />;
}
