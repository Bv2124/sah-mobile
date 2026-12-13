import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useCompleteService, useResumeService, useStartService } from "@/hooks/useServices";
import type { ServiceDetail } from "@/types/api";
import { hasActions, planActions, type PrimaryAction, type SecondaryAction } from "./actionPlan";
import { RequestSheet, type RequestKind } from "./RequestSheet";

interface Props {
  service: ServiceDetail;
  /** Where this role's service screens live; the pre-work and post-work checks open under it. */
  basePath: "/technician" | "/trainee";
}

const PRIMARY_LABELS: Record<PrimaryAction, string> = {
  start: "Start work",
  "pre-check": "Pre-work check",
  "post-check": "Post-work check",
  complete: "Complete service",
  resume: "Resume service",
};

const REQUESTS: Record<SecondaryAction, { kind: RequestKind; label: string }> = {
  "request-hold": { kind: "hold", label: "Ask to pause" },
  "request-cancel": { kind: "cancel", label: "Ask to cancel" },
  "request-co-tech": { kind: "co-tech", label: "Ask for a co-technician" },
};

const REQUEST_KINDS: readonly RequestKind[] = ["hold", "cancel", "co-tech"];

/** A second tap on a check button within this time is ignored, so a double tap doesn't open the screen twice. */
const OPEN_COOLDOWN_MS = 800;

/**
 * The buttons for the next step of the service day, for the technician leading the service. Which buttons show comes
 * from the API (see planActions); a pressed button waits for the API's answer and says so, and any message the API
 * gives is shown right under the buttons. Shows nothing when there is nothing to do.
 */
export function ActionBar({ service, basePath }: Props) {
  const router = useRouter();
  const start = useStartService(service.id);
  const complete = useCompleteService(service.id);
  const resume = useResumeService(service.id);
  const [sheet, setSheet] = useState<RequestKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastOpened = useRef(0);

  const plan = planActions(service);
  if (!hasActions(plan)) return null;

  // While one button waits for the API, every button is off, so nothing can be sent twice.
  const busy = start.isPending || complete.isPending || resume.isPending;

  const run = async (send: () => Promise<unknown>) => {
    setError(null);
    try {
      await send();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const openCheck = (screen: "pre-check" | "post-check") => {
    const now = Date.now();
    if (now - lastOpened.current < OPEN_COOLDOWN_MS) return;
    lastOpened.current = now;
    router.push(`${basePath}/service/${service.id}/${screen}`);
  };

  const confirmComplete = () => {
    Alert.alert("Complete this service?", "Make sure the work is finished. This can't be undone.", [
      { text: "Not yet", style: "cancel" },
      { text: "Yes, complete", onPress: () => void run(() => complete.mutateAsync()) },
    ]);
  };

  const onPress: Record<PrimaryAction, () => void> = {
    start: () => void run(() => start.mutateAsync()),
    "pre-check": () => openCheck("pre-check"),
    "post-check": () => openCheck("post-check"),
    complete: confirmComplete,
    resume: () => void run(() => resume.mutateAsync()),
  };
  const waiting: Partial<Record<PrimaryAction, boolean>> = {
    start: start.isPending,
    complete: complete.isPending,
    resume: resume.isPending,
  };

  return (
    <View style={styles.bar}>
      {plan.primary.map((action) => (
        <Button key={action} label={PRIMARY_LABELS[action]} onPress={onPress[action]} loading={waiting[action] === true} disabled={busy} />
      ))}

      {error ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      {plan.secondary.length > 0 ? (
        <View style={styles.group}>
          <Text variant="title" accessibilityRole="header">
            Need something else?
          </Text>
          {plan.secondary.map((action) => (
            <Button
              key={action}
              label={REQUESTS[action].label}
              variant="secondary"
              onPress={() => setSheet(REQUESTS[action].kind)}
              disabled={busy}
            />
          ))}
        </View>
      ) : null}

      {REQUEST_KINDS.map((kind) => (
        <RequestSheet
          key={kind}
          kind={kind}
          serviceId={service.id}
          serviceCode={service.code}
          visible={sheet === kind}
          onClose={() => setSheet(null)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: spacing.md },
  group: { gap: spacing.sm },
});
