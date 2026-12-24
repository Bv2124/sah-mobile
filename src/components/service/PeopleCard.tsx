import Ionicons from "@expo/vector-icons/Ionicons";
import { Alert, Linking, Pressable, StyleSheet, View } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { Card, Text } from "@/components/ui";
import { MIN_TOUCH, colors, radius, spacing } from "@/constants/theme";
import type { ServiceDetail } from "@/types/api";
import { telUrl } from "@/utils/links";
import { canOfferCall } from "./closedService";

interface Person {
  id: string;
  name: string;
  phone: string;
  role: string;
}

const person = (who: { id: string; name: string; phone: string }, role: string): Person => ({
  id: who.id,
  name: who.name,
  phone: who.phone,
  role,
});

/** Opens the phone's dialler. If that can't be done the number is still on the card, so it can be dialled by hand. */
function CallButton({ name, phone }: { name: string; phone: string }) {
  const call = () => {
    void Linking.openURL(telUrl(phone)).catch(() => {
      Alert.alert("Couldn't start the call", `Please dial ${phone} from your phone's keypad.`);
    });
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Call ${name}`}
      onPress={call}
      style={({ pressed }) => [styles.call, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons name="call-outline" size={20} color={colors.teal} />
      <Text variant="label" style={styles.callText}>
        Call
      </Text>
    </Pressable>
  );
}

/**
 * Who is on this service, each with a Call button: the client, the technician leading (unless that is you)
 * and the co-technicians. You are never listed to call yourself. A completed or cancelled service has no Call buttons, and
 * a number the API has hidden ("Hidden after the visit") is shown as that text and never dialled.
 */
export function PeopleCard({ service }: { service: ServiceDetail }) {
  const { user } = useAuth();
  const lead = service.myRole !== "PRIMARY" ? service.primary : null;
  const people = [
    person(service.client, "Client"),
    ...(lead ? [person(lead, "Technician leading")] : []),
    ...service.coTechs.map((tech) => person(tech, "Co-technician")),
  ].filter((p) => p.id !== user?.id);

  return (
    <Card>
      <Text variant="title" accessibilityRole="header">People</Text>
      {people.map((p, index) => (
        <View key={`${p.role}-${p.id}`} style={[styles.person, index > 0 ? styles.divider : null]}>
          <View style={styles.who} accessible accessibilityLabel={`${p.name}, ${p.role}, phone ${p.phone}`}>
            <Text variant="body" style={styles.name}>
              {p.name}
            </Text>
            <Text variant="small">{p.role}</Text>
            <Text variant="small">{p.phone}</Text>
          </View>
          {canOfferCall(service.status, p.phone) ? <CallButton name={p.name} phone={p.phone} /> : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lightSage, paddingTop: spacing.sm },
  who: { flex: 1 },
  name: { fontWeight: "600" },
  call: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.sage,
    backgroundColor: colors.white,
  },
  callText: { color: colors.teal },
});
