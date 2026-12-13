import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage, isApiError } from "@/api/errors";
import { RatingInput } from "@/components/RatingInput";
import { ServiceLoadError } from "@/components/service/ServiceDayView";
import { REVIEW_COMMENT_MAX, checkReview, commentCounter } from "@/components/service/reviewForm";
import { isNotFound, ratingText } from "@/components/service/viewHelpers";
import { Button, Card, EmptyState, Loading, Screen, Text, TextField } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useCreateReview } from "@/hooks/useReview";
import { useService } from "@/hooks/useServices";

/** The client rates the visit (1–5 stars) and may add a few words. Once sent, it is shown read-only. */
export default function ClientReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const serviceId = id ?? "";
  const router = useRouter();
  const service = useService(serviceId);
  const create = useCreateReview(serviceId);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (service.isPending) return <Loading label="Loading the service…" />;

  const s = service.data;
  if (s === undefined || isNotFound(service.error)) {
    return <ServiceLoadError error={service.error} onRetry={() => void service.refetch()} />;
  }

  // Already reviewed: show what was said, nothing to change.
  if (s.review) {
    return (
      <Screen edges={["left", "right", "bottom"]}>
        <Card>
          <Text variant="heading">Your review</Text>
          <Text variant="body" accessibilityLabel={`Your rating: ${s.review.rating} out of 5`}>
            {ratingText(s.review.rating)}
          </Text>
          {s.review.comment ? <Text variant="body">{s.review.comment}</Text> : null}
          <Text variant="small">Thank you for telling us how it went.</Text>
        </Card>
        <Button label="Back to the service" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  // Not allowed yet (the API decides: the technician must have finished the work).
  if (!s.allowedActions.includes("review")) {
    return (
      <Screen edges={["left", "right", "bottom"]} contentStyle={{ justifyContent: "center" }}>
        <EmptyState
          icon="time-outline"
          title="You can't review this yet"
          message="You can review the service once the technician has finished the work."
        />
        <Button label="Back to the service" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const submit = async () => {
    const check = checkReview(rating, comment);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setFormError(null);
    try {
      await create.mutateAsync(check.input);
      router.back(); // the service screen now shows the review
    } catch (error) {
      if (isApiError(error)) {
        if (error.fields) setErrors({ rating: error.fields.rating, comment: error.fields.comment });
        // The service changed under us (reviewed from another phone, or not finished yet): show what is true now.
        if (error.code === "ALREADY_REVIEWED" || error.code === "REVIEW_NOT_ALLOWED") void service.refetch();
      }
      setFormError(errorMessage(error));
    }
  };

  return (
    <Screen edges={["left", "right", "bottom"]}>
      <Card style={{ gap: spacing.md }}>
        <Text variant="heading">How was your service?</Text>
        <Text variant="small">{s.code}</Text>
        <RatingInput
          value={rating}
          onChange={(value) => {
            setRating(value);
            setErrors((current) => ({ ...current, rating: undefined }));
          }}
          disabled={create.isPending}
        />
        {errors.rating ? (
          <Text variant="error" accessibilityLiveRegion="polite">
            {errors.rating}
          </Text>
        ) : null}
      </Card>

      <View>
        <TextField
          label="Comment (optional)"
          hint={commentCounter(comment)}
          value={comment}
          onChangeText={(text) => {
            setComment(text);
            setErrors((current) => ({ ...current, comment: undefined }));
          }}
          error={errors.comment}
          multiline
          maxLength={REVIEW_COMMENT_MAX}
          editable={!create.isPending}
          placeholder="Tell us about your visit"
          style={{ minHeight: 96, textAlignVertical: "top" }}
        />
      </View>

      {formError ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}

      <Button label="Send review" onPress={() => void submit()} loading={create.isPending} />
    </Screen>
  );
}
