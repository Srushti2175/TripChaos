/** Inline SVG travel doodles — recoloured for the new 4-colour palette. */

// Palette constants
const F = "#1F3123"; // forest (dark green)
const A = "#BE6C11"; // amber
const T = "#CFAC7F"; // tan
const P = "#F0DFC1"; // parchment

export function Plane({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M4 14 L40 3 L50 14 L40 23 L4 14Z" fill={T} stroke={F} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M22 14 L31 5 L40 14" fill={P} stroke={F} strokeWidth="1.3"/>
      <path d="M22 14 L26 23 L33 20 L31 14" fill={A} stroke={F} strokeWidth="1.3" opacity="0.8"/>
      <circle cx="43" cy="11" r="2.5" fill={A} stroke={F} strokeWidth="1"/>
    </svg>
  );
}

export function Suitcase({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 38" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="2" y="12" width="40" height="24" rx="5" fill={T} stroke={F} strokeWidth="1.6"/>
      <rect x="14" y="4" width="16" height="11" rx="4" fill="none" stroke={F} strokeWidth="1.6"/>
      <rect x="2" y="22" width="40" height="2.5" fill={A}/>
      <circle cx="8"  cy="36" r="3" fill={F}/>
      <circle cx="36" cy="36" r="3" fill={F}/>
      <rect x="18" y="16" width="8" height="8" rx="2.5" fill={A} stroke={F} strokeWidth="1.2"/>
    </svg>
  );
}

export function Compass({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="22" cy="22" r="20" fill={P} stroke={F} strokeWidth="1.6"/>
      <circle cx="22" cy="22" r="14" fill="none" stroke={T} strokeWidth="1" strokeDasharray="3 3"/>
      <path d="M22 6 L24.2 19 L22 22 L19.8 19Z" fill={A} stroke={F} strokeWidth="1"/>
      <path d="M22 38 L24.2 25 L22 22 L19.8 25Z" fill={F} stroke={F} strokeWidth="1"/>
      <path d="M6 22 L19 19.8 L22 22 L19 24.2Z" fill={T} stroke={F} strokeWidth="1"/>
      <path d="M38 22 L25 24.2 L22 22 L25 19.8Z" fill={T} stroke={F} strokeWidth="1"/>
      <circle cx="22" cy="22" r="2.5" fill={F}/>
    </svg>
  );
}

export function LocationPin({ className = "", color = A }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M14 2C7.4 2 2 7.4 2 14C2 24 14 34 14 34C14 34 26 24 26 14C26 7.4 20.6 2 14 2Z" fill={color} stroke={F} strokeWidth="1.6"/>
      <circle cx="14" cy="14" r="5" fill={P} stroke={F} strokeWidth="1.3"/>
    </svg>
  );
}

export function Sun({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="22" cy="22" r="9" fill={A} stroke={F} strokeWidth="1.6"/>
      {[0,45,90,135,180,225,270,315].map((deg, i) => (
        <line key={i}
          x1={22 + 12*Math.cos(deg*Math.PI/180)} y1={22 + 12*Math.sin(deg*Math.PI/180)}
          x2={22 + 18*Math.cos(deg*Math.PI/180)} y2={22 + 18*Math.sin(deg*Math.PI/180)}
          stroke={F} strokeWidth="1.8" strokeLinecap="round"/>
      ))}
      <circle cx="19" cy="20" r="1.6" fill={F}/>
      <circle cx="25" cy="20" r="1.6" fill={F}/>
      <path d="M19 25 Q22 28 25 25" stroke={F} strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  );
}

export function RainCloud({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 44" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M12 26 Q10 16 20 14 Q21 7 30 7 Q39 7 41 14 Q50 13 48 26Z" fill={T} stroke={F} strokeWidth="1.6"/>
      {[14,22,30,38].map((x,i)=>(
        <line key={i} x1={x} y1={30} x2={x-3} y2={42} stroke={A} strokeWidth="2.2" strokeLinecap="round"/>
      ))}
    </svg>
  );
}

export function Map({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 42" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="4" y="5" width="44" height="32" rx="4" fill={P} stroke={F} strokeWidth="1.6"/>
      <path d="M4 10 Q12 13 20 7 Q28 3 36 8 Q44 13 48 10" stroke={T} strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M4 22 Q12 19 20 24 Q28 29 36 24 Q44 19 48 22" stroke={F} strokeWidth="1.5" strokeLinecap="round" opacity="0.4"/>
      <circle cx="24" cy="17" r="4" fill={A} stroke={F} strokeWidth="1.2"/>
      <line x1="24" y1="21" x2="24" y2="29" stroke={F} strokeWidth="1.1" strokeDasharray="2 2"/>
      <ellipse cx="4"  cy="21" rx="3.5" ry="16" fill={T} stroke={F} strokeWidth="1.3" opacity="0.6"/>
      <ellipse cx="48" cy="21" rx="3.5" ry="16" fill={T} stroke={F} strokeWidth="1.3" opacity="0.6"/>
    </svg>
  );
}

export function Train({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 36" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="6" y="4" width="44" height="24" rx="6" fill={F} stroke={T} strokeWidth="1.6"/>
      <rect x="12" y="10" width="12" height="10" rx="3" fill={P} stroke={T} strokeWidth="1.3"/>
      <rect x="32" y="10" width="12" height="10" rx="3" fill={P} stroke={T} strokeWidth="1.3"/>
      <rect x="6" y="20" width="44" height="4"  fill={A} opacity="0.5"/>
      <rect x="2" y="28" width="52" height="2"  rx="1" fill={F}/>
      <circle cx="14" cy="32" r="3" fill={F} stroke={T} strokeWidth="1"/>
      <circle cx="28" cy="32" r="3" fill={F} stroke={T} strokeWidth="1"/>
      <circle cx="42" cy="32" r="3" fill={F} stroke={T} strokeWidth="1"/>
    </svg>
  );
}

export function Backpacker({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Hat */}
      <ellipse cx="38" cy="24" rx="17" ry="5"  fill={A} stroke={F} strokeWidth="1.6"/>
      <rect x="24" y="8"  width="28" height="18" rx="14" fill={A} stroke={F} strokeWidth="1.6"/>
      <rect x="24" y="19" width="28" height="5"  rx="2"  fill={F} stroke={F} strokeWidth="1"/>
      {/* Face */}
      <circle cx="38" cy="17" r="12" fill={T} stroke={F} strokeWidth="1.6"/>
      <circle cx="34" cy="15" r="1.8" fill={F}/>
      <circle cx="42" cy="15" r="1.8" fill={F}/>
      <path d="M34 21 Q38 24.5 42 21" stroke={F} strokeWidth="1.4" strokeLinecap="round"/>
      {/* Body */}
      <rect x="26" y="28" width="24" height="30" rx="6" fill={T} stroke={F} strokeWidth="1.6"/>
      {/* Backpack */}
      <rect x="40" y="30" width="22" height="28" rx="6" fill={F} stroke={T} strokeWidth="1.5"/>
      <rect x="44" y="36" width="14" height="10" rx="3" fill={A} stroke={T} strokeWidth="1.2" opacity="0.8"/>
      {/* Straps */}
      <path d="M42 30 Q35 38 36 54" stroke={F} strokeWidth="1.4" strokeLinecap="round"/>
      <path d="M60 30 Q67 38 66 54" stroke={F} strokeWidth="1.4" strokeLinecap="round"/>
      {/* Phone */}
      <rect x="50" y="44" width="10" height="14" rx="2.5" fill={T} stroke={F} strokeWidth="1.2"/>
      <rect x="52" y="46" width="6"  height="9"  rx="1.5" fill={P}/>
      {/* Legs */}
      <rect x="27" y="56" width="9" height="18" rx="4.5" fill={F}/>
      <rect x="40" y="56" width="9" height="18" rx="4.5" fill={F}/>
      {/* Shoes */}
      <ellipse cx="31" cy="74" rx="8" ry="4" fill={A} stroke={F} strokeWidth="1.3"/>
      <ellipse cx="44" cy="74" rx="8" ry="4" fill={A} stroke={F} strokeWidth="1.3"/>
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="18" cy="18" r="17" fill={F} stroke={T} strokeWidth="1.8"/>
      <path d="M8 15 Q12 11 18 14 Q17 20 11 21Z" fill={T} stroke={P} strokeWidth="0.8" opacity="0.8"/>
      <path d="M20 10 Q27 9 29 16 Q30 23 25 24 Q20 25 19 19Z" fill={T} stroke={P} strokeWidth="0.8" opacity="0.8"/>
      <path d="M13 24 Q17 22 20 26 Q18 30 13 31Z" fill={T} stroke={P} strokeWidth="0.8" opacity="0.6"/>
      <circle cx="18" cy="18" r="3.5" fill={A} stroke={P} strokeWidth="1"/>
    </svg>
  );
}

export function CategoryIcon({ cat, className = "" }: { cat: string; className?: string }) {
  const map: Record<string, { emoji: string; bg: string; fg: string }> = {
    food:        { emoji: "🍜", bg: A,    fg: P },
    sightseeing: { emoji: "🏛️", bg: F,    fg: P },
    flight:      { emoji: "✈️", bg: T,    fg: F },
    train:       { emoji: "🚆", bg: F,    fg: P },
    transport:   { emoji: "🚌", bg: A,    fg: P },
    shopping:    { emoji: "🛍️", bg: T,    fg: F },
    rest:        { emoji: "🛏️", bg: P,    fg: F },
    activity:    { emoji: "🎯", bg: A,    fg: P },
  };
  const { emoji, bg } = map[cat] ?? { emoji: "📍", bg: T, fg: F };
  return (
    <span
      className={`inline-flex items-center justify-center w-9 h-9 rounded-full border-2 text-base shrink-0 ${className}`}
      style={{ background: bg, borderColor: "rgba(31,49,35,0.20)" }}
      aria-hidden="true"
    >
      {emoji}
    </span>
  );
}
