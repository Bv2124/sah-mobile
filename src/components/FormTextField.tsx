import type { ComponentProps } from "react";
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";
import { TextField } from "@/components/ui";

type Props<T extends FieldValues> = Omit<
  ComponentProps<typeof TextField>,
  "value" | "onChangeText" | "onBlur" | "error" | "defaultValue"
> & { control: Control<T>; name: Path<T> };

/** A TextField wired to react-hook-form, showing the field's error underneath. */
export function FormTextField<T extends FieldValues>({ control, name, ...props }: Props<T>) {
  const { field, fieldState } = useController({ control, name });
  return (
    <TextField
      {...props}
      value={field.value as string}
      onChangeText={field.onChange}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
    />
  );
}
