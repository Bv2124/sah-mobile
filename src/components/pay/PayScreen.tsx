import { useRouter } from "expo-router";
import { useEffect, useReducer } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { errorMessage, isApiError } from "@/api/errors";
import { Button, Card, EmptyState, Loading, Screen, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useCreatePaymentOrder, useVerifyPayment } from "@/hooks/usePayments";
import { formatRupees } from "@/utils/money";
import type { CheckoutEvent } from "./checkoutProtocol";
import { initialPayState, isRetryableError, payReducer, type PayState } from "./payFlow";
import { RazorpayCheckout } from "./RazorpayCheckout";

/** Said out loud when the payment ends here: these screens replace the spinner, so nothing else announces them. */
const OUTCOME_WORDS: Partial<Record<PayState["step"], string>> = {
  paid: "Payment received",
  declined: "Payment not completed",
  cancelled: "Payment not completed",
  unavailable: "There's a problem with this payment",
  "confirm-failed": "We're still confirming your payment",
};

const retryable = (error: unknown): boolean => isApiError(error) && isRetryableError(error.code);

/**
 * Paying for one service, start to finish: ask S@H for the order, open the checkout, then tell S@H what happened.
 * The steps and what each allows are in ./payFlow.ts; this only shows the current one.
 *
 * If the payment goes through but S@H can't be reached to confirm it, the proof is kept and "Try again" repeats only the
 * confirmation – nobody is asked to pay twice.
 */
export function PayScreen({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(payReducer, initialPayState);
  const { mutate: makeOrder } = useCreatePaymentOrder(serviceId);
  const { mutate: confirm } = useVerifyPayment(serviceId);

  // Step "starting": get the order (on opening, and again on "Try again" when it couldn't be made).
  const starting = state.step === "starting";
  useEffect(() => {
    if (!starting) return;
    makeOrder(undefined, {
      onSuccess: (order) => dispatch({ type: "order-ready", order }),
      onError: (error) => dispatch({ type: "order-failed", message: errorMessage(error), retryable: retryable(error) }),
    });
  }, [starting, makeOrder]);

  // Step "confirming": tell S@H what the checkout returned. The proof is the same on every retry.
  const proof = state.step === "confirming" ? state.proof : null;
  useEffect(() => {
    if (proof === null) return;
    confirm(proof, {
      onSuccess: () => dispatch({ type: "confirm-done" }),
      onError: (error) => dispatch({ type: "confirm-failed", message: errorMessage(error), retryable: retryable(error) }),
    });
  }, [proof, confirm]);

  const onCheckoutEvent = (event: CheckoutEvent) => dispatch({ type: "checkout-event", event });
  const back = () => router.back();

  useEffect(() => {
    const words = OUTCOME_WORDS[state.step];
    if (words) AccessibilityInfo.announceForAccessibility(words);
  }, [state.step]);

  switch (state.step) {
    case "starting":
      return <Loading label="Getting your payment ready…" />;

    case "checkout":
      return (
        <Screen scroll={false} edges={["left", "right", "bottom"]} contentStyle={styles.checkout}>
          <Text variant="small" accessibilityLiveRegion="polite">
            {`Paying ${formatRupees(state.order.amountPaise)} for ${state.order.serviceCode}`}
          </Text>
          <RazorpayCheckout order={state.order} onEvent={onCheckoutEvent} />
        </Screen>
      );

    case "confirming":
      return <Loading label="Confirming your payment… Please keep the app open." />;

    case "confirm-failed":
      return (
        <Screen edges={["left", "right"]}>
          <Card>
            <Text variant="title" accessibilityRole="header">{"We're still confirming your payment"}</Text>
            <Text variant="body">
              {"Your payment went through, but we couldn't confirm it with S@H just yet. Please try again – you won't be charged twice."}
            </Text>
            <Text variant="small">{state.message}</Text>
            <Button label="Try again" onPress={() => dispatch({ type: "retry-confirm" })} />
          </Card>
        </Screen>
      );

    case "paid":
      return (
        <Screen edges={["left", "right"]} contentStyle={styles.centered}>
          <EmptyState
            icon="checkmark-circle-outline"
            title="Payment received"
            message={`Thank you! We received ${formatRupees(state.order.amountPaise)} for ${state.order.serviceCode}.`}
            actionLabel="Back to your service"
            onAction={back}
          />
        </Screen>
      );

    case "declined":
    case "cancelled":
      return (
        <Screen edges={["left", "right"]} contentStyle={styles.centered}>
          <EmptyState
            icon="card-outline"
            title="Payment not completed"
            message={state.step === "declined" ? state.message : "You closed the payment page before paying."}
            actionLabel="Try again"
            onAction={() => dispatch({ type: "reopen" })}
          />
          <View style={styles.below}>
            <Button label="Back to your service" variant="secondary" onPress={back} />
          </View>
        </Screen>
      );

    case "unavailable":
      return (
        <Screen edges={["left", "right"]} contentStyle={styles.centered}>
          <EmptyState
            icon="card-outline"
            title="There's a problem with this payment"
            message={state.message}
            {...(state.canRestart ? { actionLabel: "Try again", onAction: () => dispatch({ type: "restart" }) } : {})}
          />
          <View style={styles.below}>
            <Button label="Back to your service" variant="secondary" onPress={back} />
          </View>
        </Screen>
      );
  }
}

const styles = StyleSheet.create({
  checkout: { flex: 1, gap: spacing.sm },
  centered: { flexGrow: 1, justifyContent: "center" },
  below: { paddingHorizontal: spacing.xl },
});
