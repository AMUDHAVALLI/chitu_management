"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/en";

/** Copies a value to paste into a payment app. The label changes only if it worked. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Some in-app browsers refuse. The value is on the page to select by hand.
      setCopied(false);
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <Button type="button" variant="outline" onClick={copy}>
      <Icon aria-hidden="true" className="size-4" />
      {copied ? t.billPage.copied : label}
    </Button>
  );
}
