"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import type { View } from "@/lib/game/types";
import { findPanorama, loadStreetView, VIEWER_OPTIONS } from "@/lib/google-maps";

/**
 * Shows one Street View photo. Keep it mounted between rounds so it reuses one viewer.
 * Change `attempt` to try the same photo again.
 */
export function Panorama(props: {
  view: View;
  attempt: number;
  onResult: (result: "ready" | "failed") => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<google.maps.StreetViewPanorama | null>(null);
  const report = useEffectEvent(props.onResult);
  const { latitude, longitude, heading, pitch } = props.view;

  useEffect(() => {
    let cancelled = false;
    function fail(cause: unknown) {
      if (cancelled) return;
      console.warn("Street View:", cause);
      viewer.current?.setVisible(false); // don't leave the previous photo on screen
      report("failed");
    }
    async function show() {
      const library = await loadStreetView(() => fail("Google did not accept the map key."));
      const pano = await findPanorama(library, latitude, longitude);
      if (cancelled) return;
      if (!pano) throw new Error("There is no photo for this place.");
      viewer.current ??= new library.StreetViewPanorama(container.current!, VIEWER_OPTIONS);
      viewer.current.setPano(pano);
      viewer.current.setPov({ heading, pitch });
      viewer.current.setZoom(0);
      viewer.current.setVisible(true);
      report("ready");
    }
    show().catch(fail);
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, heading, pitch, props.attempt]);

  return <div ref={container} className="viewer" />;
}
