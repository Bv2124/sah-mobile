import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, ErrorState, Loading, Text } from "@/components/ui";
import { MIN_TOUCH, colors, fontSize, radius, spacing } from "@/constants/theme";
import { useChatThread } from "@/hooks/useChat";
import { useConnectionStatus } from "@/realtime/hooks";
import { CHAT_CLOSED_NOTICE, CHAT_MAX, NO_HISTORY_TEXT, NO_MESSAGES_TEXT, OFFLINE_CHAT_NOTICE, canSend, counterText, dayDivider } from "./chatText";
import { MessageBubble } from "./MessageBubble";
import type { ThreadItem } from "./threadModel";

/** How far from the bottom still counts as "reading the latest messages". */
const STICK_DISTANCE = 80;

const timeOf = (item: ThreadItem): string => (item.kind === "message" ? item.message.createdAt : item.pending.createdAt);

interface Props {
  serviceId: string;
  /** From the service's `allowedActions` (it has `chat`). False: the conversation stays readable, but nobody can add to it. */
  canWrite: boolean;
}

/**
 * The chat of one service: the history, new messages as they arrive, and a box to write in. Shared by the client,
 * technician and trainee screens. Messages show as "Sending…" until the server confirms them, and a failed one can be
 * sent again without ever being posted twice.
 */
export function ChatThread({ serviceId, canWrite }: Props) {
  const { user } = useAuth();
  const status = useConnectionStatus();
  const chat = useChatThread(serviceId);
  const [text, setText] = useState("");
  const listRef = useRef<FlatList<ThreadItem>>(null);
  const [following, setFollowing] = useState(true);
  // The newest message the person has had in view. A newer one at the end, while they are reading further up, is "unseen".
  const [seenKey, setSeenKey] = useState<string | undefined>(undefined);

  // A new message at the end: follow it if the person is reading the latest; otherwise "New message ↓" is offered.
  const lastKey = chat.thread.at(-1)?.key;
  const unseen = !following && lastKey !== undefined && lastKey !== seenKey;
  const handledKey = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Only a different last message should do this – not the person scrolling.
    if (lastKey === undefined || handledKey.current === lastKey) return;
    handledKey.current = lastKey;
    if (following) listRef.current?.scrollToEnd({ animated: true });
  }, [lastKey, following]);

  if (chat.isPending) return <Loading label="Loading messages…" />;
  if (chat.isError && chat.thread.length === 0) {
    return <ErrorState message={errorMessage(chat.error)} onRetry={() => void chat.refetch()} />;
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const atBottom = contentSize.height - layoutMeasurement.height - contentOffset.y < STICK_DISTANCE;
    setFollowing(atBottom);
    if (atBottom) setSeenKey(lastKey);
  };

  const submit = () => {
    if (!canSend(text)) return;
    chat.send(text);
    setText("");
    setFollowing(true);
  };

  const counter = counterText(text.length);

  return (
    <View style={styles.flex}>
      {status === "offline" ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
          <Text variant="label" style={styles.noticeText}>
            {OFFLINE_CHAT_NOTICE}
          </Text>
        </View>
      ) : status === "connecting" ? (
        <Text variant="small" accessibilityLiveRegion="polite" style={styles.connecting}>
          Connecting…
        </Text>
      ) : null}

      <FlatList
        ref={listRef}
        style={styles.flex}
        contentContainerStyle={styles.list}
        data={chat.thread}
        keyExtractor={(item) => item.key}
        onScroll={onScroll}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          chat.hasEarlier ? (
            <Button label="Show earlier messages" variant="secondary" loading={chat.loadingEarlier} onPress={chat.loadEarlier} />
          ) : chat.thread.length === 0 ? (
            <Text variant="small" style={styles.empty}>
              {canWrite ? NO_MESSAGES_TEXT : NO_HISTORY_TEXT}
            </Text>
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const heading = dayDivider(timeOf(item), index > 0 ? timeOf(chat.thread[index - 1]!) : null);
          return (
            <View style={styles.item}>
              {heading ? (
                <Text variant="label" style={styles.day} accessibilityRole="header">
                  {heading}
                </Text>
              ) : null}
              <MessageBubble item={item} myId={user?.id} onRetry={chat.retry} onDismiss={chat.dismiss} />
            </View>
          );
        }}
      />

      {unseen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New message. Go to the newest message"
          onPress={() => {
            listRef.current?.scrollToEnd({ animated: true });
            setFollowing(true);
            setSeenKey(lastKey);
          }}
          style={styles.jump}
        >
          <Text variant="label" style={styles.jumpText}>
            New message ↓
          </Text>
        </Pressable>
      ) : null}

      {canWrite ? (
        <View style={styles.composer}>
          <View style={styles.inputWrap}>
            <TextInput
              accessibilityLabel="Write a message"
              accessibilityHint={counter ? `${text.length} of ${CHAT_MAX} characters used` : undefined}
              placeholder="Write a message"
              placeholderTextColor={colors.textMuted}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={CHAT_MAX}
              style={styles.input}
            />
            {counter ? (
              <Text variant="small">
                {counter}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend(text) }}
            disabled={!canSend(text)}
            onPress={submit}
            style={[styles.send, !canSend(text) ? styles.sendOff : null]}
          >
            <Text variant="label" style={[styles.sendText, !canSend(text) ? { color: colors.ink } : null]}>
              Send
            </Text>
          </Pressable>
        </View>
      ) : (
        <Card>
          <Text variant="body" accessibilityRole="alert">
            {CHAT_CLOSED_NOTICE}
          </Text>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  item: { gap: spacing.sm },
  day: { textAlign: "center", color: colors.textMuted },
  empty: { textAlign: "center", paddingVertical: spacing.xl },
  notice: { backgroundColor: colors.beige, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  noticeText: { color: colors.ink },
  connecting: { textAlign: "center", paddingVertical: spacing.xs },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.lightSage,
    backgroundColor: colors.paper,
  },
  inputWrap: { flex: 1, gap: 2 },
  input: {
    minHeight: MIN_TOUCH,
    maxHeight: 140,
    borderWidth: 1,
    borderColor: colors.teal,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.body,
    color: colors.text,
  },
  send: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH + 16,
    borderRadius: radius.md,
    backgroundColor: colors.teal,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  sendOff: { backgroundColor: colors.lightSage },
  sendText: { color: colors.white, fontSize: fontSize.body },
  jump: {
    alignSelf: "center",
    marginBottom: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    justifyContent: "center",
  },
  jumpText: { color: colors.white },
});
