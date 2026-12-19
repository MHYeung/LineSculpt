import React from "react";

export function OvertecMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      role="img"
      aria-label="OVERTEC"
      className={className}
    >
      <rect x="48" y="22" width="104" height="8" fill="#EFECE2" />
      <path
        d="M62 162a54 54 0 1 1 76 0"
        fill="none"
        stroke="#EFECE2"
        strokeWidth="13"
        strokeLinecap="butt"
      />
      <path
        d="M60 68c12-18 68-18 80 0"
        fill="none"
        stroke="#F7B987"
        strokeWidth="13"
        strokeLinecap="butt"
      />
      <path
        d="M54 98 100 180 146 98"
        fill="none"
        stroke="#EFECE2"
        strokeWidth="13"
        strokeLinejoin="miter"
        strokeLinecap="butt"
      />
    </svg>
  );
}
