import { useMemo, useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Card, Checkbox, DateTimeField, ErrorState, Loading, Screen, TextField, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useAddTimeOff, useAvailability, useHolidays, useRemoveTimeOff, useSaveWeekly } from "@/hooks/useAvailability";
import {
  dayText,
  endFromPicker,
  endToPicker,
  indiaInstant,
  rowsFrom,
  suggestedWeek,
  toWeeklyInput,
  weekSummary,
  type WeekRow,
} from "@/utils/availability";
import { todayYmd, type CalendarContext } from "@/utils/calendar";
import { earliestPickableDay, formatRange, formatYmd, fromYmdHm, toHm, toYmd, tomorrowYmd } from "@/utils/time";
import { MonthCalendar } from "./MonthCalendar";

/**
 * My availability (technicians and trainees): the usual week, time off, and the company holidays. Staff can only give
 * work inside what is set here: the API refuses any other time, and says why.
 */
export function AvailabilityView() {
  const availability = useAvailability();
  const holidays = useHolidays();
  // The day picked on the calendar for a new time off; the form below starts from it.
  const [timeOffDay, setTimeOffDay] = useState<string | null>(null);
  // The week as it is being edited and not yet saved (null = nothing edited): the calendar shows it, marked as unsaved.
  const [draft, setDraft] = useState<WeekRow[] | null>(null);
  const data = availability.data;
  const calendar = useMemo<CalendarContext | null>(
    () =>
      data
        ? {
            today: todayYmd(),
            week: draft ?? (data.weeklySet ? rowsFrom(data) : null),
            timeOff: data.timeOff,
            holidays: new Map((holidays.data?.items ?? []).map((h) => [h.date, h.name])),
          }
        : null,
    [data, draft, holidays.data],
  );

  if (availability.isPending) return <Loading label="Loading your availability…" />;
  if (availability.data === undefined) {
    return (
      <Screen>
        <ErrorState message={errorMessage(availability.error)} onRetry={() => void availability.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen edges={["left", "right"]}>
      {calendar ? <MonthCalendar context={calendar} unsaved={draft !== null} onAddTimeOff={setTimeOffDay} /> : null}
      <WeekCard weeklySet={availability.data.weeklySet} weekly={availability.data.weekly} onDraft={setDraft} />
      <TimeOffCard key={timeOffDay ?? "none"} initialDay={timeOffDay} timeOff={availability.data.timeOff} />
      <HolidaysCard />
    </Screen>
  );
}

function WeekCard({
  weeklySet,
  weekly,
  onDraft,
}: {
  weeklySet: boolean;
  weekly: Parameters<typeof rowsFrom>[0]["weekly"];
  /** Tells the screen the week being edited (null once it is saved or cleared), so the calendar can show it. */
  onDraft: (rows: WeekRow[] | null) => void;
}) {
  const save = useSaveWeekly();
  const [rows, setRows] = useState<WeekRow[]>(() => rowsFrom({ weeklySet, weekly }));
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (weekday: number, patch: Partial<WeekRow>) => {
    setSaved(false);
    const next = rows.map((row) => (row.weekday === weekday ? { ...row, ...patch } : row));
    setRows(next);
    onDraft(next);
  };

  const onSave = async () => {
    setProblem(null);
    setSaved(false);
    try {
      await save.mutateAsync(toWeeklyInput(rows));
      onDraft(null);
      setSaved(true);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };

  const onClear = async () => {
    setProblem(null);
    setSaved(false);
    try {
      await save.mutateAsync({ days: [] });
      setRows(suggestedWeek());
      onDraft(null);
      setSaved(true);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };

  const today = earliestPickableDay();
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        My usual week
      </Text>
      <Text variant="small">{weekSummary({ weeklySet, weekly })} You can only be given services on the days and hours you choose here.</Text>
      {rows.map((row) => (
        <View key={row.weekday} style={{ gap: spacing.sm }}>
          <Checkbox
            label={dayText(row)}
            checked={row.working}
            statusText={row.working ? "Working" : "Day off"}
            onChange={(working) => change(row.weekday, { working })}
          />
          {row.working ? (
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <DateTimeField
                  label="From"
                  mode="time"
                  value={fromYmdHm(toYmd(today), row.startTime)}
                  display={row.startTime}
                  onChange={(d) => change(row.weekday, { startTime: toHm(d) })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <DateTimeField
                  label="Until"
                  mode="time"
                  value={fromYmdHm(toYmd(today), endToPicker(row.endTime))}
                  display={row.endTime}
                  onChange={(d) => change(row.weekday, { endTime: endFromPicker(toHm(d)) })}
                />
              </View>
            </View>
          ) : null}
        </View>
      ))}
      {problem ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      {saved ? (
        <Text variant="label" accessibilityLiveRegion="polite">
          Saved. It applies to services you are given from now on.
        </Text>
      ) : null}
      <Button label="Save my week" onPress={() => void onSave()} loading={save.isPending} />
      {weeklySet ? <Button label="Remove my limits (free any time)" variant="secondary" onPress={() => void onClear()} loading={save.isPending} /> : null}
    </Card>
  );
}

function TimeOffCard({ timeOff, initialDay }: { timeOff: { id: string; startAt: string; endAt: string; note: string | null }[]; initialDay: string | null }) {
  const add = useAddTimeOff();
  const remove = useRemoveTimeOff();
  const [startDate, setStartDate] = useState(initialDay ?? tomorrowYmd());
  const [startTime, setStartTime] = useState("00:00");
  const [endDate, setEndDate] = useState(initialDay ?? tomorrowYmd());
  const [endTime, setEndTime] = useState("24:00");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [removeProblem, setRemoveProblem] = useState<string | null>(null);

  const onAdd = async () => {
    setProblem(null);
    try {
      await add.mutateAsync({
        startAt: indiaInstant(startDate, startTime),
        endAt: indiaInstant(endTime === "24:00" ? shiftDay(endDate, 1) : endDate, endTime === "24:00" ? "00:00" : endTime),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setNote("");
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };

  const onRemove = async (id: string) => {
    setRemoveProblem(null);
    try {
      await remove.mutateAsync(id);
    } catch (error) {
      setRemoveProblem(errorMessage(error));
    }
  };

  const minimum = earliestPickableDay();
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        Time off
      </Text>
      <Text variant="small">{"Days or hours you can't work. You won't be given a service that touches them. You can't take time off over a service you already have."}</Text>
      {timeOff.length === 0 ? (
        <Text variant="small">No time off set.</Text>
      ) : (
        timeOff.map((item) => (
          <View key={item.id} style={{ gap: spacing.xs }}>
            <Text variant="body" accessibilityLabel={`Time off ${formatRange(item.startAt, item.endAt)}${item.note ? `, ${item.note}` : ""}`}>
              {formatRange(item.startAt, item.endAt)}
            </Text>
            {item.note ? <Text variant="small">{item.note}</Text> : null}
            <Button
              label="Remove this time off"
              variant="secondary"
              onPress={() => void onRemove(item.id)}
              loading={remove.isPending && remove.variables === item.id}
            />
          </View>
        ))
      )}
      {removeProblem ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {removeProblem}
        </Text>
      ) : null}

      <Text variant="label" accessibilityRole="header">
        Add time off
      </Text>
      {initialDay ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          {formatYmd(initialDay)} is filled in for the whole day. Change it if you need, then add it.
        </Text>
      ) : null}
      <DateTimeField label="From (day)" mode="date" value={fromYmdHm(startDate)} display={formatYmd(startDate)} minimumDate={minimum} onChange={(d) => setStartDate(toYmd(d))} />
      <DateTimeField label="From (time)" mode="time" value={fromYmdHm(startDate, startTime)} display={startTime} onChange={(d) => setStartTime(toHm(d))} />
      <DateTimeField label="Until (day)" mode="date" value={fromYmdHm(endDate)} display={formatYmd(endDate)} minimumDate={minimum} onChange={(d) => setEndDate(toYmd(d))} />
      <DateTimeField
        label="Until (time)"
        mode="time"
        value={fromYmdHm(endDate, endToPicker(endTime))}
        display={endTime}
        onChange={(d) => setEndTime(endFromPicker(toHm(d)))}
      />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} />
      {problem ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      <Button label="Add time off" onPress={() => void onAdd()} loading={add.isPending} />
    </Card>
  );
}

/** "2026-12-10" + 1 day, as "2026-12-11". */
function shiftDay(ymd: string, days: number): string {
  const d = fromYmdHm(ymd);
  d.setDate(d.getDate() + days);
  return toYmd(d);
}

function HolidaysCard() {
  const holidays = useHolidays();
  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="title" accessibilityRole="header">
        Holidays
      </Text>
      <Text variant="small">Nobody is given services on these days.</Text>
      {holidays.isPending ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          Loading holidays…
        </Text>
      ) : holidays.data === undefined ? (
        <>
          <Text variant="error" accessibilityLiveRegion="polite">
            {errorMessage(holidays.error)}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void holidays.refetch()} loading={holidays.isFetching} />
        </>
      ) : holidays.data.items.length === 0 ? (
        <Text variant="small">No holidays are set.</Text>
      ) : (
        holidays.data.items.map((holiday) => (
          <Text key={holiday.id} variant="body" accessibilityLabel={`${formatYmd(holiday.date)}, ${holiday.name}`}>
            {formatYmd(holiday.date)} · {holiday.name}
          </Text>
        ))
      )}
    </Card>
  );
}
