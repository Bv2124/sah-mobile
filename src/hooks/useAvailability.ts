import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addMyTimeOff, getMyAvailability, listHolidays, removeMyTimeOff, saveMyWeekly } from "@/api/availability";
import type { Availability, TimeOffInput, WeeklyInput } from "@/types/api";

const KEY = ["availability", "me"] as const;

/** My usual week and my time off. */
export function useAvailability() {
  return useQuery({ queryKey: KEY, queryFn: getMyAvailability });
}

/** Every change answers with the whole availability, so the screen shows the saved state straight away. */
function useChange<V>(run: (input: V) => Promise<Availability>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (availability) => {
      queryClient.setQueryData(KEY, availability);
    },
  });
}

export const useSaveWeekly = () => useChange<WeeklyInput>(saveMyWeekly);
export const useAddTimeOff = () => useChange<TimeOffInput>(addMyTimeOff);
export const useRemoveTimeOff = () => useChange<string>(removeMyTimeOff);

/** Company holidays from today on. */
export function useHolidays() {
  return useQuery({ queryKey: ["holidays"], queryFn: listHolidays });
}
