import type { Availability, HolidayItem, TimeOffInput, WeeklyInput } from "@/types/api";
import { request } from "./client";

/** The signed-in technician's or trainee's own usual week and time off. */
export const getMyAvailability = () => request<Availability>("/availability/me");

/** Saves the usual week (all seven days), or clears it with `days: []`. */
export const saveMyWeekly = (body: WeeklyInput) => request<Availability>("/availability/me/weekly", { method: "PUT", body });

export const addMyTimeOff = (body: TimeOffInput) => request<Availability>("/availability/me/time-off", { method: "POST", body });

export const removeMyTimeOff = (timeOffId: string) =>
  request<Availability>(`/availability/me/time-off/${encodeURIComponent(timeOffId)}`, { method: "DELETE" });

/** Company holidays from today on. */
export const listHolidays = () => request<{ items: HolidayItem[] }>("/holidays");
