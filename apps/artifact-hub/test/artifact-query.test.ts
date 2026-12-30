import { describe, expect, it } from "vitest";
import { buildArtifactListQuery } from "../src/artifact-query.js";

describe("buildArtifactListQuery", () => {
  it("binds status and is_enabled as positional SQL parameters", () => {
    const query = buildArtifactListQuery({
      type: "skill",
      status: "active",
      is_enabled: false,
      q: "chief analyst",
      limit: 50,
      offset: 10
    });

    expect(query.text).toContain("type=$1");
    expect(query.text).toContain("status=$2");
    expect(query.text).toContain("is_enabled=$3");
    expect(query.text).toContain("name ILIKE $4 OR description ILIKE $4 OR slug ILIKE $4");
    expect(query.text).toContain("LIMIT $5 OFFSET $6");
    expect(query.values).toEqual(["skill", "active", false, "%chief analyst%", 50, 10]);
  });

  it("keeps search input out of SQL text", () => {
    const search = "'; DROP TABLE artifacts; --";
    const query = buildArtifactListQuery({
      q: search,
      limit: 25,
      offset: 0
    });

    expect(query.text).not.toContain(search);
    expect(query.values).toEqual([`%${search}%`, 25, 0]);
  });

  it("preserves false as a real is_enabled filter", () => {
    const query = buildArtifactListQuery({
      is_enabled: false,
      limit: 10,
      offset: 0
    });

    expect(query.text).toContain("is_enabled=$1");
    expect(query.values).toEqual([false, 10, 0]);
  });
});
