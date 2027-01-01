import { describe, expect, it } from "vitest";
import { canonical, isUuid, runJob, validJob } from "./logic.js";

describe("free edge jobs", () => {
  it("validates supported job inputs", () => {
    expect(validJob("cgn.system.health", {})).toBe(true);
    expect(validJob("cgn.system.health", { extra: true })).toBe(false);
    expect(validJob("cgnflow.create_film", {})).toBe(false);
    expect(validJob("cgn.metadata.normalize", { name: "Example", slug: "example", tags: ["one"] })).toBe(true);
    expect(validJob("cgn.metadata.normalize", { name: "Example", slug: "../example" })).toBe(false);
    expect(validJob("cgn.metadata.normalize", { name: "Example", slug: "example", tags: [42] })).toBe(false);
  });

  it("normalizes tags and names deterministically", () => {
    expect(runJob("cgn.metadata.normalize", { name: " Example ", slug: "example", tags: [" a ", "a", ""] }, "now"))
      .toEqual({ name: "Example", slug: "example", tags: ["a"] });
    expect(runJob("cgn.system.health", {}, "now")).toEqual({
      status: "ok", service: "cgn-ai-center-free", checked_at: "now"
    });
    expect(() => runJob("cgn.metadata.normalize", {}, "now")).toThrow();
  });

  it("compares JSON objects independent of key order", () => {
    expect(canonical({ b: [1, 2], a: "x" })).toBe(canonical({ a: "x", b: [1, 2] }));
    expect(canonical({ a: 1 })).not.toBe(canonical({ a: 2 }));
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isUuid("../jobs")).toBe(false);
  });
});
