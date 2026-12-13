# apps/anchor · `@trusttag/anchor`

**Owner: P3 · Trust and Verification Lead.** Part of the **optional** Cardano anchor.

Reads the public review log from Midnight, builds a Merkle fingerprint with `@trusttag/anchor-core`, and writes hourly checkpoints to Cardano Preprod. Also provides the standalone verifier.

> **One-way rule.** This app only reads from Midnight. Nothing in the core product imports it; turning off `ENABLE_ANCHOR` or deleting this folder leaves the product untouched.

Status: work in progress.
