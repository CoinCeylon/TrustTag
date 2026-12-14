# Demo script (3 minutes)

This is what we build towards. P4 runs it at every sync; P5 turns it into an automated end-to-end test.

Demo data: seller **Nimmi's Batiks** (`nimmis-batiks`), item "Batik saree", LKR 6,500, courier `mock-courier-1`.

| #   | Presenter | Screen                           | Action                                                                                                   | What the audience sees                                                                                                                                              |
| --- | --------- | -------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Shared    | Slide                            | The problem: screenshot reviews prove nothing; 52% of Sri Lankan online shoppers prefer cash on delivery | —                                                                                                                                                                   |
| 1   | P4        | Seller dashboard                 | Create an order                                                                                          | Order appears as "created"                                                                                                                                          |
| 2   | P4        | Rider page                       | Mark parcel delivered                                                                                    | "Delivered", SMS appears in the demo SMS inbox                                                                                                                      |
| 3   | —         | —                                | _(Skipped in v1.1: Cardano delivery receipts are not built, see INTERFACES §5)_                          | —                                                                                                                                                                   |
| 4   | P2        | Buyer review page (on a phone)   | Open the SMS link, give 5 stars, write a review, submit                                                  | "Proving you're a real buyer…" then "Review posted"                                                                                                                 |
| 5   | P2        | Same phone                       | Open the same link again, try to submit                                                                  | "This review pass has already been used"                                                                                                                            |
| 6   | P1        | Trust page                       | Point at the review: "Verified Purchase", no name                                                        | Explains: Midnight proves a real buyer, reveals nothing about who                                                                                                   |
| 7   | P3        | Trust page                       | Click **Verify independently**; optionally show the anchor checkpoint on Cardano Preprod                 | The browser recounts the numbers and re-checks every review against Midnight, without trusting our server. Optional: "Anchored on Cardano" banner and explorer link |
| 8   | P1        | Seller dashboard                 | Seller looks for a delete button                                                                         | There isn't one, and even we can't remove it                                                                                                                        |
| 9   | P5        | Demo shop (port 3001) + WhatsApp | Widget shows the same reviews; paste the trust link into WhatsApp                                        | Live link preview: "4.8 · 312 verified deliveries"                                                                                                                  |
| 10  | Shared    | Slide                            | Business model, the ask                                                                                  | —                                                                                                                                                                   |

**Before you start:** besides the API (4000) and the website (3000), start the demo shop (3001) and the demo courier (3002); `docker compose up` starts all four. Restarting the demo courier clears its parcel list.

**v1.1:** the server runs with `ENABLE_CARDANO=false`. The Cardano part of the story is the optional anchor (`ENABLE_ANCHOR`, INTERFACES §12).

**Fallback (if the anchor is off or down):** in step 7 show only **Verify independently**; in step 6 also show the Midnight transaction ID.

**Always have:** the backup video (recorded at Sync 5), test tokens topped up, proof server already running, demo phone charged.
