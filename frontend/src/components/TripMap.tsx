import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import type { Activity, Proposal, Trip } from "../types";

// Fix default Leaflet icon in Vite
const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});
L.Marker.prototype.options.icon = defaultIcon;

const DAY_COLORS = [
  "#1F3123","#BE6C11","#CFAC7F","#304a37","#9e590d",
  "#1F3123","#BE6C11","#CFAC7F","#1F3123","#BE6C11",
];

function dayColor(day: number): string {
  return DAY_COLORS[(Math.max(1, day) - 1) % DAY_COLORS.length];
}

function makeNumberedIcon(num: number, color: string, focused: boolean): L.DivIcon {
  const size = focused ? 34 : 28;
  const shadow = focused
    ? `0 0 0 3px #F0DFC1, 0 0 0 5px ${color}, 0 4px 12px rgba(31,49,35,0.40)`
    : "0 2px 8px rgba(31,49,35,0.30)";
  return L.divIcon({
    className: "",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};color:#F0DFC1;font-weight:800;font-size:12px;font-family:'Baloo 2',cursive;display:flex;align-items:center;justify-content:center;border:2.5px solid rgba(240,223,193,0.6);box-shadow:${shadow};">${num}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function FitBounds({
  points,
  tripKey,
}: {
  points: [number, number][];
  tripKey: string;
}) {
  const map = useMap();

  useEffect(() => {
    const applyBounds = () => {
      map.invalidateSize();
      if (points.length === 1) {
        map.setView(points[0], 13);
      } else if (points.length > 1) {
        map.fitBounds(points, { padding: [36, 36] });
      }
    };

    applyBounds();

    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      if (container.offsetWidth > 0 && container.offsetHeight > 0) {
        applyBounds();
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, tripKey, points]);

  return null;
}

interface TripMapProps {
  trip: Trip | null;
  selectedDay: number | "all";
  proposal: Proposal | null;
  focusedActivityId: string | null;
  onSelectActivity: (id: string) => void;
}

export function TripMap({
  trip,
  selectedDay,
  proposal,
  focusedActivityId,
  onSelectActivity,
}: TripMapProps) {
  const markerRefs = useRef<Record<string, L.Marker>>({});
  const isPreview = proposal?.status === "pending";
  const displayTrip = isPreview ? proposal.new_trip : trip;

  const visibleDays = useMemo(() => {
    if (!displayTrip) return [];
    if (selectedDay === "all") return displayTrip.days;
    return displayTrip.days.filter((d) => d.day === selectedDay);
  }, [displayTrip, selectedDay]);

  const oldVisibleDays = useMemo(() => {
    if (!isPreview || !trip) return [];
    if (selectedDay === "all") return trip.days;
    return trip.days.filter((d) => d.day === selectedDay);
  }, [isPreview, trip, selectedDay]);

  const allPoints = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = [];
    for (const d of visibleDays) {
      for (const a of d.items) {
        if (a.lat != null && a.lon != null) pts.push([a.lat, a.lon]);
      }
    }
    return pts;
  }, [visibleDays]);

  useEffect(() => {
    if (focusedActivityId && markerRefs.current[focusedActivityId]) {
      markerRefs.current[focusedActivityId].openPopup();
    }
  }, [focusedActivityId]);

  if (!displayTrip || allPoints.length === 0) {
    return (
      <div className="h-full min-h-[340px] rounded-3xl flex flex-col items-center justify-center p-6 text-center"
        style={{ background:"#F0DFC1", border:"1.5px solid rgba(207,172,127,0.55)" }}>
        <span className="text-5xl mb-3">🗺️</span>
        <p className="font-display font-bold text-sm" style={{ color:"#1F3123" }}>Interactive Map</p>
        <p className="text-xs mt-1" style={{ color:"rgba(31,49,35,0.55)" }}>Plan a trip with geocoded stops to explore markers and routes.</p>
      </div>
    );
  }

  const tripKey = `${displayTrip.trip_id}-${displayTrip.version}-${selectedDay}-${isPreview}`;

  return (
    <div className="h-full min-h-[360px] flex flex-col rounded-3xl overflow-hidden"
      style={{ background:"#F0DFC1", border:"1.5px solid rgba(207,172,127,0.55)" }}>
      <div className="px-4 py-2.5 flex items-center justify-between text-xs"
        style={{ background:"#1F3123", borderBottom:"1.5px solid rgba(207,172,127,0.20)" }}>
        <span className="font-display font-bold" style={{ color:"#F0DFC1" }}>
          🗺️ Route Map {isPreview ? <span style={{ color:"#CFAC7F", fontWeight:400, marginLeft:"4px" }}>(preview)</span> : ""}
        </span>
        <div className="flex items-center gap-2">
          {visibleDays.map((d) => (
            <span key={d.day} className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color:"#CFAC7F" }}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: dayColor(d.day), border:"1px solid rgba(240,223,193,0.40)" }} />
              D{d.day}
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-[320px]">
        <MapContainer center={allPoints[0]} zoom={12} scrollWheelZoom={true}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds points={allPoints} tripKey={tripKey} />

          {/* Old dashed polylines when previewing a pending proposal */}
          {oldVisibleDays.map((d) => {
            const pts: [number, number][] = d.items
              .filter((a) => a.lat != null && a.lon != null)
              .map((a) => [a.lat as number, a.lon as number]);
            if (pts.length < 2) return null;
            return (
              <Polyline
                key={`old-${d.day}`}
                positions={pts}
                pathOptions={{
                  color: "#94a3b8",
                  weight: 3,
                  dashArray: "6, 8",
                  opacity: 0.7,
                }}
              />
            );
          })}

          {/* Active / New solid polylines & numbered markers per day */}
          {visibleDays.map((d) => {
            const color = dayColor(d.day);
            const geoItems: Activity[] = d.items.filter(
              (a) => a.lat != null && a.lon != null
            );
            const pts: [number, number][] = geoItems.map((a) => [
              a.lat as number,
              a.lon as number,
            ]);
            return (
              <div key={`layer-${d.day}`}>
                {pts.length > 1 && (
                  <Polyline
                    positions={pts}
                    pathOptions={{ color, weight: 4, opacity: 0.9 }}
                  />
                )}
                {geoItems.map((act, idx) => (
                  <Marker
                    key={act.id}
                    position={[act.lat as number, act.lon as number]}
                    icon={makeNumberedIcon(
                      idx + 1,
                      color,
                      focusedActivityId === act.id
                    )}
                    ref={(ref) => {
                      if (ref) markerRefs.current[act.id] = ref;
                    }}
                    eventHandlers={{
                      click: () => onSelectActivity(act.id),
                    }}
                  >
                    <Popup>
                      <div className="text-slate-900 text-xs space-y-0.5 max-w-[200px]">
                        <div className="font-bold">
                          Day {act.day} #{idx + 1}: {act.place}
                        </div>
                        <div className="text-slate-600">
                          {act.start_time} – {act.end_time} · {act.category}
                        </div>
                        {act.description && (
                          <div className="text-slate-700">{act.description}</div>
                        )}
                        <div className="font-medium text-emerald-700">
                          {act.cost} {displayTrip.currency}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </div>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}
