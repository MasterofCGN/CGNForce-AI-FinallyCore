import { describe, expect, it } from "vitest";
import { processJob } from "../src/index.js";

describe("CGNMeta processor validation", () => {
  it("rejects product sync without a keyword", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000001",
      job_type: "cgnmeta.sync_products",
      payload: {}
    })).rejects.toThrow("keyword is required");
  });

  it("requires an approval record before creating affiliate links", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000002",
      job_type: "cgnmeta.create_affiliate_links",
      payload: { product_ids: ["product-1"] }
    })).rejects.toThrow("requires approved=true");
  });
});
