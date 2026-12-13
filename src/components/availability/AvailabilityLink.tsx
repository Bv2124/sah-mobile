import { useRouter } from "expo-router";
import { Button, Card, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";

/** On a technician's or trainee's Profile: opens the availability screen of their own role folder. */
export function AvailabilityLink({ role }: { role: "technician" | "trainee" }) {
  const router = useRouter();
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        My availability
      </Text>
      <Text variant="small">Set the days and hours you work, and any time off. You are only given services inside them.</Text>
      <Button label="Set my availability" variant="secondary" onPress={() => router.push(`/${role}/availability`)} />
    </Card>
  );
}
