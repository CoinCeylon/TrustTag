"use client";

/** "Connect your shop system" card: the two webhook URLs (INTERFACES v1.2) with copy-ready examples. */
import { CopyButton } from "@/components/copy-button";
import { Card, CardTitle, INPUT_CLASS } from "@/components/ui";
import { API_URL } from "@/lib/api";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.dashboard.connect;

/** One webhook: what it is for, its URL and an example body, each with a copy button. */
function Hook({
  title,
  hint,
  url,
  example,
}: {
  title: string;
  hint: string;
  url: string;
  example: string;
}) {
  return (
    <div>
      <p className="text-sm font-bold text-ink">{title}</p>
      <p className="mb-2 text-xs text-ink/70">{hint}</p>
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          className={`${INPUT_CLASS} font-mono text-xs`}
          aria-label={title}
        />
        <CopyButton text={url} />
      </div>
      <div className="mt-2 flex items-start gap-2">
        <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-ink p-3 font-mono text-xs text-white">
          {example}
        </pre>
        <CopyButton text={example} label={T.copyExample} />
      </div>
    </div>
  );
}

/** Shows a connected seller how their shop and courier systems send orders and deliveries. */
export function ConnectShop({ slug }: { slug: string }) {
  const orderExample = JSON.stringify(
    {
      sellerSlug: slug,
      externalOrderId: "ORDER-1001",
      item: "Batik saree",
      priceLkr: 6500,
      buyerPhone: "0771234567",
      deliveryAddress: "12 Temple Road, Kandy",
    },
    null,
    2,
  );
  const deliveryExample = JSON.stringify(
    {
      sellerSlug: slug,
      externalOrderId: "ORDER-1001",
      courierId: "mock-courier-1",
    },
    null,
    2,
  );

  return (
    <Card>
      <CardTitle>{T.title}</CardTitle>
      <p className="-mt-1 mb-4 text-sm text-ink/70">{T.lead}</p>
      <div className="space-y-5">
        <Hook
          title={T.ordersTitle}
          hint={T.ordersHint}
          url={`${API_URL}/integrations/orders`}
          example={orderExample}
        />
        <Hook
          title={T.deliveriesTitle}
          hint={T.deliveriesHint}
          url={`${API_URL}/integrations/delivery-events`}
          example={deliveryExample}
        />
      </div>
    </Card>
  );
}
