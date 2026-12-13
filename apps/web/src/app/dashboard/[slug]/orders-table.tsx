"use client";

/** The seller's orders, refreshed every few seconds so deliveries show up live during the demo. */
import type { ReactNode } from "react";
import type { OrderStatus } from "@trusttag/shared";
import { ChainLink } from "@/components/chain-link";
import { Card, CardTitle, Notice } from "@/components/ui";
import { errorMessage, listOrders } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.dashboard.orders;
const POLL_MS = 4000;

const STATUS_STYLE: Record<OrderStatus, string> = {
  created: "bg-warning-soft text-[#9a4500]",
  delivered: "bg-brand-soft text-brand",
  reviewed: "bg-success-soft text-success",
};

/** Coloured status pill. */
export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}
    >
      {T.statuses[status]}
    </span>
  );
}

/** New-order card plus the orders list; `renderForm` gets the reload function. */
export function OrdersTable({
  slug,
  renderForm,
}: {
  slug: string;
  renderForm: (reload: () => void) => ReactNode;
}) {
  const orders = useApi(() => listOrders(slug), slug, POLL_MS);

  return (
    <>
      <Card>
        <CardTitle>{STRINGS.dashboard.newOrder.title}</CardTitle>
        {renderForm(orders.reload)}
      </Card>
      <Card>
        <CardTitle>{T.title}</CardTitle>
        {orders.error && !orders.data ? (
          <Notice tone="error">{errorMessage(orders.error)}</Notice>
        ) : null}
        {orders.data && orders.data.length === 0 ? (
          <p className="text-sm text-slate-500">{T.empty}</p>
        ) : null}
        {orders.data && orders.data.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {orders.data.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-start justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {order.item}{" "}
                    <span className="font-normal text-slate-500">
                      · {STRINGS.common.lkr(order.priceLkr)}
                    </span>
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {order.buyerPhone} · {order.deliveryAddress}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(order.createdAt)}
                  </p>
                  {order.delivery ? (
                    <ChainLink chainRef={order.delivery.midnight} />
                  ) : null}
                </div>
                <StatusBadge status={order.status} />
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </>
  );
}
