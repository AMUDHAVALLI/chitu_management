"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { t } from "@/lib/i18n/en";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  variant?: "default" | "outline" | "destructive";
  children?: React.ReactNode;
  /** What to say when it worked, if "Saved" is not the right word. */
  done?: string;
};

export function ActionForm({ action, submit, variant = "default", children, done }: Props) {
  const [state, run, pending] = useActionState(action, {});

  return (
    <form
      method="post"
      className="grid gap-3"
      // Submitting this way keeps what was typed when the server reports an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-destructive">
          {state.error}
        </p>
      )}
      {state.ok && !pending && (
        <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm font-medium text-green-800">
          {done ?? t.common.saved}
        </p>
      )}
      <Button type="submit" variant={variant} disabled={pending}>
        {submit}
      </Button>
    </form>
  );
}
