import { useNavigate } from "react-router-dom";
import { ArrowRight, Sparkles, Shield, Clock, CloudRain, MessageSquare, Map as MapIcon, ChevronRight } from "lucide-react";
import { Plane, Suitcase, Compass, LocationPin, Sun, RainCloud, Map, Train, Backpacker, Logo } from "../components/Doodles";const STEPS = [
  { n:"01", emoji:"✍️", title:"Tell us where you want to go",   body:"Describe your trip in plain language, attach a photo, ticket PDF or just speak.", bg:"#1F3123", accent:"#CFAC7F" },
  { n:"02", emoji:"✨", title:"Let AI create your adventure",    body:"Gemini calls live weather, geocoding and places APIs to build a full day-by-day itinerary.", bg:"#BE6C11", accent:"#F0DFC1" },
  { n:"03", emoji:"🗺️", title:"Explore your itinerary",         body:"Browse your plan on a beautiful timeline, switch to the interactive map, check forecasts.", bg:"#1F3123", accent:"#CFAC7F" },
  { n:"04", emoji:"⚡", title:"Handle unexpected travel chaos",  body:"Flight delayed? Raining? Trigger AI replanning — changes the minimum possible.", bg:"#BE6C11", accent:"#F0DFC1" },
];

const WHY = [
  { icon: Clock,         title:"Save hours",          body:"Full geocoded itinerary in seconds.",     dark:true  },
  { icon: CloudRain,     title:"Weather-smart",        body:"Real Open-Meteo forecasts every day.",   dark:false },
  { icon: Shield,        title:"Minimal-diff replan",  body:"AI changes only what's broken.",         dark:true  },
  { icon: MessageSquare, title:"Multimodal input",     body:"Text, voice, photos and PDF tickets.",   dark:false },
  { icon: MapIcon,       title:"Live map view",        body:"Colourful pins and day-by-day routes.",  dark:true  },
  { icon: Sparkles,      title:"Gemini 2.5 Flash",     body:"State-of-the-art AI with tool calling.", dark:false },
];

export function LandingPage() {
  const nav = useNavigate();

  return (
    <div className="min-h-screen font-body" style={{ background:"#F0DFC1", color:"#1F3123" }}>

      {/* ═══ NAVBAR ═══ */}
      <nav style={{ background:"#1F3123", borderBottom:"2px solid rgba(207,172,127,0.25)" }}
        className="sticky top-0 z-50 px-5 sm:px-10 h-14 flex items-center justify-between">
        <button onClick={() => nav("/")} className="flex items-center gap-2.5">
          <Logo className="w-8 h-8" />
          <span className="font-display font-bold text-lg" style={{ color:"#F0DFC1" }}>
            TripChaos <span style={{ color:"#BE6C11" }}>AI</span>
          </span>
        </button>
        <div className="flex items-center gap-2">
          <button onClick={() => nav("/login")}  className="btn-ghost   text-xs py-2 px-4" style={{ color:"#CFAC7F", borderColor:"rgba(207,172,127,0.40)" }}>Log in</button>
          <button onClick={() => nav("/signup")} className="btn-primary text-xs py-2 px-4">Get started</button>
        </div>
      </nav>

      {/* ═══ HERO ═══ */}
      <section className="relative overflow-hidden px-5 sm:px-10 pt-16 pb-20 max-w-6xl mx-auto">
        <Plane       className="absolute top-6   left-4      w-16 opacity-45 doodle-a pointer-events-none" />
        <Sun         className="absolute top-10  right-8     w-14 opacity-40 doodle-b pointer-events-none" />
        <LocationPin className="absolute top-28  left-[11%]  w-9  opacity-55 doodle-c pointer-events-none" />
        <Suitcase    className="absolute bottom-16 right-[6%] w-14 opacity-35 doodle-b pointer-events-none" />
        <Compass     className="absolute bottom-10 left-[5%] w-12 opacity-40 doodle-d pointer-events-none" />

        <div className="grid lg:grid-cols-2 gap-12 items-center relative z-10">
          {/* copy */}
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold mb-5"
              style={{ background:"rgba(190,108,17,0.15)", border:"1px solid rgba(190,108,17,0.40)", color:"#BE6C11" }}>
              <Sparkles className="w-3.5 h-3.5" /> Powered by Gemini AI
            </span>

            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[3.4rem] leading-tight mb-5"
              style={{ color:"#1F3123" }}>
              Your next<br />
              <span style={{ color:"#BE6C11" }}>adventure</span><br />
              starts here.
            </h1>

            <p className="text-base sm:text-lg max-w-lg mx-auto lg:mx-0 mb-8 leading-relaxed" style={{ color:"rgba(31,49,35,0.72)" }}>
              TripChaos AI creates personalised, geocoded travel itineraries in seconds — and adapts them beautifully when plans go sideways.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
              <button onClick={() => nav("/signup")} className="btn-primary text-sm py-3 px-7">
                Plan My Trip <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={() => nav("/login")} className="btn-secondary text-sm py-3 px-7">
                Log in <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 justify-center lg:justify-start mt-6">
              {["Gemini 2.5","Open-Meteo","OpenStreetMap"].map(t => (
                <span key={t} className="tag text-[11px]">{t}</span>
              ))}
            </div>
          </div>

          {/* hero image */}
          <div className="relative flex justify-center items-center">
            <div className="card shadow-card-lg p-3 max-w-sm w-full mx-auto relative">
              <img src="/img/Screenshot 2026-12-15 185734.png"
                alt="Illustrated traveler with a map"
                className="rounded-2xl w-full" />
              <span className="absolute -top-3 -right-3 stamp rotate-6"
                style={{ background:"#BE6C11", color:"#F0DFC1", borderColor:"#9e590d" }}>
                ✨ AI Powered
              </span>
              <span className="absolute -bottom-3 -left-3 stamp -rotate-3"
                style={{ background:"#1F3123", color:"#CFAC7F", borderColor:"rgba(207,172,127,0.5)" }}>
                🌍 Real-time data
              </span>
            </div>
            <Backpacker className="absolute -right-6 bottom-0 w-24 drop-shadow-lg doodle-b hidden lg:block" />
          </div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS ═══ */}
      <section style={{ background:"#1F3123" }} className="px-5 sm:px-10 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-[10px] font-black uppercase tracking-widest block mb-2" style={{ color:"#CFAC7F" }}>The Journey</span>
            <h2 className="font-display font-bold text-3xl sm:text-4xl" style={{ color:"#F0DFC1" }}>How to use TripChaos AI</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {STEPS.map((s) => (
              <div key={s.n}
                className="rounded-3xl p-6 text-center hover:-translate-y-1 transition-transform duration-200"
                style={{ background: s.bg, border:`1.5px solid rgba(207,172,127,0.20)` }}>
                <div className="w-14 h-14 rounded-full flex items-center justify-center text-2xl mx-auto mb-3"
                  style={{ background:"rgba(240,223,193,0.12)", border:`2px solid rgba(207,172,127,0.30)` }}>
                  {s.emoji}
                </div>
                <div className="font-display font-bold text-4xl mb-1" style={{ color:"rgba(240,223,193,0.12)" }}>{s.n}</div>
                <h3 className="font-display font-bold text-sm mb-2" style={{ color: s.accent }}>{s.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color:"rgba(240,223,193,0.65)" }}>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ DISRUPTION CALLOUT ═══ */}
      <section className="px-5 sm:px-10 py-16 max-w-5xl mx-auto">
        <div className="rounded-3xl p-7 sm:p-10 flex flex-col sm:flex-row gap-8 items-center"
          style={{ background:"#1F3123", border:"1.5px solid rgba(207,172,127,0.20)" }}>
          <div className="flex gap-4 shrink-0">
            <RainCloud className="w-16 doodle-a" />
            <Train className="w-16 doodle-b" />
          </div>
          <div>
            <h3 className="font-display font-bold text-2xl mb-3" style={{ color:"#F0DFC1" }}>Plans change. We've got you. ⚡</h3>
            <p className="mb-5 leading-relaxed text-sm" style={{ color:"rgba(207,172,127,0.85)" }}>
              Flight delayed? Heavy rain? Attraction closed? Just trigger a disruption and our AI
              proposes the minimum number of changes — keeping your original itinerary as intact as possible.
            </p>
            <button onClick={() => nav("/signup")} className="btn-primary text-sm">
              Try Disruption Replanning →
            </button>
          </div>
        </div>
      </section>

      {/* ═══ WHY ═══ */}
      <section style={{ background:"#1F3123" }} className="px-5 sm:px-10 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-[10px] font-black uppercase tracking-widest block mb-2" style={{ color:"#CFAC7F" }}>The Goods</span>
            <h2 className="font-display font-bold text-3xl sm:text-4xl" style={{ color:"#F0DFC1" }}>Why TripChaos AI?</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {WHY.map(({ icon: Icon, title, body, dark }) => (
              <div key={title}
                className="rounded-3xl p-5 flex gap-4 hover:-translate-y-0.5 transition-transform duration-200"
                style={{
                  background: dark ? "rgba(207,172,127,0.10)" : "rgba(190,108,17,0.12)",
                  border: "1.5px solid rgba(207,172,127,0.18)",
                }}>
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: dark ? "rgba(207,172,127,0.15)" : "#BE6C11", border:"1.5px solid rgba(207,172,127,0.25)" }}>
                  <Icon className="w-5 h-5" style={{ color: dark ? "#CFAC7F" : "#F0DFC1" }} />
                </div>
                <div>
                  <h4 className="font-display font-bold text-sm mb-1" style={{ color:"#F0DFC1" }}>{title}</h4>
                  <p className="text-xs leading-relaxed" style={{ color:"rgba(207,172,127,0.75)" }}>{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section className="px-5 py-20 text-center relative overflow-hidden">
        <Map      className="absolute left-5  top-5    w-16 opacity-25 doodle-c pointer-events-none" />
        <Suitcase className="absolute right-6 bottom-6 w-14 opacity-25 doodle-b pointer-events-none" />
        <Backpacker className="w-20 mx-auto mb-5 doodle-a" />
        <h2 className="font-display font-bold text-3xl sm:text-4xl mb-4" style={{ color:"#1F3123" }}>
          Ready to plan your next adventure?
        </h2>
        <p className="max-w-md mx-auto mb-8 text-sm" style={{ color:"rgba(31,49,35,0.65)" }}>
          Join travellers worldwide who plan smarter with TripChaos AI. Free to use — no card required.
        </p>
        <button onClick={() => nav("/signup")} className="btn-primary text-sm py-3 px-9">
          🚀 Start Planning Free
        </button>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer style={{ background:"#1F3123", borderTop:"2px solid rgba(207,172,127,0.18)" }}
        className="py-6 px-5 text-center text-xs">
        <span style={{ color:"#CFAC7F" }}>© 2026 TripChaos AI · Powered by Gemini, Open-Meteo &amp; OpenStreetMap</span>
      </footer>
    </div>
  );
}
