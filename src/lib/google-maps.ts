// Loads the Google Maps JavaScript API once, in the browser only.

declare global {
  interface Window {
    __googleMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let mapsPromise: Promise<void> | null = null;

export async function loadStreetView(
  onAuthFailure: () => void,
): Promise<google.maps.StreetViewLibrary> {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) {
    throw new Error(
      "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is missing. Add it to .env.local and restart the server.",
    );
  }
  // Google calls this global if it rejects the key, which can happen after loading.
  window.gm_authFailure = onAuthFailure;

  mapsPromise ??= new Promise<void>((resolve, reject) => {
    window.__googleMapsReady = resolve;
    const params = new URLSearchParams({
      key,
      v: "weekly",
      loading: "async",
      callback: "__googleMapsReady",
    });
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      mapsPromise = null;
      script.remove();
      reject(new Error("Could not download the Google Maps script."));
    };
    document.head.append(script);
  });
  await mapsPromise;
  return (await google.maps.importLibrary("streetView")) as google.maps.StreetViewLibrary;
}
