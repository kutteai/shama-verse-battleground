import { useEffect, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Rectangle,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, Search, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchAddress, type GeocodeResult } from "@/lib/geocoding";
import type { AreaPoint } from "@/lib/locationChallengesAdminApi";

export type DrawnShape = "rectangle" | "polygon";

export const MAX_POLYGON_POINTS = 200;

const FALLBACK_CENTER: [number, number] = [39.5, -98.35];
const FALLBACK_ZOOM = 3;
const SHAPE_STYLE = { color: "#2563eb", fillOpacity: 0.12 };

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

// Small square handles for corners, so they read as editable points rather than pins.
const handleIcon = L.divIcon({
  className: "",
  html: '<div style="width:12px;height:12px;background:#fff;border:2px solid #2563eb;border-radius:2px;box-shadow:0 0 2px rgba(0,0,0,.4)"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

const toLatLng = (p: AreaPoint): [number, number] => [p.lat, p.lng];

const boundsOf = (points: AreaPoint[]): L.LatLngBoundsExpression =>
  L.latLngBounds(points.map(toLatLng));

/** Whether the drawn points make a complete shape the backend will accept. */
export const isShapeComplete = (shape: DrawnShape, points: AreaPoint[]) =>
  shape === "rectangle" ? points.length === 2 : points.length >= 3;

const FitTo = ({ points, fly }: { points: AreaPoint[]; fly: [number, number] | null }) => {
  const map = useMap();
  // The map mounts inside a dialog that animates open; re-measure once visible.
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (points.length >= 2) map.fitBounds(boundsOf(points), { padding: [24, 24] });
      else if (points.length === 1) map.setView(toLatLng(points[0]), 12);
    }, 250);
    return () => clearTimeout(t);
    // Only on mount: later edits should not move the view under the cursor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  useEffect(() => {
    if (fly) map.flyTo(fly, 12, { duration: 0.6 });
  }, [map, fly]);
  return null;
};

const ClickToAdd = ({ onPick }: { onPick: (point: AreaPoint) => void }) => {
  useMapEvents({ click: (e) => onPick({ lat: round6(e.latlng.lat), lng: round6(e.latlng.lng) }) });
  return null;
};

const ShapeLayer = ({ shape, points }: { shape: DrawnShape; points: AreaPoint[] }) => {
  if (shape === "rectangle") {
    return points.length === 2 ? <Rectangle bounds={boundsOf(points)} pathOptions={SHAPE_STYLE} /> : null;
  }
  if (points.length >= 3) return <Polygon positions={points.map(toLatLng)} pathOptions={SHAPE_STYLE} />;
  if (points.length === 2) return <Polyline positions={points.map(toLatLng)} pathOptions={SHAPE_STYLE} />;
  return null;
};

interface AreaShapePickerProps {
  shape: DrawnShape;
  points: AreaPoint[];
  onChange: (points: AreaPoint[]) => void;
  /** Called with a short place name when the admin searches for a place. */
  onPlaceName?: (name: string) => void;
}

/**
 * Draw a rectangle (click two opposite corners) or a polygon (click each
 * corner in order) on the map. Corners can be dragged; Undo removes the last.
 */
const AreaShapePicker = ({ shape, points, onChange, onPlaceName }: AreaShapePickerProps) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [fly, setFly] = useState<[number, number] | null>(null);

  // Explicit search only (Nominatim's usage policy forbids search-as-you-type).
  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 3 || searching) return;
    setSearching(true);
    setSearchError(null);
    try {
      const found = await searchAddress(q);
      setResults(found);
      if (found.length === 0) setSearchError("No places found. Try a fuller name.");
    } catch {
      setResults([]);
      setSearchError("Search failed. Try again, or pan the map yourself.");
    } finally {
      setSearching(false);
    }
  };

  const pickResult = (r: GeocodeResult) => {
    setFly([r.latitude, r.longitude]);
    setResults([]);
    if (r.placeName) onPlaceName?.(r.placeName);
  };

  const addPoint = (point: AreaPoint) => {
    if (shape === "rectangle") {
      // Two clicks make the rectangle; a third starts a new one.
      onChange(points.length >= 2 ? [point] : [...points, point]);
    } else if (points.length < MAX_POLYGON_POINTS) {
      onChange([...points, point]);
    }
  };

  const movePoint = (index: number, latlng: L.LatLng) =>
    onChange(points.map((p, i) => (i === index ? { lat: round6(latlng.lat), lng: round6(latlng.lng) } : p)));

  const hint =
    shape === "rectangle"
      ? points.length === 0
        ? "Click one corner of the area, then the opposite corner."
        : points.length === 1
        ? "Now click the opposite corner."
        : "Drag a corner to adjust, or click the map to start a new rectangle."
      : points.length < 3
      ? `Click the map to add corners in order (${points.length} of at least 3).`
      : `${points.length} corners. Click to add more, drag a corner to move it.`;

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="flex gap-2">
          <Input
            placeholder="Find a place to draw around, e.g. St. Thomas, then press Enter"
            value={query}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setResults([]);
              setSearchError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={runSearch} disabled={searching || query.trim().length < 3}>
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span className="ml-1.5">Search</span>
          </Button>
        </div>
        {results.length > 0 && (
          <ul className="absolute z-[1000] mt-1 w-full max-h-60 overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md">
            {results.map((r) => (
              <li key={`${r.latitude},${r.longitude},${r.displayName}`}>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-accent"
                  onClick={() => pickResult(r)}
                >
                  {r.displayName}
                </button>
              </li>
            ))}
          </ul>
        )}
        {searchError && <p className="text-xs text-destructive mt-1">{searchError}</p>}
      </div>

      <div className="h-72 w-full overflow-hidden rounded-md border isolate">
        <MapContainer
          center={points[0] ? toLatLng(points[0]) : FALLBACK_CENTER}
          zoom={points[0] ? 12 : FALLBACK_ZOOM}
          scrollWheelZoom
          doubleClickZoom={false}
          style={{ height: "100%", width: "100%", cursor: "crosshair" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitTo points={points} fly={fly} />
          <ClickToAdd onPick={addPoint} />
          <ShapeLayer shape={shape} points={points} />
          {points.map((p, index) => (
            <Marker
              key={index}
              position={toLatLng(p)}
              icon={handleIcon}
              draggable
              eventHandlers={{ dragend: (e) => movePoint(index, (e.target as L.Marker).getLatLng()) }}
            />
          ))}
        </MapContainer>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{hint}</p>
        <div className="flex gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={points.length === 0}
            onClick={() => onChange(points.slice(0, -1))}
          >
            <Undo2 className="h-4 w-4 mr-1" /> Undo
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={points.length === 0} onClick={() => onChange([])}>
            <Trash2 className="h-4 w-4 mr-1" /> Clear
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Read-only map of a drawn rectangle or polygon (detail view). */
export const AreaShapePreview = ({ shape, points }: { shape: DrawnShape; points: AreaPoint[] }) => (
  <div className="h-56 w-full overflow-hidden rounded-md border isolate">
    <MapContainer
      center={points[0] ? toLatLng(points[0]) : FALLBACK_CENTER}
      zoom={points[0] ? 11 : FALLBACK_ZOOM}
      scrollWheelZoom={false}
      style={{ height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitTo points={points} fly={null} />
      <ShapeLayer shape={shape} points={points} />
    </MapContainer>
  </div>
);

export default AreaShapePicker;
