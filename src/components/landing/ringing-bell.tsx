"use client";

import { useState } from "react";
import { StudioObject } from "./studio-object";
import styles from "./ringing-bell.module.css";

/** Каждое нажатие перезапускает анимацию колокольчика. */
export function RingingBell({ label }: { label: string }) {
  const [strike, setStrike] = useState(0);

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setStrike((previous) => previous + 1)}
      className="relative isolate mx-auto -my-3 block size-40 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-hero-foreground sm:size-44"
    >
      <span key={strike} className={strike ? `block size-full ${styles.ringing}` : "block size-full"}>
        <StudioObject src="/landing/bell.webp" tone="dark" className="size-full" />
      </span>
    </button>
  );
}
