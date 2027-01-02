export function parseDevices(output) {
  return output.split(/\r?\n/).slice(1).filter(Boolean).map((line) => {
    const [serial, state, ...details] = line.trim().split(/\s+/);
    const attributes = Object.fromEntries(details.map((item) => {
      const index = item.indexOf(":");
      return index > 0 ? [item.slice(0, index), item.slice(index + 1)] : [item, ""];
    }));
    return {
      serial,
      state,
      product: attributes.product || null,
      model: attributes.model?.replaceAll("_", " ") || null,
      device: attributes.device || null,
      transportId: attributes.transport_id || null
    };
  });
}
