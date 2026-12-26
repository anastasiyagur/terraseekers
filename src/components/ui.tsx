"use client";

import { type ReactNode, useEffect, useId, useState } from "react";

const ICONS = {
  cross: "M3.5 3.5l9 9m0-9l-9 9",
  tick: "M2.5 8.5l3.5 4 7.5-9",
  lock: "M3.5 7.5h9v6h-9zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5",
  warning: "M8 2.5v7M8 13v.1",
  back: "M10 3L5 8l5 5",
  soundOn: "M2 6h2.5L8 3v10L4.5 10H2zM10.5 6a3 3 0 0 1 0 4M12.5 4a6 6 0 0 1 0 8",
  soundOff: "M2 6h2.5L8 3v10L4.5 10H2zM10.5 6l4 4m0-4l-4 4",
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="ic" viewBox="0 0 16 16" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const EDGE = [0, 8, 16, 24, 32, 40, 48, 56, 64];

export function LogoMark({ size }: { size: number | string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <mask id={id}>
        <rect width="64" height="64" fill="#fff" />
        {EDGE.map((at) => (
          <g key={at}>
            <circle cx={at} cy="0" r="2.5" />
            <circle cx={at} cy="64" r="2.5" />
            <circle cx="0" cy={at} r="2.5" />
            <circle cx="64" cy={at} r="2.5" />
          </g>
        ))}
      </mask>
      <g mask={`url(#${id})`}>
        <rect width="64" height="64" fill="var(--color-support)" />
        <path d="M18 54V30a14 14 0 0 1 28 0v24z" fill="var(--color-brand)" />
        <path d="M29 38h6l7 16H22z" fill="var(--color-support)" />
      </g>
    </svg>
  );
}

const GREEN = "var(--color-brand)";
const PINK = "var(--color-support)";
const RED = "var(--color-accent)";
const WHITE = "var(--color-surface)";

/** One street motif per round: doorway, window, steps, lamp, bridge. Never the real place. */
const ART: ReactNode[] = [
  <g key="doorway">
    <rect width="50" height="60" fill={GREEN} />
    <path d="M11 60V27a14 14 0 0 1 28 0v33z" fill={PINK} />
    <path d="M22 36h6l7 24H15z" fill={GREEN} />
  </g>,
  <g key="window">
    <rect width="50" height="60" fill={PINK} />
    <path d="M15 14h20v32H15zM11 48h28v4H11z" fill={GREEN} />
    <path d="M4 14h10v32H4zM36 14h10v32H36z" fill={RED} />
    <path d="M24 14h2v32h-2zM15 28h20v2H15z" fill={PINK} />
    <path
      d="M4 21h10M4 28h10M4 35h10M36 21h10M36 28h10M36 35h10"
      stroke={PINK}
      strokeWidth="1.5"
    />
  </g>,
  <g key="steps">
    <rect width="50" height="60" fill={RED} />
    <circle cx="14" cy="15" r="7" fill={PINK} />
    <path d="M0 60V52h10V43h10V34h10V25h10V16h10v44z" fill={GREEN} />
    <path d="M0 51h11M10 42h11M20 33h11M30 24h11M40 15h10" stroke={WHITE} strokeWidth="2" />
  </g>,
  <g key="lamp">
    <rect width="50" height="60" fill={GREEN} />
    <circle cx="25" cy="18" r="16" fill={PINK} />
    <path d="M23.5 27h3v33h-3zM18 55h14v5H18zM20 27h10v3H20z" fill={WHITE} />
    <path d="M19 13h12l-2 14h-8zM17 10h16l-8-6z" fill={RED} />
  </g>,
  <g key="bridge">
    <rect width="50" height="60" fill={PINK} />
    <path d="M0 26h50v34H0z" fill={GREEN} />
    <path d="M4 49V42a8 8 0 0 1 16 0v7zM30 49V42a8 8 0 0 1 16 0v7z" fill={PINK} />
    <path d="M0 49h50v11H0z" fill={RED} />
    <path
      d="M0 54q6-3 12.5 0t12.5 0 12.5 0 12.5 0M0 26h50"
      fill="none"
      stroke={WHITE}
      strokeWidth="2"
    />
  </g>,
];

export function Postmark({ text, className = "" }: { text: string; className?: string }) {
  return (
    <svg className={`pm ${className}`} viewBox="0 0 170 100" aria-hidden="true">
      <circle className="dot" cx="50" cy="50" r="44" />
      <g className="ink">
        <circle cx="50" cy="50" r="44" />
        <circle cx="50" cy="50" r="34" />
        <path d="M99 29q11-8 22 0t22 0 22 0M99 45q11-8 22 0t22 0 22 0M99 61q11-8 22 0t22 0 22 0M99 77q11-8 22 0t22 0 22 0" />
      </g>
      <text x="50" y="59">
        {text}
      </text>
    </svg>
  );
}

/** A stamp is built in three parts: continent = frame, country = picture, town = postmark. */
export type StampState = "complete" | "won" | "started" | "missed" | "skipped" | "blank";

export function stampState(round: {
  continentRight: boolean;
  countryRight: boolean;
  townRight: boolean;
}): StampState {
  if (round.townRight) return "complete";
  if (round.countryRight) return "won";
  return round.continentRight ? "started" : "missed";
}

/** The souvenir of a round. Decorative: always write the outcome next to it. */
export function PlaceStamp(props: {
  round: number;
  state: StampState;
  points?: number;
  fresh?: boolean;
}) {
  const { round, state, points = 0, fresh } = props;
  if (state === "skipped") {
    return (
      <div className="place skipped" aria-hidden="true">
        <div className="paper">Skipped</div>
      </div>
    );
  }
  return (
    <div className={`place ${state}`} aria-hidden="true">
      <div className="paper perf">
        <svg className="art" viewBox="0 0 50 60" preserveAspectRatio="xMidYMid slice">
          {ART[(round - 1) % ART.length]}
        </svg>
      </div>
      {state === "complete" && (
        <Postmark
          text={String(points)}
          className={`${points === 200 ? "red" : ""} ${fresh ? "a-thump" : ""}`}
        />
      )}
    </div>
  );
}

export function Notice(props: {
  title: string;
  children: ReactNode;
  action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  return (
    <div className="notice" role="alert">
      <Icon name="warning" />
      <p>
        <b>{props.title}</b>
        {props.children}
      </p>
      {props.action && (
        <button
          type="button"
          className="btn quiet"
          disabled={props.action.disabled}
          onClick={props.action.onClick}
        >
          {props.action.label}
        </button>
      )}
    </div>
  );
}

export function Credit() {
  return (
    <p className="credit">
      Place data from <a href="https://www.geonames.org/">GeoNames</a> (
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), adapted.
    </p>
  );
}

const COUNT_UP_MS = 650;

/** Counts up to a number. Screen readers and reduced motion get the final value at once. */
export function CountUp({ to, animate }: { to: number; animate: boolean }) {
  const [shown, setShown] = useState(animate ? 0 : to);
  useEffect(() => {
    const still = !animate || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = still ? 1 : Math.min(1, Math.max(0, now - start) / COUNT_UP_MS);
      setShown(Math.round(to * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, animate]);
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr">{to}</span>
    </>
  );
}
