import { describe, expect, it } from "vitest";
import { parseDevices } from "../src/server.mjs";

describe("MultiPhone ADB inventory", () => {
  it("parses online and unauthorized devices without losing their state", () => {
    const rows = parseDevices("List of devices attached\nR58M123456A device product:a52q model:SM_A525F device:a52q transport_id:2\n10.0.0.4:5555 unauthorized");
    expect(rows).toEqual([
      { serial: "R58M123456A", state: "device", product: "a52q", model: "SM A525F", device: "a52q", transportId: "2" },
      { serial: "10.0.0.4:5555", state: "unauthorized", product: null, model: null, device: null, transportId: null }
    ]);
  });
  it("returns an empty list when no devices are attached", () => {
    expect(parseDevices("List of devices attached\n")).toEqual([]);
  });
});
