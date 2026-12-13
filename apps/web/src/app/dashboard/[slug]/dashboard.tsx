"use client";

/** Seller dashboard: KPI summary, onboarding guide, fraud alerts, and tabbed workspace. */
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { TrustTagError } from "@trusttag/shared";
import { Stars } from "@/components/stars";
import { Button, Card, Notice } from "@/components/ui";
import {
  errorMessage,
  getSeller,
  getTrustSummary,
  listOrders,
  listReviews,
} from "@/lib/api";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";
import { ConnectShop } from "./connect-shop";
import { OrderForm } from "./order-form";
import { OrdersTable } from "./orders-table";
import { ReviewReplies, type ReviewFilter } from "./review-replies";
import { SharePanel } from "./share-panel";

const T = STRINGS.dashboard;
const ORDERS_POLL_MS = 4000;
const REVIEWS_POLL_MS = 5000;

type DashboardTab = "orders" | "reviews" | "share";

/** The whole dashboard for one seller. */
export function Dashboard({ slug }: { slug: string }) {
  const seller = useApi(() => getSeller(slug), slug);
  const summary = useApi(() => getTrustSummary(slug), slug, REVIEWS_POLL_MS);
  const orders = useApi(() => listOrders(slug), slug, ORDERS_POLL_MS);
  const reviews = useApi(
    () => listReviews(slug, { limit: 50 }),
    slug,
    REVIEWS_POLL_MS,
  );

  const [tab, setTab] = useState<DashboardTab>("orders");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [formOpen, setFormOpen] = useState<boolean | null>(null);
  const [guideDismissed, setGuideDismissed] = useState(false);

  if (seller.loading) return <DashboardSkeleton />;
  if (seller.error || !seller.data) {
    const notFound =
      seller.error instanceof TrustTagError &&
      seller.error.code === "SELLER_NOT_FOUND";
    return (
      <Notice tone="error">
        {notFound ? T.notFound : errorMessage(seller.error)}
      </Notice>
    );
  }

  const orderList = orders.data ?? [];
  const reviewList = reviews.data?.items ?? [];
  const verifiedDeliveries =
    summary.data?.verifiedDeliveryCount ??
    orderList.filter((o) => o.status !== "created").length;
  const totalReviews = summary.data?.reviewCount ?? reviewList.length;
  const awaitingReview = Math.max(0, verifiedDeliveries - totalReviews);
  const needsReplyCount = reviewList.filter((r) => !r.sellerReply).length;
  const isDemo = summary.data?.sources.midnight === "mock";

  // Auto-open the new-order form for brand-new sellers with zero orders unless toggled closed.
  const showOrderForm = formOpen ?? (orders.data !== null && orderList.length === 0);
  const showGuide = !guideDismissed;

  function openNewOrder(): void {
    setTab("orders");
    setFormOpen(true);
  }

  function jumpToNeedsReply(): void {
    setReviewFilter("unreplied");
    setTab("reviews");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-ink/70">
              {T.title}
            </p>
            {summary.data ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isDemo
                    ? "bg-primary-tint text-primary"
                    : "bg-success/10 text-success"
                }`}
              >
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 rounded-full ${
                    isDemo ? "bg-primary" : "bg-success"
                  }`}
                />
                {isDemo ? T.networkDemo : T.networkLive}
              </span>
            ) : null}
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {seller.data.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideDismissed((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-card-border bg-white px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-primary-tint hover:text-primary"
          >
            <span aria-hidden>?</span>
            {T.howItWorksToggle}
          </button>
          <Link
            href={`/s/${slug}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary bg-white px-3.5 py-2 text-sm font-semibold text-primary transition hover:bg-primary-tint"
          >
            {T.viewTrustPage}
            <span aria-hidden>↗</span>
          </Link>
          <Button onClick={openNewOrder}>+ {T.newOrderButton}</Button>
        </div>
      </div>

      {summary.data && summary.data.flags.length > 0 ? (
        <Notice tone="warning">
          <p className="inline-flex items-center gap-1.5 font-semibold">
            <TriangleAlert size={20} strokeWidth={1.75} aria-hidden />
            {T.fraudFlagsTitle}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {summary.data.flags.map((flag) => (
              <li key={flag.code}>{flag.message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {showGuide ? (
        <section className="rounded-2xl border-t-4 border-t-accent bg-primary p-4 text-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-sm font-bold text-white">{T.guide.title}</h2>
            <button
              type="button"
              onClick={() => setGuideDismissed(true)}
              className="rounded-lg border border-white px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
            >
              {T.guide.dismiss}
            </button>
          </div>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {T.guide.steps.map((step, index) => (
              <li
                key={step.title}
                className="rounded-xl bg-white p-5 shadow-sm"
              >
                <span
                  aria-hidden
                  className="grid h-7 w-7 place-items-center rounded-full bg-primary text-sm font-bold text-white"
                >
                  {index + 1}
                </span>
                <p className="mt-3 text-sm font-bold text-ink">{step.title}</p>
                <p className="mt-1 text-xs text-ink/70">{step.body}</p>
              </li>
            ))}
          </ol>
          {isDemo ? (
            <p className="mt-3 text-xs text-white/70">
              {T.guide.demoHint}{" "}
              <Link
                href="/rider"
                className="font-semibold text-white underline underline-offset-2"
              >
                {T.guide.demoRiderLink}
              </Link>{" "}
              {T.guide.demoSmsJoin}{" "}
              <Link
                href="/dev/sms"
                className="font-semibold text-white underline underline-offset-2"
              >
                {T.guide.demoSmsLink}
              </Link>
              .
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium text-ink/70">{T.kpis.rating}</p>
          {summary.data?.ratingAverage !== null &&
          summary.data?.ratingAverage !== undefined ? (
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-2xl font-bold tabular-nums text-ink">
                {summary.data.ratingAverage.toFixed(1)}
              </span>
              <Stars value={summary.data.ratingAverage} size="sm" />
            </div>
          ) : (
            <p className="mt-1.5 text-lg font-bold text-ink/70">
              {T.kpis.noRating}
            </p>
          )}
          <p className="mt-1 text-xs text-ink/70">
            {STRINGS.trust.reviews(totalReviews)}
          </p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-ink/70">{T.kpis.deliveries}</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">
            {verifiedDeliveries}
          </p>
          <p className="mt-1 text-xs font-semibold text-success">
            ✓ {T.kpis.deliveriesHint}
          </p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-ink/70">
            {T.kpis.awaitingReview}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">
            {awaitingReview}
          </p>
          <p className="mt-1 text-xs text-ink/70">
            {T.kpis.awaitingReviewHint}
          </p>
        </Card>

        <button
          type="button"
          onClick={jumpToNeedsReply}
          className="rounded-2xl border border-card-border border-t-4 border-t-primary bg-white p-4 text-left shadow-sm transition hover:border-primary/40"
        >
          <p className="text-xs font-medium text-ink/70">{T.kpis.needsReply}</p>
          <p className="mt-1.5 flex items-center gap-2 text-2xl font-bold tabular-nums text-ink">
            {needsReplyCount}
            {needsReplyCount > 0 ? (
              <span className="inline-block h-2 w-2 rounded-full bg-accent" />
            ) : null}
          </p>
          <p className="mt-1 text-xs font-semibold text-primary hover:underline">
            {T.kpis.needsReplyHint} →
          </p>
        </button>
      </div>

      <div
        role="tablist"
        aria-label={T.title}
        className="flex flex-wrap gap-2 border-b border-card-border pb-2"
      >
        <TabButton
          active={tab === "orders"}
          onClick={() => setTab("orders")}
          count={orderList.length}
        >
          {T.tabs.orders}
        </TabButton>
        <TabButton
          active={tab === "reviews"}
          onClick={() => setTab("reviews")}
          count={reviewList.length}
          dot={needsReplyCount > 0}
        >
          {T.tabs.reviews}
        </TabButton>
        <TabButton active={tab === "share"} onClick={() => setTab("share")}>
          {T.tabs.share}
        </TabButton>
      </div>

      {tab === "orders" ? (
        <OrdersTable
          orders={orders}
          showForm={showOrderForm}
          onToggleForm={() => setFormOpen(!showOrderForm)}
          isDemo={isDemo}
          renderForm={(reload) => (
            <OrderForm
              slug={slug}
              onCreated={() => {
                reload();
                summary.reload();
              }}
            />
          )}
        />
      ) : null}

      {tab === "reviews" ? (
        <ReviewReplies
          slug={slug}
          reviews={reviews}
          filter={reviewFilter}
          onFilterChange={setReviewFilter}
          onReplied={() => {
            reviews.reload();
            summary.reload();
          }}
        />
      ) : null}

      {tab === "share" ? (
        <>
          <SharePanel slug={slug} name={seller.data.name} />
          <ConnectShop slug={slug} />
        </>
      ) : null}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  count,
  dot,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count?: number;
  dot?: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
        active
          ? "bg-primary text-white"
          : "border border-card-border bg-white text-ink/70 hover:bg-primary-tint hover:text-primary"
      }`}
    >
      <span>{children}</span>
      {count !== undefined ? (
        <span
          className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
            active ? "bg-white/20 text-white" : "bg-surface text-ink/70"
          }`}
        >
          {count}
        </span>
      ) : null}
      {dot ? (
        <span
          aria-hidden
          className={`h-2 w-2 rounded-full ${active ? "bg-accent" : "bg-accent"}`}
        />
      ) : null}
    </button>
  );
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-slate-200" />
          <div className="h-7 w-48 rounded bg-slate-200" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-slate-200" />
          <div className="h-9 w-28 rounded-xl bg-slate-200" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-24 rounded-2xl border border-card-border bg-white p-4"
          />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-card-border bg-white p-4" />
    </div>
  );
}
