let nominatimQueue = Promise.resolve();
let lastNominatimRequest = 0;

export const reverseGeocode = (latitude: number, longitude: number) => {
  const lookup = nominatimQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastNominatimRequest));
    if (wait) await new Promise<void>((resolve) => setTimeout(resolve, wait));
    lastNominatimRequest = Date.now();

    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "18",
      addressdetails: "1",
    });
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        headers: {
          "User-Agent":
            process.env.NOMINATIM_USER_AGENT || "SJM-Loss/1.0 (attendance)",
          "Accept-Language": "id",
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      throw new Error(`Reverse geocoding failed (${response.status})`);
    }

    const result: unknown = await response.json();
    if (
      !result ||
      typeof result !== "object" ||
      !("display_name" in result) ||
      typeof result.display_name !== "string"
    ) {
      throw new Error("Reverse geocoding returned no address");
    }
    return result.display_name;
  });
  nominatimQueue = lookup.then(
    () => undefined,
    () => undefined,
  );
  return lookup;
};
