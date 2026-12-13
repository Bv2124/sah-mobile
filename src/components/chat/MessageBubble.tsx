import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { MIN_TOUCH, colors, radius, spacing } from "@/constants/theme";
import { bubbleLabel, bubbleTime, roleLabel } from "./chatText";
import type { ThreadItem } from "./threadModel";

interface Props {
  item: ThreadItem;
  /** The signed-in person: their own messages are drawn on the right. */
  myId: string | undefined;
  onRetry: (clientMessageId: string) => void;
  onDismiss: (clientMessageId: string) => void;
}

/** One message. Status is always written in words ("Sending…", "Not sent"), never only a colour. */
export function MessageBubble({ item, myId, onRetry, onDismiss }: Props) {
  const label = bubbleLabel(item, myId);

  if (item.kind === "pending") {
    const { pending } = item;
    const failed = pending.state === "failed";
    return (
      <View style={styles.rowMine}>
        <View accessible accessibilityLabel={label} style={[styles.bubble, styles.mine, failed ? styles.failed : null]}>
          <Text style={styles.mineText}>{pending.body}</Text>
          <Text variant="small" style={failed ? styles.failedText : styles.mineMeta}>
            {failed ? `Not sent. ${pending.error ?? ""}`.trim() : "Sending…"}
          </Text>
        </View>
        {failed ? (
          <View style={styles.actions}>
            {pending.retryable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry sending this message"
                onPress={() => onRetry(pending.clientMessageId)}
                style={styles.action}
              >
                <Text variant="label" style={styles.actionText}>
                  Retry
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove this message"
              onPress={() => onDismiss(pending.clientMessageId)}
              style={styles.action}
            >
              <Text variant="label" style={styles.actionText}>
                Remove
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  const { message } = item;
  const mine = message.senderId === myId;
  return (
    <View style={mine ? styles.rowMine : styles.rowTheirs}>
      <View accessible accessibilityLabel={label} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        {mine ? null : (
          <Text variant="label" style={styles.sender}>
            {message.senderName} · {roleLabel(message.senderRole)}
          </Text>
        )}
        <Text style={mine ? styles.mineText : styles.theirsText}>{message.body}</Text>
        <Text variant="small" style={mine ? styles.mineMeta : undefined}>
          {bubbleTime(message.createdAt)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowMine: { alignItems: "flex-end", gap: spacing.xs },
  rowTheirs: { alignItems: "flex-start" },
  bubble: { maxWidth: "85%", borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 },
  mine: { backgroundColor: colors.teal },
  theirs: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.lightSage },
  failed: { borderWidth: 2, borderColor: colors.heart },
  mineText: { color: colors.white },
  theirsText: { color: colors.text },
  mineMeta: { color: colors.paper },
  failedText: { color: colors.white, fontWeight: "600" },
  sender: { color: colors.teal },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, paddingHorizontal: spacing.md, justifyContent: "center" },
  actionText: { color: colors.teal },
});
