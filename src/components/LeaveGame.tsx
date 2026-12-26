"use client";

import { useRef } from "react";
import { Icon } from "./ui";

/** Goes back to the start screen, after asking: the game cannot be picked up again. */
export function LeaveGame({ onLeave }: { onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="leave" onClick={() => dialog.current?.showModal()}>
        <Icon name="back" />
        Leave
      </button>
      <dialog ref={dialog} className="ask-leave" aria-labelledby="leave-title">
        <h2 id="leave-title">Leave this game?</h2>
        <p>You&apos;ll go back to the home page and lose this game&apos;s score.</p>
        <div className="acts">
          <button type="button" className="btn quiet" onClick={() => dialog.current?.close()}>
            Keep playing
          </button>
          <button type="button" className="btn main" onClick={onLeave}>
            Leave game
          </button>
        </div>
      </dialog>
    </>
  );
}
