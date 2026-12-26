"use client";

// SPIKE: throwaway Street View test (Phase 0.5). Delete before starting Phase 1.
import { useRef, useState } from "react";

// Approximate coordinates, NOT verified. They only exist to exercise the viewer.
const LOCATIONS = [
  { answer: "Porto, Portugal", lat: 41.1407, lng: -8.613, heading: 0 },
  { answer: "Kyoto, Japan", lat: 35.0037, lng: 135.7751, heading: 90 },
  { answer: "Reykjavik, Iceland", lat: 64.1417, lng: -21.9266, heading: 90 },
  { answer: "Buenos Aires, Argentina", lat: -34.6395, lng: -58.3627, heading: 0 },
  { answer: "Lake Tekapo, New Zealand", lat: -44.0047, lng: 170.4771, heading: 0 },
];

const SEARCH_RADIUS_METERS = 100;

declare global {
  interface Window {
    __spikeMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let mapsPromise: Promise<void> | null = null;

function loadMaps(apiKey: string, onAuthFailure: () => void): Promise<void> {
  // Google calls this global if it rejects the key, which can happen after loading.
  window.gm_authFailure = onAuthFailure;
  mapsPromise ??= new Promise<void>((resolve, reject) => {
    window.__spikeMapsReady = resolve;
    const params = new URLSearchParams({
      key: apiKey,
      v: "weekly",
      loading: "async",
      callback: "__spikeMapsReady",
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
  return mapsPromise;
}

type Info = { distance: number; place: string; date: string };

export function StreetViewSpike() {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<google.maps.StreetViewPanorama | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [newViewerEachTime, setNewViewerEachTime] = useState(false);
  const [viewersCreated, setViewersCreated] = useState(0);
  const [locationsShown, setLocationsShown] = useState(0);
  const [info, setInfo] = useState<Info | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function show(next: number) {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      setError("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is missing. Add it to .env.local and restart the server.");
      return;
    }

    setBusy(true);
    setError(null);
    setInfo(null);
    setRevealed(false);
    setIndex(next);

    try {
      await loadMaps(apiKey, () =>
        setError("Google rejected the API key. Check its website and API restrictions, and billing."),
      );
      const [{ StreetViewPanorama, StreetViewService }, { LatLng }] = await Promise.all([
        google.maps.importLibrary("streetView") as Promise<google.maps.StreetViewLibrary>,
        google.maps.importLibrary("core") as Promise<google.maps.CoreLibrary>,
      ]);

      // Look the location up first (not billed), so missing coverage costs nothing.
      const spot = LOCATIONS[next];
      const { data } = await new StreetViewService().getPanorama({
        location: { lat: spot.lat, lng: spot.lng },
        radius: SEARCH_RADIUS_METERS,
        preference: google.maps.StreetViewPreference.NEAREST,
        // OUTDOOR alone still returned user-uploaded photos, including a church interior.
        sources: [google.maps.StreetViewSource.GOOGLE, google.maps.StreetViewSource.OUTDOOR],
      });
      const found = data.location;
      if (!found?.latLng) throw new Error("Google returned no panorama location.");

      if (!viewer.current || newViewerEachTime) {
        const element = document.createElement("div");
        element.style.height = "100%";
        container.current!.replaceChildren(element);
        viewer.current = new StreetViewPanorama(element, {
          addressControl: false, // would show the address
          showRoadLabels: false, // would show street names
          fullscreenControl: false,
          motionTracking: false,
          motionTrackingControl: false,
          pano: found.pano,
          pov: { heading: spot.heading, pitch: 0 },
        });
        setViewersCreated((count) => count + 1);
      } else {
        viewer.current.setPano(found.pano);
        viewer.current.setPov({ heading: spot.heading, pitch: 0 });
      }
      setLocationsShown((count) => count + 1);
      setInfo({
        distance: distanceMeters(new LatLng(spot.lat, spot.lng), found.latLng),
        place: found.description ?? "(no description)",
        date: data.imageDate ?? "unknown",
      });
    } catch (cause) {
      // Don't leave the previous location on screen under the new number.
      container.current?.replaceChildren();
      viewer.current = null;
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(
        message.includes("ZERO_RESULTS")
          ? `No outdoor Google imagery within ${SEARCH_RADIUS_METERS} m of this location.`
          : message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-4">
      <h1 className="text-xl font-bold">Street View test (temporary)</h1>

      <div className="flex flex-wrap items-center gap-2">
        {LOCATIONS.map((_, i) => (
          <button
            key={i}
            type="button"
            disabled={busy}
            aria-pressed={index === i}
            onClick={() => show(i)}
            className="min-h-11 rounded border px-4 disabled:opacity-50 aria-pressed:font-bold aria-pressed:underline"
          >
            Location {i + 1}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={newViewerEachTime}
          onChange={(event) => setNewViewerEachTime(event.target.checked)}
        />
        Create a new viewer for every location (for comparing billing)
      </label>

      <p>
        Since page load: <strong>{viewersCreated}</strong> viewers created,{" "}
        <strong>{locationsShown}</strong> locations shown
      </p>

      {error && (
        <p role="alert" className="border border-red-600 p-2">
          Error: {error}
        </p>
      )}

      <div ref={container} className="h-[60vh] w-full border" />

      {info && index !== null && (
        <div>
          <button
            type="button"
            onClick={() => setRevealed((value) => !value)}
            className="min-h-11 rounded border px-4"
          >
            {revealed ? "Hide answer" : "Reveal answer"}
          </button>
          {revealed && (
            <ul className="mt-2 list-disc pl-6">
              <li>Intended: {LOCATIONS[index].answer}</li>
              <li>Google says: {info.place}</li>
              <li>Distance from intended point: {Math.round(info.distance)} m</li>
              <li>Imagery date: {info.date}</li>
            </ul>
          )}
        </div>
      )}
    </main>
  );
}

function distanceMeters(a: google.maps.LatLng, b: google.maps.LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat() - a.lat()) * rad;
  const dLng = (b.lng() - a.lng()) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat() * rad) * Math.cos(b.lat() * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
