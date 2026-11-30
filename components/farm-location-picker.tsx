"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";

type Props = {
  latitude: string;
  longitude: string;
  disabled?: boolean;
  /** Called with the pin's position (6 decimals, about 10 cm) and, when known, a place name. */
  onChange: (latitude: string, longitude: string, name?: string) => void;
};

type Place = { display_name: string; lat: string; lon: string };

const fixed = (n: number) => n.toFixed(6);
const WORLD: [number, number] = [13.1939, -59.5432]; // Barbados, where Flockence started, until a farm is pinned

/**
 * The farm's weather location as a pin on a map (OpenStreetMap). Tap the map or drag the pin, search for a place, or
 * use this device's location. The exact numbers stay visible underneath for anyone who has them.
 */
export function FarmLocationPicker({ latitude, longitude, disabled, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const locked = useRef(Boolean(disabled));
  locked.current = Boolean(disabled);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const lat = Number(latitude), lng = Number(longitude);
  const pinned = latitude !== "" && longitude !== "" && Number.isFinite(lat) && Number.isFinite(lng);

  // Build the map once (Leaflet needs the browser, so it is loaded here rather than on the server).
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      const start: [number, number] = pinned ? [lat, lng] : WORLD;
      const m = L.map(box.current, { center: start, zoom: pinned ? 15 : 9, scrollWheelZoom: false, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      }).addTo(m);
      const icon = L.divIcon({ className: "farm-pin", html: '<span class="farm-pin-dot"></span>', iconSize: [28, 36], iconAnchor: [14, 34] });
      const marker = L.marker(start, { draggable: true, icon, keyboard: true, title: "Farm location", opacity: pinned ? 1 : 0 }).addTo(m);
      marker.on("dragend", () => { const p = marker.getLatLng(); marker.setOpacity(1); change.current(fixed(p.lat), fixed(p.lng)); });
      m.on("click", (e) => { if (locked.current) return; marker.setLatLng(e.latlng).setOpacity(1); change.current(fixed(e.latlng.lat), fixed(e.latlng.lng)); });
      map.current = m;
      pin.current = marker;
    });
    return () => { cancelled = true; map.current?.remove(); map.current = null; pin.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow numbers typed in by hand.
  useEffect(() => {
    if (!pinned || !pin.current || !map.current) return;
    const here = pin.current.getLatLng();
    if (Math.abs(here.lat - lat) < 1e-7 && Math.abs(here.lng - lng) < 1e-7) return;
    pin.current.setLatLng([lat, lng]).setOpacity(1);
    map.current.setView([lat, lng], Math.max(map.current.getZoom(), 13));
  }, [pinned, lat, lng]);

  // Interaction follows the form: a read-only viewer sees the pin but cannot move it.
  useEffect(() => {
    const m = map.current, p = pin.current;
    if (!m || !p) return;
    if (disabled) p.dragging?.disable(); else p.dragging?.enable();
  }, [disabled]);

  function moveTo(latNum: number, lngNum: number, name?: string) {
    pin.current?.setLatLng([latNum, lngNum]).setOpacity(1);
    map.current?.setView([latNum, lngNum], 15);
    onChange(fixed(latNum), fixed(lngNum), name);
  }

  async function search(event: React.FormEvent | React.KeyboardEvent) {
    event.preventDefault();
    const q = query.trim();
    if (q.length < 3) { setNote("Type at least 3 letters of the place."); return; }
    setBusy(true); setNote(""); setResults([]);
    try {
      // OpenStreetMap's place search; only the words typed here are sent, from this browser.
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } });
      const found = (await r.json()) as Place[];
      if (!Array.isArray(found) || found.length === 0) setNote("No place found. Try a nearby town, or tap the map.");
      else if (found.length === 1) moveTo(Number(found[0].lat), Number(found[0].lon), shortName(found[0].display_name));
      else setResults(found);
    } catch { setNote("Place search is not available right now. Tap the map instead."); }
    finally { setBusy(false); }
  }

  function useMine() {
    if (!navigator.geolocation) { setNote("This device cannot share its location."); return; }
    setBusy(true); setNote("");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(false); moveTo(pos.coords.latitude, pos.coords.longitude); setNote("Pinned where this device is. Drag the pin if the farm is elsewhere."); },
      () => { setBusy(false); setNote("Location was not shared. Search for the place or tap the map."); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return <div className="farm-map">
    <div className="farm-map-tools">
      <input type="search" value={query} disabled={disabled} placeholder="Search a town, village or road" aria-label="Search for the farm's place"
        onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void search(e); }} />
      <button type="button" className="button" disabled={disabled || busy} onClick={(e) => void search(e)}>Search</button>
      <button type="button" className="button" disabled={disabled || busy} onClick={useMine}>Use my location</button>
    </div>
    {results.length > 0 && <ul className="farm-map-results" role="listbox" aria-label="Places found">
      {results.map((p) => <li key={p.lat + p.lon}><button type="button" onClick={() => { setResults([]); moveTo(Number(p.lat), Number(p.lon), shortName(p.display_name)); }}>{p.display_name}</button></li>)}
    </ul>}
    <div ref={box} className="farm-map-canvas" role="application" aria-label="Map: tap to place the farm pin, or drag the pin" />
    <p className="farm-map-hint">{note || (pinned ? `Pinned at ${lat.toFixed(4)}, ${lng.toFixed(4)}. Drag the pin to adjust.` : "Tap the map where the farm is, or search above.")}</p>
  </div>;
}

/** "Holetown, Saint James, Barbados" from OpenStreetMap's long place name. */
function shortName(name: string) {
  return name.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3).join(", ").slice(0, 120);
}
