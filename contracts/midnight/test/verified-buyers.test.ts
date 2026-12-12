import { describe, expect, it } from "vitest";
import * as compiled from "../managed/contract/index.js";

describe("VerifiedBuyers compiled output", () => {
  it("loads with the pinned compact-runtime version", () => {
    // Importing the module runs checkRuntimeVersion('0.22.0'); a version mismatch throws here.
    expect(compiled.Contract).toBeTypeOf("function");
  });
});
