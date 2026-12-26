"use client";

import { useEffect, useRef, useState } from "react";
import {
  DIFFICULTIES,
  type Candidate,
  type Difficulty,
  type LocationPool,
  type Review,
} from "@/lib/content/location-pool";
import { loadStreetView } from "@/lib/google-maps";

const SEARCH_RADIUS_METERS = 1000;
const LOOKUPS_AT_ONCE = 4;
const BUTTON = "min-h-11 rounded border px-4 disabled:opacity-50";

/** Looks for Google's own outdoor imagery. This lookup is not billed. */
async function findPanorama(
  library: google.maps.StreetViewLibrary,
  candidate: Candidate,
): Promise<string | null> {
  try {
    const { data } = await new library.StreetViewService().getPanorama({
      location: { lat: candidate.latitude, lng: candidate.longitude },
      radius: SEARCH_RADIUS_METERS,
      preference: google.maps.StreetViewPreference.NEAREST,
      // OUTDOOR alone still returns user-uploaded photos.
      sources: [google.maps.StreetViewSource.GOOGLE, google.maps.StreetViewSource.OUTDOOR],
    });
    return data.location?.pano ?? null;
  } catch (cause) {
    // "Nothing here" is an answer. Anything else is a failure and must not be saved as one.
    if ((cause as { code?: string }).code === "ZERO_RESULTS") return null;
    throw cause;
  }
}

async function saveReview(review: Review): Promise<Candidate> {
  const response = await fetch("/review/candidates", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(review),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error.message);
  return body;
}

export function LocationReview() {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<google.maps.StreetViewPanorama | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [current, setCurrent] = useState<Candidate | null>(null);
  const [previous, setPrevious] = useState<Candidate | null>(null);
  const [previousStatus, setPreviousStatus] = useState<Candidate["status"]>("pending");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [note, setNote] = useState("");
  const [viewReady, setViewReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/review/candidates")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error.message);
        setCandidates((body as LocationPool).candidates);
      })
      .catch((cause) => setError(messageOf(cause)));
  }, []);

  const count = (status: Candidate["status"], level?: Difficulty) =>
    candidates?.filter((c) => c.status === status && (!level || c.difficulty === level)).length ?? 0;

  function replace(updated: Candidate) {
    setCandidates((list) =>
      list!.map((c) => (c.geonameId === updated.geonameId ? updated : c)),
    );
  }

  /** Runs one action at a time and shows any error. */
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const loadLibrary = () =>
    loadStreetView(() =>
      setError("Google rejected the API key. Check its website and API restrictions, and billing."),
    );

  const checkImagery = () =>
    run(async () => {
      const library = await loadLibrary();
      const queue = candidates!.filter((c) => c.status === "unchecked");
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const found = await findPanorama(library, next);
          replace(
            await saveReview({
              geonameId: next.geonameId,
              status: found ? "pending" : "no_imagery",
            }),
          );
        }
      };
      const stopOnError = (cause: unknown) => {
        queue.length = 0;
        throw cause;
      };
      const results = await Promise.allSettled(
        Array.from({ length: LOOKUPS_AT_ONCE }, () => worker().catch(stopOnError)),
      );
      const failed = results.find((result) => result.status === "rejected");
      if (failed) throw failed.reason;
    });

  function clearViewer() {
    container.current?.replaceChildren();
    viewer.current = null;
  }

  async function show(candidate: Candidate | null) {
    setCurrent(candidate);
    setViewReady(false);
    if (!candidate) {
      clearViewer();
      return;
    }
    setDifficulty(candidate.difficulty);
    setNote(candidate.note);

    let library: google.maps.StreetViewLibrary;
    let pano: string | null;
    try {
      library = await loadLibrary();
      pano = await findPanorama(library, candidate);
      if (!pano) throw new Error("Google has no imagery here any more. Reject this one.");
    } catch (cause) {
      clearViewer(); // don't leave the previous place on screen
      throw cause;
    }
    const pov = { heading: candidate.heading, pitch: candidate.pitch };

    // Reuse one viewer, because creating viewers may be what Google bills for.
    if (viewer.current) {
      viewer.current.setPano(pano);
      viewer.current.setPov(pov);
      setViewReady(true);
      return;
    }
    const element = document.createElement("div");
    element.style.height = "100%";
    container.current!.replaceChildren(element);
    viewer.current = new library.StreetViewPanorama(element, {
      pano,
      pov,
      addressControl: false,
      showRoadLabels: false,
      fullscreenControl: false,
      motionTracking: false,
      motionTrackingControl: false,
      // No walking: the saved view must be the one players start from.
      linksControl: false,
      clickToGo: false,
    });
    setViewReady(true);
  }

  const nextPending = (skipId?: number) =>
    candidates!.find(
      (c) => (c.status === "pending" || c.status === "auto_approved") && c.geonameId !== skipId,
    ) ?? null;

  const decide = (status: "approved" | "rejected") =>
    run(async () => {
      const review: Review = { geonameId: current!.geonameId, status, difficulty, note: note.trim() };
      if (status === "approved") {
        const pov = viewer.current!.getPov();
        // Google's heading can be negative or above 360.
        review.heading = Math.round(((pov.heading % 360) + 360) % 360) % 360;
        review.pitch = Math.round(Math.max(-90, Math.min(90, pov.pitch)));
      }
      const saved = await saveReview(review);
      replace(saved);
      setPrevious(saved);
      setPreviousStatus(current!.status);
      await show(nextPending(saved.geonameId));
    });

  const undo = () =>
    run(async () => {
      const restored = await saveReview({ geonameId: previous!.geonameId, status: previousStatus });
      replace(restored);
      setPrevious(null);
      await show(restored);
    });

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-4">
      <h1 className="text-xl font-bold">Review locations</h1>

      {error && (
        <p role="alert" className="border border-red-600 p-2">
          Error: {error}
        </p>
      )}

      {candidates && (
        <p>
          Approved: {DIFFICULTIES.map((d) => `${count("approved", d)} ${d}`).join(", ")}. To review:{" "}
          {count("pending")}. Added without review: {count("auto_approved")}. Rejected: {count("rejected")}. No imagery: {count("no_imagery")}. Not
          checked: {count("unchecked")}.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {count("unchecked") > 0 && (
          <button type="button" className={BUTTON} disabled={busy} onClick={checkImagery}>
            Check imagery
          </button>
        )}
        {!current && count("pending") + count("auto_approved") > 0 && (
          <button
            type="button"
            className={BUTTON}
            disabled={busy}
            onClick={() => run(() => show(nextPending()))}
          >
            Start reviewing
          </button>
        )}
        {previous && (
          <button type="button" className={BUTTON} disabled={busy} onClick={undo}>
            Undo {previous.town}
          </button>
        )}
      </div>

      {current && (
        <p>
          <strong>
            {current.town}, {current.countryName}
          </strong>{" "}
          (population {current.population.toLocaleString("en")}). Turn the view to the best starting
          angle, then decide.
        </p>
      )}

      <div ref={container} className={current ? "h-[55vh] w-full border" : "hidden"} />

      {current && (
        <>
          <label className="flex items-center gap-2">
            Difficulty
            <select
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value as Difficulty)}
              className="min-h-11 rounded border px-2"
            >
              {DIFFICULTIES.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Note (optional): what makes this a fair question?
            <textarea
              value={note}
              maxLength={1000}
              rows={2}
              onChange={(event) => setNote(event.target.value)}
              className="rounded border p-2"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className={BUTTON}
              disabled={busy || !viewReady}
              onClick={() => decide("approved")}
            >
              Approve
            </button>
            <button
              type="button"
              className={BUTTON}
              disabled={busy}
              onClick={() => decide("rejected")}
            >
              Reject
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
