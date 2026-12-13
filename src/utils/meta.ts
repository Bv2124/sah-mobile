import type { Option } from "@/types/api";

/** The label for a value from a /meta list. While /meta is loading (or failed) the code is turned into words: "ELDER_CARE" → "Elder care". */
export function labelOf(options: Option[] | undefined, value: string | null | undefined): string {
  if (!value) return "";
  return options?.find((o) => o.value === value)?.label ?? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");
}
