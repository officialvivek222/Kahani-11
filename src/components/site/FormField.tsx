import type * as React from "react";
import { useId } from "react";

export interface FieldA11yProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

export function FormField({
  label,
  err,
  hint,
  children,
}: {
  label: string;
  err?: string | undefined;
  hint?: string | undefined;
  children: (props: FieldA11yProps) => React.ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-error`;
  const describedBy = [hint ? hintId : "", err ? errId : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="block">
      <label htmlFor={id} className="eyebrow mb-2 block text-muted-foreground">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": Boolean(err),
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      })}
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {err && (
        <span id={errId} role="alert" className="mt-1 block text-xs text-destructive">
          {err}
        </span>
      )}
    </div>
  );
}
