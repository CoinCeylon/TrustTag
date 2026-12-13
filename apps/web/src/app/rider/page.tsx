import type { Metadata } from "next";
import { STRINGS } from "@/lib/strings";
import { RiderParcels } from "./rider-parcels";

export const metadata: Metadata = {
  title: STRINGS.rider.title,
  robots: { index: false },
};

/** "/rider": the mock courier's rider app. */
export default function RiderPage() {
  return <RiderParcels />;
}
