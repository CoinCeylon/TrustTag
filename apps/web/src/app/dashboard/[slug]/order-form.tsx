"use client";

/** New-order form: item, price, buyer phone and address (private to the seller and courier). */
import { useState, type FormEvent } from "react";
import { Button, Field, INPUT_CLASS, Notice } from "@/components/ui";
import { createOrder, errorMessage } from "@/lib/api";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.dashboard.newOrder;

/** Adds an order, then tells the parent to reload the table. */
export function OrderForm({
  slug,
  onCreated,
}: {
  slug: string;
  onCreated: () => void;
}) {
  const [item, setItem] = useState("");
  const [price, setPrice] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await createOrder({
        sellerSlug: slug,
        item: item.trim(),
        priceLkr: Math.round(Number(price)),
        buyerPhone: buyerPhone.replace(/\s+/g, ""),
        deliveryAddress: address.trim(),
      });
      setItem("");
      setPrice("");
      setBuyerPhone("");
      setAddress("");
      setMessage({ tone: "info", text: T.added });
      onCreated();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <p className="text-sm text-slate-600">{T.lead}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={T.item}>
          <input
            className={INPUT_CLASS}
            value={item}
            onChange={(e) => setItem(e.target.value)}
            placeholder={T.itemPlaceholder}
            maxLength={120}
            required
          />
        </Field>
        <Field label={T.price}>
          <input
            className={INPUT_CLASS}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="6500"
            required
          />
        </Field>
        <Field label={T.buyerPhone}>
          <input
            className={INPUT_CLASS}
            value={buyerPhone}
            onChange={(e) => setBuyerPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            placeholder={T.buyerPhonePlaceholder}
            minLength={9}
            maxLength={15}
            required
          />
        </Field>
        <Field label={T.address}>
          <input
            className={INPUT_CLASS}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={T.addressPlaceholder}
            minLength={5}
            maxLength={300}
            required
          />
        </Field>
      </div>
      <p className="text-xs text-slate-500">{T.privacy}</p>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Button type="submit" disabled={busy}>
        {busy ? T.submitting : T.submit}
      </Button>
    </form>
  );
}
