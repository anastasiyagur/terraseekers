"use client";

import { useEffect, useRef, useState } from "react";
import type { View } from "@/lib/game/types";
import { findPanorama, loadStreetView, VIEWER_OPTIONS } from "@/lib/google-maps";

/** Shows one Street View photo. Keep it mounted between rounds so it reuses one viewer. */
export function Panorama({ view }: { view: View }) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<google.maps.StreetViewPanorama | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { latitude, longitude, heading, pitch } = view;

  useEffect(() => {
    let cancelled = false;
    async function show() {
      const library = await loadStreetView(() => setProblem("Google did not accept the map key."));
      const pano = await findPanorama(library, latitude, longitude);
      if (cancelled) return;
      if (!pano) throw new Error("There is no photo for this place.");
      viewer.current ??= new library.StreetViewPanorama(container.current!, VIEWER_OPTIONS);
      viewer.current.setPano(pano);
      viewer.current.setPov({ heading, pitch });
      viewer.current.setZoom(0);
      viewer.current.setVisible(true);
      setProblem(null);
    }
    show().catch((cause) => {
      if (cancelled) return;
      viewer.current?.setVisible(false); // don't leave the previous photo on screen
      setProblem(cause instanceof Error ? cause.message : "The photo did not load.");
    });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, heading, pitch]);

  return (
    <div>
      {problem && (
        <p role="alert" className="border border-red-600 p-2">
          {problem} You can skip this round.
        </p>
      )}
      <div ref={container} className="h-[50vh] w-full border" />
    </div>
  );
}
