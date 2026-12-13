import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  forgetWalletState,
  loadWalletState,
  saveWalletState,
  walletStatePath,
} from "../src/real/wallet-state.js";

const SEED = "0f".repeat(32);
const PARTS = { shielded: "s-state", unshielded: "u-state", dust: "d-state" };

describe("operator wallet state file", () => {
  it("is named by a hash per network and seed, never the seed itself", () => {
    const a = walletStatePath("preview", SEED, "/base");
    expect(a).toMatch(/^\/base\/preview-[0-9a-f]{16}\.json$/);
    expect(a).not.toContain(SEED);
    expect(walletStatePath("preview", SEED, "/base")).toBe(a);
    expect(walletStatePath("preprod", SEED, "/base")).not.toBe(a);
    expect(walletStatePath("preview", "0e".repeat(32), "/base")).not.toBe(a);
  });

  it("saves owner-only and loads back", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tt-wallet-"));
    const file = walletStatePath("preview", SEED, path.join(dir, "state"));
    expect(await loadWalletState(file)).toBeNull();
    await saveWalletState(file, PARTS);
    expect(await loadWalletState(file)).toMatchObject({ version: 1, ...PARTS });
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect((await stat(path.dirname(file))).mode & 0o777).toBe(0o700);
    expect(await readFile(file, "utf8")).not.toContain(SEED);
    await forgetWalletState(file);
    expect(await loadWalletState(file)).toBeNull();
  });

  it("treats a damaged or old-format file as missing", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tt-wallet-"));
    const file = path.join(dir, "x.json");
    await writeFile(file, "{not json");
    expect(await loadWalletState(file)).toBeNull();
    await writeFile(file, JSON.stringify({ version: 2, ...PARTS }));
    expect(await loadWalletState(file)).toBeNull();
  });
});
