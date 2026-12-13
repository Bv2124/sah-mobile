import { useState } from "react";
import { ActivityIndicator, Keyboard, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, OptionPicker, Text, TextField } from "@/components/ui";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useRequestCancel, useRequestCoTech, useRequestHold } from "@/hooks/useServices";
import {
  EMPTY_REQUEST_VALUES,
  HOLD_REASON_MAX,
  REQUEST_NOTE_MAX,
  cancelInput,
  coTechInput,
  hasFieldErrors,
  holdInput,
  requestErrors,
  validateRequest,
  withoutErrors,
  type RequestFieldErrors,
  type RequestKind,
  type RequestValues,
} from "./requestForm";

export type { RequestKind } from "./requestForm";

interface Props {
  kind: RequestKind;
  serviceId: string;
  serviceCode: string;
  visible: boolean;
  onClose: () => void;
}

const TITLES: Record<RequestKind, string> = {
  hold: "Ask the client to pause",
  cancel: "Ask to cancel this service",
  "co-tech": "Ask for a co-technician",
};

/** One plain sentence on who decides and what happens meanwhile. */
const INTROS: Record<RequestKind, (serviceCode: string) => string> = {
  hold: (code) => `Your client decides. ${code} stays in progress until they answer.`,
  cancel: (code) => `A coordinator decides about ${code}. Until they answer, nothing changes.`,
  "co-tech": (code) => `A coordinator decides who can help with ${code}.`,
};

interface CountedFieldProps {
  label: string;
  hint?: string;
  value: string;
  max: number;
  error?: string;
  onChangeText: (text: string) => void;
}

/** A multi-line text field with a "12/300" counter under it. The counter is part of the field, not a live region. */
function CountedField({ label, hint, value, max, error, onChangeText }: CountedFieldProps) {
  return (
    <View style={styles.field}>
      <TextField
        label={label}
        hint={hint}
        value={value}
        onChangeText={onChangeText}
        multiline
        maxLength={max}
        error={error}
        style={styles.multiline}
      />
      <Text variant="small" style={styles.count} accessibilityLabel={`${value.length} of ${max} characters used`}>
        {value.length} of {max}
      </Text>
    </View>
  );
}

/**
 * The sheet for the three things a technician can ask for: pause the service (the client answers), cancel it or add a
 * co-technician (a coordinator answers). The API's messages are shown as they come. What was typed is kept if the
 * sheet is closed by accident, and cleared once the request has been sent.
 */
export function RequestSheet({ kind, serviceId, serviceCode, visible, onClose }: Props) {
  const { data: meta, isError: metaFailed, error: metaError, refetch: refetchMeta } = useMeta();
  const hold = useRequestHold(serviceId);
  const cancel = useRequestCancel(serviceId);
  const coTech = useRequestCoTech(serviceId);
  const [values, setValues] = useState<RequestValues>(EMPTY_REQUEST_VALUES);
  const [fieldErrors, setFieldErrors] = useState<RequestFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const sending = hold.isPending || cancel.isPending || coTech.isPending;
  const reasons = meta?.cancelReasons ?? [];
  const noteRequired = reasons.find((reason) => reason.value === values.cancelReason)?.noteRequired ?? false;
  // Asking to cancel needs the list of reasons from /meta.
  const canSend = kind !== "cancel" || meta !== undefined;

  const edit = (field: keyof RequestValues, text: string) => {
    setValues((current) => ({ ...current, [field]: text }));
    // Typing is the answer to that field's message. A new reason may also change whether a note is needed.
    setFieldErrors((current) => (field === "cancelReason" ? withoutErrors(current, "cancelReason", "note") : withoutErrors(current, field)));
  };

  const dismiss = () => {
    setFieldErrors({});
    setFormError(null);
    onClose();
  };

  const submit = async () => {
    setFormError(null);
    const errors = validateRequest(kind, values, reasons);
    setFieldErrors(errors);
    if (hasFieldErrors(errors)) return;
    Keyboard.dismiss();
    try {
      if (kind === "hold") await hold.mutateAsync(holdInput(values));
      else if (kind === "cancel") await cancel.mutateAsync(cancelInput(values));
      else await coTech.mutateAsync(coTechInput(values));
      setValues(EMPTY_REQUEST_VALUES);
      onClose();
    } catch (error) {
      const failure = requestErrors(kind, error);
      setFieldErrors(failure.fieldErrors);
      setFormError(failure.message);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={dismiss} dismissible={!sending}>
      <Text variant="heading">{TITLES[kind]}</Text>
      <Text variant="small">{INTROS[kind](serviceCode)}</Text>

      {kind === "hold" ? (
        <CountedField
          label="Why do you need to pause?"
          hint="Your client sees this reason."
          value={values.reason}
          max={HOLD_REASON_MAX}
          error={fieldErrors.reason}
          onChangeText={(text) => edit("reason", text)}
        />
      ) : null}

      {kind === "cancel" ? (
        <>
          {meta ? (
            <OptionPicker
              label="Reason for cancelling"
              options={reasons}
              value={values.cancelReason}
              onChange={(value) => edit("cancelReason", value)}
              error={fieldErrors.cancelReason}
            />
          ) : metaFailed ? (
            <View style={styles.failure}>
              <Text variant="error" accessibilityLiveRegion="polite">
                {errorMessage(metaError)}
              </Text>
              <Button label="Try again" variant="secondary" onPress={() => void refetchMeta()} />
            </View>
          ) : (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.teal} accessibilityLabel="Loading the reasons" />
              <Text variant="small">Loading the reasons…</Text>
            </View>
          )}
          <CountedField
            label={noteRequired ? "Note (required)" : "Note (optional)"}
            value={values.note}
            max={REQUEST_NOTE_MAX}
            error={fieldErrors.note}
            onChangeText={(text) => edit("note", text)}
          />
        </>
      ) : null}

      {kind === "co-tech" ? (
        <CountedField
          label="Note for the coordinator (optional)"
          hint="For example, what kind of help you need."
          value={values.note}
          max={REQUEST_NOTE_MAX}
          error={fieldErrors.note}
          onChangeText={(text) => edit("note", text)}
        />
      ) : null}

      {formError ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}
      <Button label="Send request" onPress={() => void submit()} loading={sending} disabled={!canSend} />
      <Button label="Not now" variant="ghost" onPress={dismiss} disabled={sending} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  count: { alignSelf: "flex-end" },
  loading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  failure: { gap: spacing.sm },
});
