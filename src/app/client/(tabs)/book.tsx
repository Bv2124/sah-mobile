import { zodResolver } from "@hookform/resolvers/zod";
import { randomUUID } from "expo-crypto";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Switch, View } from "react-native";
import { z } from "zod";
import { errorMessage, isApiError, isTryAgainError } from "@/api/errors";
import { FormTextField } from "@/components/FormTextField";
import { overnightMinutesText } from "@/components/service/bookingText";
import { durationText } from "@/components/training/trainingText";
import { Button, Card, DateTimeField, ErrorState, Loading, OptionPicker, Screen, Text, TextField } from "@/components/ui";
import { SEND_BOOKING_ACTION_ID } from "@/constants/features";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useCheckBooking, useCreateService, useQuote } from "@/hooks/useServices";
import type { CreateServiceInput, PaymentMode, Priority, QuoteResult, ServiceDetail, ServiceType } from "@/types/api";
import { applyApiError } from "@/utils/forms";
import { formatRupees } from "@/utils/money";
import { earliestPickableDay, formatYmd, fromYmdHm, toHm, toYmd, tomorrowYmd } from "@/utils/time";

// The form only checks that things are filled in. The API applies the booking rules and its messages are shown as they are.
const schema = z
  .object({
    type: z.string().min(1, "Choose a service type."),
    regionId: z.string().min(1, "Choose your region."),
    address: z.string().trim().min(1, "Enter the address."),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    priority: z.string().min(1, "Choose a priority."),
    careNotes: z.string().trim().min(1, "Add a few care notes for the technician.").max(1000),
    paymentMode: z.string().min(1, "Choose when you will pay."),
    serviceDate: z.string().min(1, "Choose a date."),
    startTime: z.string().min(1, "Choose a start time."),
    endTime: z.string().min(1, "Choose an end time."),
    overnight: z.boolean(),
  })
  .refine((v) => v.lat !== null && v.lng !== null, {
    path: ["lat"],
    message: "Use your current location, or type the address and tap “Find this address”.",
  });
type FormValues = z.infer<typeof schema>;

const FIELDS = ["type", "regionId", "address", "lat", "lng", "priority", "careNotes", "paymentMode", "serviceDate", "startTime", "endTime", "overnight"] as const;

const defaults = (): FormValues => ({
  type: "",
  regionId: "",
  address: "",
  lat: null,
  lng: null,
  priority: "MEDIUM",
  careNotes: "",
  paymentMode: "PAY_AFTER",
  serviceDate: tomorrowYmd(),
  startTime: "10:00",
  endTime: "12:00",
  overnight: false,
});

/** A readable address from the phone's reverse-geocoding result. */
function describePlace(p: Location.LocationGeocodedAddress): string {
  const parts = [p.name, p.street, p.district, p.city, p.region, p.postalCode]
    .map((x) => x?.trim())
    .filter((x): x is string => !!x);
  return [...new Set(parts)].join(", ").slice(0, 300);
}

export default function BookTab() {
  const router = useRouter();
  const meta = useMeta();
  const quote = useQuote();
  const create = useCreateService();
  const checkBooking = useCheckBooking();
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    setError,
    trigger,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults() });

  const [checked, setChecked] = useState<{ key: string; result: QuoteResult } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // The last answer was "busy, try again" (503): the message gets a Try again button.
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  // One id per booking attempt, the same on every retry until a booking succeeds (the API returns the saved service for a repeat).
  const attemptId = useRef(randomUUID());
  // True from the tap until the answer is in: a second tap (or a double tap) can never start a second booking.
  const sending = useRef(false);
  // "idle", or after a booking got no answer: "checking" whether it was made, or "unsure" when even that couldn't be checked.
  const [verifying, setVerifying] = useState<"idle" | "checking" | "unsure">("idle");
  const lastAttempt = useRef<{ input: CreateServiceInput; startedAt: number } | null>(null);

  const values = watch();
  // The price is only valid for the exact times and type that were checked.
  const currentKey = [values.type, values.serviceDate, values.startTime, values.endTime, values.overnight].join("|");
  const currentQuote = checked && checked.key === currentKey ? checked.result : null;
  const overnightNote = overnightMinutesText(currentQuote?.overnightMinutes);
  const quoteError = (field: "startTime" | "endTime" | "overnight") => currentQuote?.errors.find((e) => e.field === field)?.message;

  if (meta.isPending) return <Loading label="Getting the booking form ready…" />;
  if (meta.isError) {
    return (
      <Screen edges={["left", "right"]} contentStyle={{ justifyContent: "center" }}>
        <ErrorState message={errorMessage(meta.error)} onRetry={() => void meta.refetch()} />
      </Screen>
    );
  }
  const m = meta.data;

  const locateMe = async () => {
    setLocationNote(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationNote("Location permission wasn't given. You can type your address and tap “Find this address” instead.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = position.coords;
      setValue("lat", latitude, { shouldValidate: true });
      setValue("lng", longitude, { shouldValidate: true });
      try {
        const places = await Location.reverseGeocodeAsync({ latitude, longitude });
        const text = places[0] ? describePlace(places[0]) : "";
        if (text) setValue("address", text, { shouldValidate: true });
        else setLocationNote("We found your location but not the address. Please type the address.");
      } catch {
        setLocationNote("We found your location but not the address. Please type the address.");
      }
    } catch {
      setLocationNote("We couldn't get your location. Check that location is turned on, or type your address.");
    } finally {
      setLocating(false);
    }
  };

  const findAddress = async () => {
    setLocationNote(null);
    const address = getValues("address").trim();
    if (address.length < 5) {
      setLocationNote("Type the address first.");
      return;
    }
    setLocating(true);
    try {
      const found = await Location.geocodeAsync(address);
      const first = found[0];
      if (!first) {
        setLocationNote("We couldn't find that address. Try adding the area or city, or use your current location.");
        return;
      }
      setValue("lat", first.latitude, { shouldValidate: true });
      setValue("lng", first.longitude, { shouldValidate: true });
    } catch {
      setLocationNote("We couldn't look up that address right now. Try your current location instead.");
    } finally {
      setLocating(false);
    }
  };

  const checkPrice = async () => {
    setFormError(null);
    if (!(await trigger(["type", "serviceDate", "startTime", "endTime"]))) return;
    const v = getValues();
    try {
      const result = await quote.mutateAsync({
        type: v.type as ServiceType,
        serviceDate: v.serviceDate,
        startTime: v.startTime,
        endTime: v.endTime,
        overnight: v.overnight,
      });
      setChecked({ key: currentKey, result });
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  const finishBooking = (serviceId: string) => {
    reset(defaults());
    setChecked(null);
    setVerifying("idle");
    lastAttempt.current = null;
    attemptId.current = randomUUID(); // the next booking is a new attempt
    router.push(`/client/service/${serviceId}`);
  };

  // After a booking that got no answer, look for it before offering to book again.
  const verify = async () => {
    const attempt = lastAttempt.current;
    if (!attempt) {
      setVerifying("idle");
      return;
    }
    setVerifying("checking");
    const result = await checkBooking(attempt.input, attempt.startedAt);
    if (result.kind === "found") {
      finishBooking(result.service.id);
    } else if (result.kind === "not-found") {
      setVerifying("idle");
      setFormError("Your booking didn't go through. Nothing was booked, so you can tap Confirm booking to try again.");
    } else {
      setVerifying("unsure");
    }
  };

  const confirm = handleSubmit(async (v) => {
    if (sending.current || verifying !== "idle") return;
    sending.current = true;
    setFormError(null);
    setBusy(false);
    const input: CreateServiceInput = {
      type: v.type as ServiceType,
      regionId: v.regionId,
      address: v.address.trim(),
      lat: v.lat as number,
      lng: v.lng as number,
      priority: v.priority as Priority,
      careNotes: v.careNotes.trim(),
      paymentMode: v.paymentMode as PaymentMode,
      serviceDate: v.serviceDate,
      startTime: v.startTime,
      endTime: v.endTime,
      overnight: v.overnight,
      ...(SEND_BOOKING_ACTION_ID ? { clientActionId: attemptId.current } : {}),
    };
    lastAttempt.current = { input, startedAt: Date.now() };
    try {
      let created: ServiceDetail;
      try {
        created = await create.mutateAsync(input);
      } catch (error) {
        // No answer: the booking may or may not have been made. The same attempt id is sent again – if the first one
        // got through, the API answers with that same service instead of booking twice.
        if (!(SEND_BOOKING_ACTION_ID && isApiError(error) && error.code === "NETWORK")) throw error;
        created = await create.mutateAsync(input);
      }
      finishBooking(created.id);
    } catch (error) {
      if (isApiError(error) && error.code === "NETWORK") {
        // Still no answer. Find out whether it went through before letting anyone book again (a fallback to the saved id).
        await verify();
      } else {
        setBusy(isTryAgainError(error));
        setFormError(applyApiError(error, setError, FIELDS));
      }
    } finally {
      sending.current = false;
    }
  });

  const hasLocation = values.lat !== null && values.lng !== null;

  return (
    <Screen edges={["left", "right"]}>
      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <OptionPicker label="Service type" options={m.serviceTypes} value={field.value} onChange={field.onChange} error={errors.type?.message} />
        )}
      />
      <Controller
        control={control}
        name="regionId"
        render={({ field }) => (
          <>
            <OptionPicker
              label="Region"
              options={m.regions.map((r) => ({ value: r.id, label: r.name }))}
              value={field.value}
              onChange={field.onChange}
              error={errors.regionId?.message}
            />
            {m.regions.length === 0 ? <Text variant="small">There are no regions to book in yet. Please check back later.</Text> : null}
          </>
        )}
      />

      <Card>
        <Text variant="title" accessibilityRole="header">Location</Text>
        <Text variant="small">We use your location only to show the technician where to come.</Text>
        <Button label="Use my current location" variant="secondary" onPress={() => void locateMe()} loading={locating} />
        <FormTextField
          control={control}
          name="address"
          label="Address"
          hint="You can edit this."
          multiline
          maxLength={300}
          autoComplete="street-address"
          style={{ minHeight: 64, textAlignVertical: "top" }}
        />
        <Button label="Find this address" variant="ghost" onPress={() => void findAddress()} disabled={locating} />
        <Text variant="small" accessibilityLiveRegion="polite">
          {hasLocation ? "Location found. Your technician will see this spot on a map." : "No location chosen yet."}
        </Text>
        {locationNote ? (
          <Text variant="error" accessibilityLiveRegion="polite">
            {locationNote}
          </Text>
        ) : null}
        {errors.lat?.message ? (
          <Text variant="error" accessibilityLiveRegion="polite">
            {errors.lat.message}
          </Text>
        ) : null}
      </Card>

      <Controller
        control={control}
        name="priority"
        render={({ field }) => (
          <OptionPicker label="Priority" options={m.priorities} value={field.value} onChange={field.onChange} error={errors.priority?.message} />
        )}
      />

      <Controller
        control={control}
        name="careNotes"
        render={({ field, fieldState }) => (
          <View style={{ gap: spacing.xs }}>
            <TextField
              label="Care notes"
              hint="Anything the technician should know: routines, allergies, what to focus on."
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              multiline
              maxLength={1000}
              error={fieldState.error?.message}
              style={{ minHeight: 96, textAlignVertical: "top" }}
            />
            <Text variant="small" style={{ textAlign: "right" }} accessibilityLabel={`${field.value.length} of 1000 characters used`}>
              {field.value.length} of 1000
            </Text>
          </View>
        )}
      />

      <Controller
        control={control}
        name="paymentMode"
        render={({ field }) => (
          <OptionPicker label="Payment" options={m.paymentModes} value={field.value} onChange={field.onChange} error={errors.paymentMode?.message} />
        )}
      />

      <Card>
        <Text variant="title" accessibilityRole="header">When</Text>
        <DateTimeField
          label="Date"
          mode="date"
          value={fromYmdHm(values.serviceDate)}
          display={formatYmd(values.serviceDate)}
          minimumDate={earliestPickableDay()}
          onChange={(d) => setValue("serviceDate", toYmd(d), { shouldValidate: true })}
          error={errors.serviceDate?.message}
        />
        <DateTimeField
          label="Start time"
          mode="time"
          value={fromYmdHm(values.serviceDate, values.startTime)}
          display={values.startTime}
          onChange={(d) => setValue("startTime", toHm(d), { shouldValidate: true })}
          error={errors.startTime?.message ?? quoteError("startTime")}
        />
        <DateTimeField
          label="End time"
          mode="time"
          value={fromYmdHm(values.serviceDate, values.endTime)}
          display={values.endTime}
          onChange={(d) => setValue("endTime", toHm(d), { shouldValidate: true })}
          error={errors.endTime?.message ?? quoteError("endTime")}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="label">Overnight visit</Text>
            <Text variant="small">
              Turn on if the visit starts before {m.bookingWindow.start}, ends after {m.bookingWindow.end}, or goes past midnight. Overnight visits are priced separately.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Overnight visit"
            value={values.overnight}
            onValueChange={(v) => setValue("overnight", v, { shouldValidate: true })}
            trackColor={{ false: colors.sage, true: colors.teal }}
            ios_backgroundColor={colors.sage}
            thumbColor={colors.white}
          />
        </View>
        {quoteError("overnight") || errors.overnight?.message ? (
          <Text variant="error" accessibilityLiveRegion="polite">
            {errors.overnight?.message ?? quoteError("overnight")}
          </Text>
        ) : null}
      </Card>

      <Button label="Check price" variant="secondary" onPress={() => void checkPrice()} loading={quote.isPending} />

      {currentQuote?.ok && currentQuote.amountPaise !== null ? (
        <Card accessibilityLiveRegion="polite">
          <Text variant="small">Price for this visit</Text>
          <Text variant="heading">{formatRupees(currentQuote.amountPaise)}</Text>
          <Text variant="small">
            {durationText(currentQuote.durationMinutes)}
            {currentQuote.overnight ? " · overnight rate" : ""}
          </Text>
          {overnightNote ? <Text variant="small">{overnightNote}</Text> : null}
        </Card>
      ) : null}

      {formError ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}
      {busy && formError ? <Button label="Try again" variant="secondary" onPress={() => void confirm()} disabled={verifying !== "idle"} /> : null}

      {verifying !== "idle" ? (
        <Card accessibilityLiveRegion="polite">
          <Text variant="label">Status: checking your booking</Text>
          <Text variant="body">
            {verifying === "checking"
              ? "We're checking if your booking went through…"
              : "We couldn't tell yet if your booking went through. To avoid booking twice, please check again once you have a connection."}
          </Text>
          {verifying === "unsure" ? <Button label="Check again" variant="secondary" onPress={() => void verify()} /> : null}
        </Card>
      ) : null}

      <Button
        label="Confirm booking"
        onPress={() => void confirm()}
        loading={isSubmitting || create.isPending || verifying === "checking"}
        disabled={!currentQuote?.ok || verifying !== "idle"}
      />
      {!currentQuote?.ok ? <Text variant="small">Check the price first. You can confirm once the times are accepted.</Text> : null}
    </Screen>
  );
}
