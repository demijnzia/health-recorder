import React from "react";

// The moon: "calm" | "happy" | "worried" | "sad" | "frozen". Motion lives in index.css.
const BODY = { calm: "#E8A649", happy: "#F2B655", worried: "#E58F45", sad: "#8B90AC", frozen: "#9CC4E4" };
const SHADE = { calm: "#CF8C33", happy: "#DC9A3A", worried: "#C87231", sad: "#6F7594", frozen: "#78A6CC" };
const INK = "#1A1300";

const line = { fill: "none", stroke: INK, strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" };

function Face({ mood }) {
  if (mood === "happy") return (
    <g>
      <path {...line} d="M38 58 q7 -9 14 0 M68 58 q7 -9 14 0" />
      <path d="M46 70 h28 a14 14 0 0 1 -28 0 z" fill={INK} />
      <path d="M53 81 q7 -6 14 0 q-7 5 -14 0" fill="#C97B84" />
      <circle cx="33" cy="69" r="5" fill="#C97B84" opacity="0.6" /><circle cx="87" cy="69" r="5" fill="#C97B84" opacity="0.6" />
    </g>
  );
  if (mood === "worried") return (
    <g>
      <path {...line} strokeWidth="3.5" d="M36 47 l13 -5 M84 47 l-13 -5" />
      <circle cx="45" cy="60" r="8" fill="#fff" /><circle cx="75" cy="60" r="8" fill="#fff" />
      <g className="m-dart"><circle cx="45" cy="60" r="3.6" fill={INK} /><circle cx="75" cy="60" r="3.6" fill={INK} /></g>
      <path {...line} d="M47 81 q4.5 -6 9 0 t9 0 t8 0" />
    </g>
  );
  if (mood === "sad") return (
    <g>
      <path {...line} strokeWidth="3.5" d="M36 52 l12 -5 M84 52 l-12 -5" />
      <path {...line} d="M38 61 q7 5 14 0 M68 61 q7 5 14 0" />
      <path {...line} d="M49 84 q11 -10 22 0" />
    </g>
  );
  if (mood === "frozen") return (
    <g>
      <path {...line} d="M39 55 l9 5 l-9 5 M81 55 l-9 5 l9 5" />
      <path {...line} strokeWidth="3.5" d="M46 79 l5 -4 l5 4 l5 -4 l5 4 l5 -4 l4 4" />
    </g>
  );
  return (
    <g>
      <g className="m-blink"><circle cx="45" cy="60" r="5" fill={INK} /><circle cx="75" cy="60" r="5" fill={INK} /></g>
      <path {...line} d="M51 76 q9 7 18 0" />
    </g>
  );
}

function Extras({ mood }) {
  const star = "M0 -7 L1.8 -1.8 L7 0 L1.8 1.8 L0 7 L-1.8 1.8 L-7 0 L-1.8 -1.8 Z";
  if (mood === "happy") return [[12, 26, 0], [108, 22, 0.35], [110, 92, 0.7], [10, 88, 0.5]].map(([x, y, d]) => (
    <g key={d} transform={`translate(${x} ${y})`}><path className="m-twinkle" style={{ animationDelay: `${d}s` }} d={star} fill="#ECE7DA" /></g>
  ));
  const drop = "M0 -8 C4 -2 6 1 6 4 A6 6 0 0 1 -6 4 C-6 1 -4 -2 0 -8 Z";
  if (mood === "worried") return <g transform="translate(98 34)"><path className="m-sweat" d={drop} fill="#9CC4E4" /></g>;
  if (mood === "sad") return <g transform="translate(40 73)"><path className="m-tear" d={drop} fill="#9CC4E4" transform="scale(0.8)" /></g>;
  if (mood === "frozen") return (
    <g>
      <path d="M21 41 A44 44 0 0 1 99 41 L92 38 L88 52 L81 37 L73 47 L65 34 L57 46 L49 35 L41 50 L35 37 L28 45 Z" fill="#ECF5FC" />
      {[[10, 30, 0], [110, 40, 0.8], [104, 100, 1.5]].map(([x, y, d]) => (
        <g key={d} transform={`translate(${x} ${y})`}><path className="m-flake" style={{ animationDelay: `${d}s` }} d="M0 -6 V6 M-5 -3 L5 3 M-5 3 L5 -3" stroke="#ECF5FC" strokeWidth="2" strokeLinecap="round" /></g>
      ))}
    </g>
  );
  return null;
}

export default function Mascot({ mood = "calm", size = 120 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={{ overflow: "visible", flexShrink: 0 }}>
      <g className={`m-body m-${mood}`}>
        <circle cx="60" cy="62" r="46" fill={BODY[mood]} />
        <g fill={SHADE[mood]} opacity="0.55"><circle cx="84" cy="33" r="7" /><circle cx="29" cy="83" r="5" /><circle cx="90" cy="86" r="8" /><circle cx="60" cy="29" r="4" /></g>
        <Face mood={mood} />
        <Extras mood={mood} />
      </g>
    </svg>
  );
}
