import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Card, Checkbox, ErrorState, Loading, Text, TextField } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useChecklistDraft } from "@/hooks/useChecklistDraft";
import { useMeta } from "@/hooks/useMeta";
import { useSaveChecklist } from "@/hooks/useServices";
import type { ChecklistPhase } from "@/types/api";
import {
  EMPTY_DRAFT,
  HOME_NOTE_MAX,
  ITEM_NOTE_MAX,
  NO_ERRORS,
  fieldErrorsFromApi,
  formMessage,
  hasChecklistErrors,
  showsNoteField,
  toChecklistInput,
  validateChecklist,
  type ChecklistDraft,
  type ChecklistErrors,
} from "@/utils/checklist";

interface Props {
  serviceId: string;
  phase: ChecklistPhase;
  /** Called once the check has been saved. */
  onSaved: () => void;
}

const COPY: Record<ChecklistPhase, { intro: string; submit: string }> = {
  PRE: {
    intro: "Check each item before you begin the service. Add a note for anything you didn't tick.",
    submit: "Save pre-work check",
  },
  POST: {
    intro: "Check each item again now the service is done. Add a note for anything you didn't tick.",
    submit: "Save post-work check",
  },
};

/**
 * The pre-work or post-work check. The items come from the checklist template (the same for both). Each one is ticked
 * or not, with an optional note; the pre-work check also needs a few words on the home condition, and the post-work check
 * needs a note for every item that isn't ticked. Mistakes show next to the field they belong to.
 */
export function ChecklistForm({ serviceId, phase, onSaved }: Props) {
  const meta = useMeta();
  const save = useSaveChecklist(serviceId);
  const [draft, setDraft] = useState<ChecklistDraft>(EMPTY_DRAFT);
  /** Items whose "Add a note" was tapped, so their note box stays even while empty. */
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  /** Once Save has been pressed, mistakes are shown (and go away as they are fixed). */
  const [submitted, setSubmitted] = useState(false);
  /** What the API said about the last save. It is out of date as soon as anything is edited. */
  const [apiErrors, setApiErrors] = useState<ChecklistErrors | null>(null);
  // A half-filled check is kept on the phone, so closing the app (or the phone dying) doesn't lose it.
  const saved = useChecklistDraft(serviceId, phase, (restored) => {
    setDraft(restored);
    // Items that already have a note keep their note box open.
    setAsked(Object.fromEntries(Object.entries(restored.notes).filter(([, note]) => note.length > 0).map(([key]) => [key, true])));
  });
  const { onChange: saveDraft } = saved;
  useEffect(() => {
    if (saved.ready) saveDraft(draft);
  }, [draft, saved.ready, saveDraft]);

  if (meta.isPending || !saved.ready) return <Loading label="Loading the checklist…" />;
  if (meta.isError) return <ErrorState message={errorMessage(meta.error)} onRetry={() => void meta.refetch()} />;

  const template = meta.data.checklistTemplate;
  const errors = apiErrors ?? (submitted ? validateChecklist(phase, template, draft) : NO_ERRORS);
  const message = formMessage(errors);

  const edit = (change: (current: ChecklistDraft) => ChecklistDraft) => {
    setDraft(change);
    setApiErrors(null);
  };

  const submit = async () => {
    Keyboard.dismiss();
    setApiErrors(null);
    setSubmitted(true);
    if (hasChecklistErrors(validateChecklist(phase, template, draft))) return;
    try {
      await save.mutateAsync(toChecklistInput(phase, template, draft));
    } catch (error) {
      setApiErrors(fieldErrorsFromApi(error, template.map((item) => item.key)));
      return;
    }
    await saved.clear(); // the check is saved (or waiting to sync): the draft is no longer needed
    onSaved();
  };

  return (
    <View style={styles.form}>
      <Text variant="small">{COPY[phase].intro}</Text>

      {template.map((item) => {
        const checked = draft.checked[item.key] === true;
        const note = draft.notes[item.key] ?? "";
        const error: string | undefined = errors.items[item.key];
        const requested = asked[item.key] === true;
        const noteRequired = phase === "POST" && !checked;
        return (
          <Card key={item.key}>
            <Checkbox
              label={item.label}
              checked={checked}
              statusText={checked ? "Done" : "Not done"}
              onChange={(value) => edit((current) => ({ ...current, checked: { ...current.checked, [item.key]: value } }))}
            />
            {showsNoteField({ checked, note, asked: requested, hasError: error !== undefined }) ? (
              <TextField
                label={noteRequired ? "Add a note (required)" : "Add a note (optional)"}
                accessibilityLabel={`${noteRequired ? "Add a note (required)" : "Add a note (optional)"} for ${item.label}`}
                value={note}
                onChangeText={(text) => edit((current) => ({ ...current, notes: { ...current.notes, [item.key]: text } }))}
                multiline
                maxLength={ITEM_NOTE_MAX}
                autoFocus={requested}
                error={error}
                style={styles.multiline}
              />
            ) : (
              <Button
                label="Add a note"
                variant="ghost"
                accessibilityLabel={`Add a note for ${item.label}`}
                onPress={() => setAsked((current) => ({ ...current, [item.key]: true }))}
                style={styles.addNote}
              />
            )}
          </Card>
        );
      })}

      {phase === "PRE" ? (
        <Card>
          <TextField
            label="How is the home? (required)"
            hint="Note anything unusual about the home, even if all is fine."
            value={draft.homeConditionNote}
            onChangeText={(text) => edit((current) => ({ ...current, homeConditionNote: text }))}
            multiline
            maxLength={HOME_NOTE_MAX}
            error={errors.homeConditionNote}
            style={styles.multiline}
          />
        </Card>
      ) : null}

      {message ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      <Button label={COPY[phase].submit} onPress={() => void submit()} loading={save.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  multiline: { minHeight: 72, textAlignVertical: "top" },
  addNote: { alignSelf: "flex-start", paddingHorizontal: spacing.sm },
});
