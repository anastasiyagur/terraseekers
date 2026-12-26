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

const SEARCH_RADIUS_METERS = 1000;

/** Finds Google's own outdoor photo near a point, or null. This lookup is not billed. */
export async function findPanorama(
  library: google.maps.StreetViewLibrary,
  latitude: number,
  longitude: number,
): Promise<string | null> {
  try {
    const { data } = await new library.StreetViewService().getPanorama({
      location: { lat: latitude, lng: longitude },
      radius: SEARCH_RADIUS_METERS,
      preference: google.maps.StreetViewPreference.NEAREST,
      // OUTDOOR alone still returns user-uploaded photos.
      sources: [google.maps.StreetViewSource.GOOGLE, google.maps.StreetViewSource.OUTDOOR],
    });
    return data.location?.pano ?? null;
  } catch (cause) {
    // "Nothing here" is an answer. Anything else is a failure and must not look like one.
    if ((cause as { code?: string }).code === "ZERO_RESULTS") return null;
    throw cause;
  }
}

/** Hides everything that would name the place. Google's logo and links must stay visible. */
export const VIEWER_OPTIONS: google.maps.StreetViewPanoramaOptions = {
  addressControl: false,
  showRoadLabels: false,
  fullscreenControl: false,
  motionTracking: false,
  motionTrackingControl: false,
  // No walking: everyone sees the view that was reviewed.
  linksControl: false,
  clickToGo: false,
};
