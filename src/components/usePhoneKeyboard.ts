"use client";

import { type RefObject, useEffect } from "react";

const KEYBOARD_MIN_HEIGHT = 120;

/**
 * Keeps the game inside the part of the screen above a phone's keyboard. iPhones lay the keyboard
 * over the page instead of resizing it, so CSS alone cannot tell that it is open.
 */
export function usePhoneKeyboard(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !matchMedia("(pointer: coarse)").matches) return;
    let width = 0;
    let fullHeight = 0;

    function fit() {
      const element = root.current;
      if (!element || !viewport) return;
      if (viewport.scale > 1.01) return; // zoomed in by hand
      if (viewport.width !== width) {
        width = viewport.width; // turned on its side
        fullHeight = 0;
      }
      fullHeight = Math.max(fullHeight, viewport.height);
      const open =
        document.activeElement instanceof HTMLInputElement &&
        viewport.height < fullHeight - KEYBOARD_MIN_HEIGHT;
      element.toggleAttribute("data-keyboard", open);
      if (open) {
        element.style.setProperty("--visible-height", `${viewport.height}px`);
        window.scrollTo(0, 0);
      } else {
        element.style.removeProperty("--visible-height");
      }
    }

    fit();
    viewport.addEventListener("resize", fit);
    document.addEventListener("focusin", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      document.removeEventListener("focusin", fit);
    };
  }, [root]);
}
