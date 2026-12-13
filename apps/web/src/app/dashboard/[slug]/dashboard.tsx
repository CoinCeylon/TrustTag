"use client";

/** Seller dashboard: share panel, new order, orders (live), reviews with replies. */
import Link from "next/link";
import { TrustTagError } from "@trusttag/shared";
import { Notice } from "@/components/ui";
import { errorMessage, getSeller } from "@/lib/api";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";
import { OrderForm } from "./order-form";
import { OrdersTable } from "./orders-table";
import { ReviewReplies } from "./review-replies";
import { SharePanel } from "./share-panel";

const T = STRINGS.dashboard;

/** The whole dashboard for one seller. */
export function Dashboard({ slug }: { slug: string }) {
  const seller = useApi(() => getSeller(slug), slug);

  if (seller.loading)
    return <p className="text-slate-500">{STRINGS.common.loading}</p>;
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm text-slate-500">{T.title}</p>
          <h1 className="text-2xl font-bold text-brand">{seller.data.name}</h1>
        </div>
        <Link
          href={`/s/${slug}`}
          className="text-sm font-semibold text-brand underline underline-offset-2"
        >
          {T.viewTrustPage} →
        </Link>
      </div>
      <SharePanel slug={slug} name={seller.data.name} />
      <OrdersSection slug={slug} />
      <ReviewReplies slug={slug} />
    </div>
  );
}

/** New-order form and the live orders table share one reload. */
function OrdersSection({ slug }: { slug: string }) {
  return (
    <OrdersTable
      slug={slug}
      renderForm={(reload) => <OrderForm slug={slug} onCreated={reload} />}
    />
  );
}
