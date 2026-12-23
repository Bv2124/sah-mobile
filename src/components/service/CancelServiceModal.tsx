import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { errorMessage, isApiError, isTryAgainError } from "@/api/errors";
import { Button, OptionPicker, Text, TextField } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useCancelPreview } from "@/hooks/usePayments";
import { useCancelService } from "@/hooks/useServices";
import { labelOf } from "@/utils/meta";
import { cancelPreviewView } from "./cancelPreviewText";
import { plainReasonLabel } from "./pendingText";

interface Props {
  serviceId: string;
  serviceCode: string;
  visible: boolean;
  onClose: () => void;
  /** True when the client has already paid: a fee is then kept out of the refund instead of being charged on top. */
  alreadyPaid?: boolean;
}

/**
 * Cancelling: choose a reason (note required for Other), then see what it costs and confirm. The cost comes from the API's
 * cancel-preview for the chosen reason (fetched again when the reason changes); the app never works the fee out itself.
 */
export function CancelServiceModal({ serviceId, serviceCode, visible, onClose, alreadyPaid = false }: Props) {
  const { data: meta, isError: metaFailed, error: metaError, refetch: refetchMeta } = useMeta();
  const cancel = useCancelService(serviceId);
  const [step, setStep] = useState<"reason" | "confirm">("reason");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ reason?: string; note?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = useCancelPreview(serviceId, reason, visible);

  const reasons = meta?.cancelReasons ?? [];
  const noteRequired = reasons.find((r) => r.value === reason)?.noteRequired ?? false;

  const close = () => {
    setStep("reason");
    setReason("");
    setNote("");
    setFieldErrors({});
    setFormError(null);
    setBusy(false);
    onClose();
  };

  const goToConfirm = () => {
    const errors: { reason?: string; note?: string } = {};
    if (!reason) errors.reason = "Please choose a reason.";
    if (noteRequired && !note.trim()) errors.note = "Please add a short note when the reason is Other.";
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) setStep("confirm");
  };

  const confirm = async () => {
    setFormError(null);
    setBusy(false);
    try {
      await cancel.mutateAsync({ cancelReason: reason, ...(note.trim() ? { cancelNote: note.trim() } : {}) });
      close();
    } catch (error) {
      if (isApiError(error) && error.fields) {
        setFieldErrors({ reason: error.fields.cancelReason, note: error.fields.cancelNote });
        setStep("reason");
      }
      setFormError(errorMessage(error));
      setBusy(isTryAgainError(error));
    }
  };

  // Until the preview has answered (or failed) the button can't say what it costs, so it waits; a failed preview never blocks cancelling.
  const previewPending = preview.isPending && preview.fetchStatus !== "idle";
  const view = cancelPreviewView(preview.data ?? null, alreadyPaid);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={close} />
        <View style={styles.sheet} accessibilityViewIsModal onAccessibilityEscape={close}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {step === "reason" ? (
              <>
                <Text variant="heading">Cancel {serviceCode}</Text>
                <Text variant="small">Please tell us why. This helps us improve.</Text>
                {meta ? (
                  <OptionPicker
                    label="Reason for cancelling"
                    options={reasons}
                    value={reason}
                    onChange={(v) => {
                      setReason(v);
                      setFieldErrors({});
                    }}
                    error={fieldErrors.reason}
                  />
                ) : metaFailed ? (
                  <>
                    <Text variant="error">{errorMessage(metaError)}</Text>
                    <Button label="Try again" variant="secondary" onPress={() => void refetchMeta()} />
                  </>
                ) : (
                  <Text variant="small">Loading the reasons…</Text>
                )}
                {noteRequired || note ? (
                  <TextField
                    label={noteRequired ? "Note (required)" : "Note (optional)"}
                    value={note}
                    onChangeText={setNote}
                    multiline
                    maxLength={500}
                    error={fieldErrors.note}
                    style={{ minHeight: 72, textAlignVertical: "top" }}
                  />
                ) : null}
                {formError ? <Text variant="error">{formError}</Text> : null}
                <Button label="Continue" onPress={goToConfirm} />
                <Button label="Keep my service" variant="ghost" onPress={close} />
              </>
            ) : (
              <>
                <Text variant="heading">Cancel this service?</Text>
                <Text variant="body">
                  {serviceCode} will be cancelled. Reason: {plainReasonLabel(labelOf(meta?.cancelReasons, reason))}.
                </Text>
                {previewPending ? (
                  <Text variant="small" accessibilityLiveRegion="polite">
                    Checking if a fee applies…
                  </Text>
                ) : (
                  <View style={styles.feeBox} accessibilityLiveRegion="polite">
                    <Text variant="body">{view.message}</Text>
                    {view.lines.map((line) => (
                      <Text key={line} variant="label">
                        {line}
                      </Text>
                    ))}
                  </View>
                )}
                {formError ? <Text variant="error">{formError}</Text> : null}
                {busy && formError ? <Button label="Try again" variant="secondary" onPress={() => void confirm()} disabled={cancel.isPending} /> : null}
                <Button
                  label={view.confirmLabel}
                  variant="danger"
                  onPress={() => void confirm()}
                  loading={cancel.isPending}
                  disabled={previewPending}
                />
                <Button label="Go back" variant="secondary" onPress={() => setStep("reason")} disabled={cancel.isPending} />
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: "90%",
  },
  content: { padding: spacing.lg, gap: spacing.md },
  feeBox: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.lightSage, backgroundColor: colors.white },
});
