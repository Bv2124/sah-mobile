import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Card, Text } from "@/components/ui";
import { useMeta } from "@/hooks/useMeta";
import { useApproveRequest, useDeclineRequest } from "@/hooks/useRequests";
import type { PendingRequest, ServiceDetail } from "@/types/api";
import { labelOf } from "@/utils/meta";
import { waitingMessage } from "./pendingText";

/** The client's card for one pause request: the reason, and the buttons the API allows. Nothing is asked twice. */
function PauseRequestCard({ service, request }: { service: ServiceDetail; request: PendingRequest }) {
  const approve = useApproveRequest(service.id);
  const decline = useDeclineRequest(service.id);
  const [error, setError] = useState<string | null>(null);

  // Both buttons wait while one answer is on its way, so a double tap can't answer twice.
  const busy = approve.isPending || decline.isPending;
  const canApprove = service.allowedActions.includes("approve-hold");
  const canDecline = service.allowedActions.includes("decline-hold");

  const answer = async (send: () => Promise<unknown>) => {
    setError(null);
    try {
      await send();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Card>
      <Text variant="title" accessibilityRole="header">
        Your technician asks to pause the service
      </Text>
      {request.reason ? (
        <View accessible accessibilityLabel={`Reason: ${request.reason}`}>
          <Text variant="small">Reason</Text>
          <Text variant="body">{request.reason}</Text>
        </View>
      ) : null}
      <Text variant="small">If you approve, the service is on hold until your technician resumes it.</Text>
      {canApprove ? (
        <Button
          label="Approve pause"
          onPress={() => void answer(() => approve.mutateAsync({ requestId: request.id }))}
          loading={approve.isPending}
          disabled={busy}
        />
      ) : null}
      {canDecline ? (
        <Button
          label="Decline"
          variant="secondary"
          onPress={() => void answer(() => decline.mutateAsync({ requestId: request.id }))}
          loading={decline.isPending}
          disabled={busy}
        />
      ) : null}
      {error ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

/**
 * Requests on this service that are waiting for an answer. The client sees a pause request with Approve and Decline;
 * the person leading the service sees a read-only note saying who the request is waiting for. Nothing when none are
 * waiting, and nothing for a co-technician.
 */
export function PendingRequests({ service }: { service: ServiceDetail }) {
  const { data: meta } = useMeta();
  // A co-technician sees no requests (docs/SPEC.md §6): the API sends none, and a copy saved before that rule shows none either.
  if (service.pendingRequests.length === 0 || service.myRole === "CO_TECH") return null;

  if (service.myRole === "CLIENT") {
    // A client only ever answers pause requests.
    const pauses = service.pendingRequests.filter((request) => request.type === "HOLD");
    if (pauses.length === 0) return null;
    return (
      <>
        {pauses.map((request) => (
          <PauseRequestCard key={request.id} service={service} request={request} />
        ))}
      </>
    );
  }

  const viewerIsLead = service.myRole === "PRIMARY";
  return (
    <Card>
      <Text variant="title" accessibilityRole="header">
        Waiting for an answer
      </Text>
      {service.pendingRequests.map((request) => (
        <Text key={request.id} variant="body">
          {waitingMessage(request, viewerIsLead, labelOf(meta?.cancelReasons, request.cancelReason))}
        </Text>
      ))}
    </Card>
  );
}
