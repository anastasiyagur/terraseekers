"use client";

import { useEffect, useEffectEvent, useState } from "react";

const LOW_SECONDS = 15;

/** Turns "time left" from the server into an end time on this browser's performance clock. */
export function endTime(msLeft: number | null): number | null {
  return msLeft === null ? null : performance.now() + msLeft;
}

/** Counts down to a time from endTime(). The server has the final say. */
export function Timer(props: { endsAt: number; onEnd: () => void }) {
  const { endsAt } = props;
  const [seconds, setSeconds] = useState<number | null>(null);
  const end = useEffectEvent(props.onEnd);

  useEffect(() => {
    let ended = false;
    function tick() {
      const left = Math.max(0, endsAt - performance.now());
      setSeconds(Math.ceil(left / 1000));
      if (left > 0 || ended) return;
      ended = true;
      end();
    }
    const first = setTimeout(tick);
    const timer = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [endsAt]);

  if (seconds === null) return null;
  const low = seconds <= LOW_SECONDS;
  return (
    <>
      {low && <div className="hurry" aria-hidden="true" />}
      <p className={`clock ${low ? "low" : ""}`}>
        <span>Time left</span>{" "}
        <b>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </b>
      </p>
      <span className="sr" role="status">
        {low && seconds > 0 ? `${LOW_SECONDS} seconds left` : ""}
      </span>
    </>
  );
}
