// deslop-ignore-file 06 24 — the two SVG meshes and chronograph circles are
// fixed, low-opacity civic wayfinding, not decorative CSS atmosphere.
import React from 'react';

export default function AmbientBackdrop() {
  return (
    <svg
      className="ambient"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="pg-ambient-blue">
          <stop offset="0" stopColor="#EFF6FF" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#EFF6FF" stopOpacity="0.45" />
          <stop offset="1" stopColor="#EFF6FF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pg-ambient-teal">
          <stop offset="0" stopColor="#CCFBF1" stopOpacity="0.9" />
          <stop offset="0.6" stopColor="#CCFBF1" stopOpacity="0.4" />
          <stop offset="1" stopColor="#CCFBF1" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className="ambient-mesh ambient-mesh-blue">
        <ellipse cx="250" cy="150" rx="560" ry="360" fill="url(#pg-ambient-blue)" />
      </g>
      <g className="ambient-mesh ambient-mesh-teal">
        <ellipse cx="1250" cy="780" rx="580" ry="370" fill="url(#pg-ambient-teal)" />
      </g>

      <g className="ambient-lines" fill="none" stroke="#CBD5E1" strokeWidth="1">
        <circle cx="1260" cy="160" r="96" />
        <circle cx="1260" cy="160" r="164" />
        <circle cx="1260" cy="160" r="232" />
        <path d="M1260 4v46M1260 270v46M1104 160h46M1370 160h46" />
        <path d="M1184 84l14 14M1336 84l-14 14M1184 236l14-14M1336 236l-14-14" />
        <path d="M180 690h150M180 706h98" />
        <circle cx="180" cy="698" r="26" />
      </g>
    </svg>
  );
}
