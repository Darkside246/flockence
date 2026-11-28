"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Camera = { id: string; name: string; model: string };
type Signal = { signalingUrl: string; servers: RTCIceServer[]; clientId: string; name: string; maxSeconds: number };
const endpoint = "/api/cameras/wyze-cloud/live";

/**
 * One Wyze camera's live video over WebRTC, like the Wyze web app: Flockence fetches the camera's signed relay address,
 * then the browser talks to the relay (Amazon Kinesis Video Streams signaling) and plays the camera directly. Stops by
 * itself after the time limit so a forgotten tab does not keep the camera streaming.
 */
function Player({ camera, onClose }: { camera: Camera; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState("Connecting…");
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    let ws: WebSocket | null = null, pc: RTCPeerConnection | null = null, timer: number | undefined, tick: number | undefined, stopped = false;
    const stop = (message?: string) => {
      stopped = true; window.clearTimeout(timer); window.clearInterval(tick);
      ws?.close(); pc?.close(); ws = null; pc = null;
      if (message) setState(message);
    };
    (async () => {
      try {
        const response = await fetch(endpoint + "?camera=" + camera.id, { cache: "no-store" });
        const signal: Signal & { error?: string } = await response.json();
        if (!response.ok) throw new Error(signal.error || "Wyze live view is unavailable.");
        if (stopped) return;
        const send = (action: string, payload: unknown) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ action, messagePayload: btoa(JSON.stringify(payload)), recipientClientId: signal.clientId }));
        pc = new RTCPeerConnection({ iceServers: signal.servers });
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.ontrack = (event) => { if (video.current && event.streams[0]) { video.current.srcObject = event.streams[0]; void video.current.play().catch(() => undefined); setState(""); } };
        pc.onicecandidate = (event) => { if (event.candidate) send("ICE_CANDIDATE", event.candidate); };
        pc.oniceconnectionstatechange = () => { if (pc && ["failed", "disconnected"].includes(pc.iceConnectionState)) stop("The camera stopped streaming. Press Watch live to try again."); };
        ws = new WebSocket(signal.signalingUrl);
        ws.onmessage = (message) => {
          if (!pc || !message.data) return;
          try {
            const event = JSON.parse(message.data);
            const payload = JSON.parse(atob(event.messagePayload));
            if (event.messageType === "SDP_ANSWER" || event.messageType === "SDP_OFFER") void pc.setRemoteDescription(new RTCSessionDescription(payload));
            else if (event.messageType === "ICE_CANDIDATE" && payload?.candidate) void pc.addIceCandidate(payload);
          } catch { /* ignore a message that is not for us */ }
        };
        ws.onerror = () => { if (!stopped) stop("Could not reach the Wyze video relay. Check the camera is online in the Wyze app."); };
        ws.onopen = async () => {
          if (!pc) return;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          send("SDP_OFFER", offer);
        };
        const seconds = Math.min(signal.maxSeconds || 300, 600);
        setLeft(seconds);
        tick = window.setInterval(() => setLeft((s) => (s && s > 0 ? s - 1 : 0)), 1000);
        timer = window.setTimeout(() => stop("Live view stopped after " + Math.round(seconds / 60) + " minutes. Press Watch live to keep watching."), seconds * 1000);
        window.setTimeout(() => { if (!stopped && pc && pc.iceConnectionState !== "connected" && pc.iceConnectionState !== "completed") stop("The camera did not start streaming. It may be offline or asleep."); }, 30_000);
      } catch (e) { stop(e instanceof Error ? e.message : "Wyze live view is unavailable."); }
    })();
    return () => stop();
  }, [camera.id]);

  return <div className="card">
    <div className="section-head"><div><h3>{camera.name}</h3><p>Live from Wyze{left !== null && !state ? ` · stops in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}</p></div>
      <button type="button" className="button" onClick={onClose}>Close</button></div>
    <video ref={video} playsInline muted controls style={{ width: "100%", background: "#000", borderRadius: 8 }} aria-label={`Live video from ${camera.name}`} />
    {state && <p role="status">{state}</p>}
  </div>;
}

/** The Wyze cameras on the farm's connected Wyze account, each with Watch live. Shown only when Wyze is connected. */
export function WyzeLiveCameras({ heading = "Wyze cameras" }: { heading?: string }) {
  const [cameras, setCameras] = useState<Camera[] | null>(null);
  const [error, setError] = useState("");
  const [watching, setWatching] = useState<Camera | null>(null);
  const load = useCallback(async () => {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (response.status === 403 || (response.ok && !data.enabled)) { setCameras([]); return; }
      if (!response.ok) throw new Error(data.error || "Could not list Wyze cameras.");
      setCameras(data.cameras); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not list Wyze cameras."); setCameras([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!cameras || (!cameras.length && !error)) return null;
  return <section className="section card">
    <div className="section-head"><div><h2>{heading}</h2><p>Live video straight from your Wyze account. Each view stops by itself after 5 minutes.</p></div></div>
    {error && <p role="alert">{error}</p>}
    {watching && <Player key={watching.id} camera={watching} onClose={() => setWatching(null)} />}
    <ul className="list">{cameras.map((c) => <li key={c.id} className="row">
      <div><strong>{c.name}</strong>{c.model && <span>{c.model}</span>}</div>
      <button type="button" className="button button-primary" onClick={() => setWatching(c)} disabled={watching?.id === c.id}>Watch live</button>
    </li>)}</ul>
  </section>;
}
