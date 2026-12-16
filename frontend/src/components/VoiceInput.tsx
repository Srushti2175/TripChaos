import { useEffect, useState } from "react";
import { Mic, MicOff } from "lucide-react";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechConstructor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface VoiceInputProps {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}

export function VoiceInput({ onTranscript, disabled }: VoiceInputProps) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    setSupported(Boolean(getSpeechConstructor()));
  }, []);

  // Hidden if unsupported by browser
  if (!supported) {
    return null;
  }

  const handleListen = () => {
    const SpeechRec = getSpeechConstructor();
    if (!SpeechRec) return;

    const recognition = new SpeechRec();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      if (transcript) onTranscript(transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    setListening(true);
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={handleListen}
      disabled={disabled || listening}
      aria-label={listening ? "Listening for voice input" : "Speak trip or disruption"}
      title="Speak (en-IN)"
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border-2 transition focus:outline-none disabled:opacity-50"
      style={listening
        ? { background:"rgba(190,108,17,0.15)", borderColor:"rgba(190,108,17,0.50)", color:"#BE6C11" }
        : { background:"rgba(207,172,127,0.20)", borderColor:"rgba(207,172,127,0.55)", color:"#1F3123" }}
    >
      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
      <span>{listening ? "Listening…" : "🎙️ Voice"}</span>
    </button>
  );
}
