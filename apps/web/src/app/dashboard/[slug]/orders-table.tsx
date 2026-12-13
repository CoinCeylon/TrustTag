"use client";

/** The seller's orders with status filters, search, collapsible form, and 3-step pipeline. */
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import type { Order, OrderStatus } from "@trusttag/shared";
import { ChainLink } from "@/components/chain-link";
import { Card, CardTitle, INPUT_CLASS, Notice } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import type { ApiState } from "@/lib/use-api";

const T = STRINGS.dashboard.orders;

type StatusFilter = "all" | OrderStatus;

const STATUS_STYLE: Record<OrderStatus, string> = {
  created: "bg-surface text-ink/70",
  delivered: "bg-primary-tint text-primary",
  reviewed: "bg-success/10 text-success",
};

const PIPELINE_STEP: Record<OrderStatus, number> = {
  created: 1,
  delivered: 2,
  reviewed: 3,
};

/** Coloured status pill. */
export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}
    >
      {T.statuses[status]}
    </span>
  );
}

/** Orders workspace: collapsible new-order card plus searchable, filterable orders list. */
export function OrdersTable({
  orders,
  showForm,
  onToggleForm,
  isDemo,
  renderForm,
}: {
  orders: ApiState<Order[]>;
  showForm: boolean;
  onToggleForm: () => void;
  isDemo: boolean;
  renderForm: (reload: () => void) => ReactNode;
}) {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const allOrders = orders.data ?? [];

  const counts = useMemo(
    () => ({
      all: allOrders.length,
      created: allOrders.filter((o) => o.status === "created").length,
      delivered: allOrders.filter((o) => o.status === "delivered").length,
      reviewed: allOrders.filter((o) => o.status === "reviewed").length,
    }),
    [allOrders],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allOrders.filter((order) => {
      if (filter !== "all" && order.status !== filter) return false;
      if (!q) return true;
      return (
        order.item.toLowerCase().includes(q) ||
        order.buyerPhone.toLowerCase().includes(q) ||
        order.deliveryAddress.toLowerCase().includes(q)
      );
    });
  }, [allOrders, filter, query]);

  return (
    <div className="space-y-4">
      {showForm ? (
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">
              {STRINGS.dashboard.newOrder.title}
            </h2>
            <button
              type="button"
              onClick={onToggleForm}
              className="text-xs font-semibold text-ink/60 hover:text-ink"
            >
              {STRINGS.dashboard.closeOrderForm}
            </button>
          </div>
          {renderForm(orders.reload)}
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{T.title}</CardTitle>
          {!showForm ? (
            <button
              type="button"
              onClick={onToggleForm}
              className="mb-3 text-xs font-semibold text-primary hover:underline"
            >
              + {STRINGS.dashboard.newOrderButton}
            </button>
          ) : null}
        </div>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "created", "delivered", "reviewed"] as const).map(
              (key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    filter === key
                      ? "bg-primary text-white"
                      : "bg-surface text-ink/70 hover:bg-primary-tint hover:text-primary"
                  }`}
                >
                  <span>{T.filters[key]}</span>
                  <span
                    className={`tabular-nums ${
                      filter === key ? "text-white/80" : "text-ink/50"
                    }`}
                  >
                    {counts[key]}
                  </span>
                </button>
              ),
            )}
          </div>
          <div className="sm:w-64">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={T.searchPlaceholder}
              aria-label={T.searchPlaceholder}
              className={`${INPUT_CLASS} py-1.5 text-sm`}
            />
          </div>
        </div>

        {orders.error && !orders.data ? (
          <Notice tone="error">{errorMessage(orders.error)}</Notice>
        ) : null}

        {orders.data && allOrders.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-sm text-ink/70">
            {T.empty}
          </p>
        ) : null}

        {orders.data && allOrders.length > 0 && filtered.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-sm text-ink/70">
            {T.emptyFiltered}
          </p>
        ) : null}

        {filtered.length > 0 ? (
          <ul className="divide-y divide-card-border">
            {filtered.map((order) => (
              <li
                key={order.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="font-semibold text-ink">{order.item}</p>
                    <span className="text-sm font-medium tabular-nums text-ink/70">
                      {STRINGS.common.lkr(order.priceLkr)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-ink/65">
                    {order.buyerPhone} · {order.deliveryAddress}
                  </p>
                  <p className="text-xs text-ink/55">
                    {formatDateTime(order.createdAt)}
                  </p>
                  {order.delivery ? (
                    <div className="pt-0.5">
                      <ChainLink chainRef={order.delivery.midnight} />
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                  <StatusBadge status={order.status} />
                  <OrderPipeline status={order.status} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-card-border pt-3 text-xs text-ink/70">
          <p>{T.privacyNote}</p>
          {isDemo && counts.created > 0 ? (
            <Link
              href="/rider"
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              {STRINGS.dashboard.guide.demoRiderLink} →
            </Link>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

function OrderPipeline({ status }: { status: OrderStatus }) {
  const step = PIPELINE_STEP[status];
  const steps = [
    { n: 1, label: T.pipeline.created },
    { n: 2, label: T.pipeline.delivered },
    { n: 3, label: T.pipeline.reviewed },
  ];
  return (
    <ol className="flex items-center gap-1.5 text-[11px] text-ink/60">
      {steps.map((s, idx) => {
        const reached = step >= s.n;
        return (
          <li key={s.n} className="flex items-center gap-1.5">
            {idx > 0 ? (
              <span
                aria-hidden
                className={`h-px w-3 ${reached ? "bg-primary" : "bg-slate-200"}`}
              />
            ) : null}
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden
                className={`h-2 w-2 rounded-full ${
                  reached ? "bg-primary" : "bg-slate-200"
                }`}
              />
              <span className={reached ? "font-medium text-ink" : undefined}>
                {s.label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
