"use client";

/** Rider app: parcels waiting for delivery, each with a "Mark delivered" button. */
import { useState } from "react";
import {
  COURIERS,
  type ConfirmDeliveryResponse,
  type Order,
} from "@trusttag/shared";
import { ChainLink } from "@/components/chain-link";
import { Button, Card, Notice } from "@/components/ui";
import { confirmDelivery, errorMessage, listParcels } from "@/lib/api";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.rider;
const COURIER = COURIERS[0];
const POLL_MS = 4000;

/** The whole rider screen. */
export function RiderParcels() {
  const parcels = useApi(listParcels, "parcels", POLL_MS);
  const [done, setDone] = useState<ConfirmDeliveryResponse[]>([]);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <p className="text-sm text-ink/70">{T.courier(COURIER.name)}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          {T.title}
        </h1>
        <p className="mt-1 text-sm text-ink/70">{T.lead}</p>
      </div>

      {done.length > 0 ? (
        <Card>
          <h2 className="mb-2 text-base font-bold text-ink">
            <span aria-hidden className="text-success">
              ✓{" "}
            </span>
            {T.recentTitle}
          </h2>
          <ul className="space-y-2">
            {done.map(({ order, sms }) => (
              <li key={order.id} className="text-sm">
                <p className="font-medium">
                  ✓ {order.item} · {order.deliveryAddress}
                </p>
                <p className="text-slate-600">
                  {sms ? T.smsSent(sms.toMasked) : T.smsOff}
                </p>
                <ChainLink chainRef={order.delivery?.midnight ?? null} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {parcels.error && !parcels.data ? (
        <Notice tone="error">{errorMessage(parcels.error)}</Notice>
      ) : null}
      {parcels.data && parcels.data.length === 0 ? (
        <p className="text-sm text-ink/70">{T.empty}</p>
      ) : null}
      <ul className="space-y-3">
        {parcels.data?.map((order) => (
          <ParcelCard
            key={order.id}
            order={order}
            onDelivered={(result) => {
              setDone((prev) => [result, ...prev]);
              parcels.reload();
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function ParcelCard({
  order,
  onDelivered,
}: {
  order: Order;
  onDelivered: (r: ConfirmDeliveryResponse) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deliver(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      onDelivered(
        await confirmDelivery({ orderId: order.id, courierId: COURIER.id }),
      );
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <li>
      <Card>
        <p className="text-lg font-semibold">{order.item}</p>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
          <dt className="text-slate-500">{T.to}</dt>
          <dd>{order.deliveryAddress}</dd>
          <dt className="text-slate-500">{T.phone}</dt>
          <dd>{order.buyerPhone}</dd>
          <dt className="text-slate-500">{T.seller}</dt>
          <dd>{order.sellerSlug}</dd>
        </dl>
        {error ? (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
        {busy ? (
          <div className="mt-3">
            <Notice>{T.delivering}</Notice>
          </div>
        ) : null}
        <Button
          className="mt-3 w-full py-3 text-base"
          disabled={busy}
          onClick={() => void deliver()}
        >
          {T.markDelivered}
        </Button>
      </Card>
    </li>
  );
}
