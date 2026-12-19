"use client";
import { Unit } from "@/components/ds";

import { FormEvent, useEffect, useRef, useState } from "react";
import { OriyaConnection } from "@/components/oriya-connection";
import { FeedSettings } from "@/components/feed-settings";
import { DashboardSettings } from "@/components/dashboard-settings";
import { FarmLocationPicker } from "@/components/farm-location-picker";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { SettingsCameraProviders } from "@/components/settings-camera-providers";
import { DashboardCameraPicker } from "@/components/dashboard-camera-picker";
import { SensorAccounts } from "@/components/sensor-accounts";
import { ThermometerImport } from "@/components/thermometer-import";
import { SensorLayout } from "@/components/sensor-layout";
import { FarmDeletionCard } from "@/components/farm-deletion-card";
import { SettingsEmailTemplates } from "@/components/settings-email-templates";
import { useSession } from "@/components/auth-gate";
import { farmRoleLabels, type FarmRole } from "@/lib/farm-roles";
import { useTheme } from "@/components/theme-provider";
import { themes } from "@/lib/theme-registry";
import { SETTINGS_SECTIONS, visibleSettingsGroups, visibleSettingsSections, type SettingsSection } from "@/lib/settings-workspace.mjs";

// Directive §49: the sections and their panels live in lib/settings-workspace.mjs, with the access rule unchanged.
const sections = SETTINGS_SECTIONS;
type Section = SettingsSection;
const defaults = {
  default_feed_bag_price: "56", default_chick_cost: "2.90", default_slaughter_cost: "2.00",
  weather_location_name: "", weather_latitude: "", weather_longitude: "",
  default_bag_kg: "", feed_record_method: "BAG", feed_low_days: "7", default_breed: "",
};
type Preferences = typeof defaults;
type PreferenceKey = keyof Preferences;
/** `at` is the form a result belongs to, so it shows beside that form's button. */
type Notice = { message: string; error?: boolean; at?: PreferenceKey };

const costFields: { key: PreferenceKey; label: string }[] = [
  { key: "default_feed_bag_price", label: "Feed bag price" },
  { key: "default_chick_cost", label: "Chick cost" },
  { key: "default_slaughter_cost", label: "Slaughter cost" },
];

function selectedSection(): Section {
  const hash = window.location.hash.slice(1);
  return sections.find(([key]) => key === hash)?.[0] ?? "account";
}

export default function SettingsPage() {
  const user = useSession();
  // Farm-wide settings are the owner's only (lib/farm-roles.ts). Others see their own account, appearance, team and storage.
  const editable = user?.role === "OWNER";
  const visibleSections = visibleSettingsSections(user?.role);
  const groups = visibleSettingsGroups(user?.role);
  const [chosen, setSection] = useState<Section>("account");
  const section: Section = visibleSections.some(([key]) => key === chosen) ? chosen : "account";
  const [farm, setFarm] = useState<{ name: string; currency: string } | null>(null);
  const [loaded, setLoaded] = useState<Partial<Preferences> | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);
  const { theme, freeAppearance, density, radius, setTheme, setDensity, setRadius } = useTheme();

  useEffect(() => {
    const change = () => setSection(selectedSection());
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  // On a phone the menu is one sideways row: bring the open section's link into view, without moving the page.
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = menu.current, link = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!nav || !link || nav.scrollWidth <= nav.clientWidth) return;
    const row = nav.getBoundingClientRect(), item = link.getBoundingClientRect();
    nav.scrollLeft += item.left - row.left - (row.width - item.width) / 2;
  }, [section]);

  async function loadSettings() {
    const response = await fetch("/api/settings", { cache: "no-store" });
    if (!response.ok) throw new Error("Settings could not be loaded.");
    const data = await response.json() as { farm: { name: string; currency: string }; settings: { key: string; value: string }[] };
    const values = Object.fromEntries(data.settings.map(({ key, value }) => [key, value]));
    setLoaded(values);
    setPreferences({ ...defaults, ...values });
    setFarm(data.farm);
  }

  useEffect(() => {
    loadSettings().catch(() => setNotice({ message: "Farm settings could not be loaded.", error: true }));
  }, []);

  const update = (key: PreferenceKey, value: string) =>
    setPreferences((previous) => ({ ...previous, [key]: value }));

  async function save(event: FormEvent<HTMLFormElement>, keys: PreferenceKey[]) {
    event.preventDefault();
    if (!editable || !loaded || saving) return;
    const at = keys[0];
    const changed = keys.filter((key) => preferences[key] !== (loaded[key] ?? defaults[key]));
    if (!changed.length) {
      setNotice({ message: "Your settings are already up to date.", at });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: changed.map((key) => ({ key, value: preferences[key], previous: loaded[key] ?? null })),
        }),
      });
      if (response.status === 409) {
        setNotice({ message: "These settings changed elsewhere. Reload them before saving again.", error: true, at });
        return;
      }
      if (!response.ok) throw new Error("Could not save settings.");
      setLoaded({ ...loaded, ...Object.fromEntries(changed.map((key) => [key, preferences[key]])) });
      setNotice({ message: "Settings saved.", at });
    } catch {
      setNotice({ message: "Could not save settings. Check the values and try again.", error: true, at });
    } finally {
      setSaving(false);
    }
  }

  const result = (at?: PreferenceKey) => notice && notice.at === at && <div className={notice.error ? "notice-danger settings-result" : "notice-card settings-result"} role={notice.error ? "alert" : "status"}>
    <span>{notice.message}</span>
    {notice.error && <button type="button" className="button" onClick={() => {
      setNotice(null);
      loadSettings().catch(() => setNotice({ message: "Settings could not be loaded.", error: true }));
    }}>Reload settings</button>}
  </div>;

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Settings</h1><p>Manage your account and farm preferences.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main">
      <div className="settings-layout">
      <nav ref={menu} aria-label="Settings categories" className="settings-nav">
        {groups.map((group) => <div key={group.key} className="settings-nav-group" role="group" aria-labelledby={"settings-group-" + group.key}>
          <span className="settings-nav-heading" id={"settings-group-" + group.key}>{group.label}</span>
          {group.sections.map(([key, label]) => <a key={key} href={"#" + key}
            onClick={() => { setSection(key); setNotice(null); }} aria-current={section === key ? "location" : undefined}>{label}</a>)}
        </div>)}
      </nav>
      <div className="settings-content">
      {result()}

      {(section === "account" || section === "farm") && <OriyaConnection />}
      {section === "account" && <section className="section card">
        <h2>Account &amp; security</h2>
        {user && <p>{user.name} · {farmRoleLabels[user.role as FarmRole] ?? user.role}</p>}
        <div className="ds-actions">
          <Link href="/account" className="button">Account and active sessions</Link>
          {user?.role === "OWNER" && <Link href="/reports" className="button">Farm data exports</Link>}
        </div>
      </section>}

      {section === "farm" && <>
        <section className="section card">
          <h2>Farm profile</h2>
          {farm && <p>{farm.name} · {farm.currency}</p>}
          {editable && <div className="ds-actions"><Link href="/farm-setup" className="button button-primary">Edit farm profile</Link><Link href="/housing" className="button">Houses and pens</Link></div>}
        </section>
        <form className="section card form" onSubmit={(event) => save(event, ["weather_location_name", "weather_latitude", "weather_longitude"])}>
          <h2>Farm location</h2>
          <p className="muted">Used for the weather and heat warnings. Tap the map where the farm is, drag the pin, or search for the place.</p>
          <FarmLocationPicker latitude={preferences.weather_latitude} longitude={preferences.weather_longitude} disabled={!editable || saving || !loaded}
            onChange={(latitude, longitude, name) => { update("weather_latitude", latitude); update("weather_longitude", longitude); if (name && !preferences.weather_location_name) update("weather_location_name", name); }} />
          <fieldset className="farm-map-fields" disabled={!editable || saving || !loaded}>
            <label>Location name<input value={preferences.weather_location_name} maxLength={120} placeholder="For example Holetown, St James" onChange={(e) => update("weather_location_name", e.target.value)} /></label>
            <label>Latitude<Unit unit="°"><input type="number" min="-90" max="90" step="any" value={preferences.weather_latitude} onChange={(e) => update("weather_latitude", e.target.value)} /></Unit></label>
            <label>Longitude<Unit unit="°"><input type="number" min="-180" max="180" step="any" value={preferences.weather_longitude} onChange={(e) => update("weather_longitude", e.target.value)} /></Unit></label>
          </fieldset>
          {editable && <button className="button button-primary" type="submit" disabled={saving || !loaded}>{saving ? "Saving…" : "Save location"}</button>}
          {result("weather_location_name")}
        </form>
        {editable && <FarmDeletionCard />}
      </>}

      {section === "operations" && <><form className="section card form" onSubmit={(event) => save(event, costFields.map(({ key }) => key))}>
        <h2>Default operating costs</h2>
        <fieldset className="settings-costs" disabled={!editable || saving || !loaded}>
          {costFields.map(({ key, label }) => <label key={key}>{label}<Unit unit={farm?.currency ?? "BBD"}><input type="number" min="0" max="9999999" step="0.01" value={preferences[key]} onChange={(e) => update(key, e.target.value)} required /></Unit></label>)}
        </fieldset>
        {editable && <button className="button button-primary" type="submit" disabled={saving || !loaded}>{saving ? "Saving…" : "Save operating costs"}</button>}
        {result("default_feed_bag_price")}
      </form>
      <form className="section card form" onSubmit={(event) => save(event, ["default_bag_kg", "feed_record_method", "feed_low_days", "default_breed"])}>
        <h2>Feed defaults</h2>
        <fieldset className="grid2" disabled={!editable || saving || !loaded}>
          <label>Usual feed bag size<Unit unit="kg"><input type="number" min="0" max="1000" step="0.1" value={preferences.default_bag_kg} onChange={(e) => update("default_bag_kg", e.target.value)} placeholder="e.g. 30" /></Unit></label>
          <label>How you usually count feed out<select value={preferences.feed_record_method} onChange={(e) => update("feed_record_method", e.target.value)}><option value="BAG">By the bag</option><option value="KG">Kilograms</option><option value="LB">Pounds</option><option value="MEASURE">Scoop, pan or feeder fill</option></select></label>
          <label>Warn when feed in store is below<Unit unit="days"><input type="number" min="1" max="60" step="1" value={preferences.feed_low_days} onChange={(e) => update("feed_low_days", e.target.value)} /></Unit></label>
          <label>Usual breed<input value={preferences.default_breed} maxLength={80} onChange={(e) => update("default_breed", e.target.value)} placeholder="e.g. Cobb 500" /></label>
        </fieldset>
        {editable && <button className="button button-primary" type="submit" disabled={saving || !loaded}>{saving ? "Saving…" : "Save feed defaults"}</button>}
        {result("default_bag_kg")}
      </form>
      <FeedSettings />
      <DashboardSettings /></>}

      {section === "team" && <section className="section card">
        <h2>Team &amp; permissions</h2>
        <p>Your farm role is {user ? farmRoleLabels[user.role as FarmRole] ?? user.role : "loading"}.</p>
        <ul>
          <li><strong>Owner:</strong> everything, including farm-wide settings, camera and device connections, keys, schedules, catalogues and all team roles.</li>
          <li><strong>Supervisor:</strong> pens, flocks, records, sales and expenses, and inviting or changing Farm Hands and Read Only members. No farm-wide settings.</li>
          <li><strong>Farm Hand:</strong> day-to-day records only (deaths, feed, eggs, weights, daily checks, health notes, tasks, Vision photo checks).</li>
          <li><strong>Read Only:</strong> can look, not change.</li>
        </ul>
        <p className="muted">Everyone can change their own name and password and sign themselves out.</p>
        {(user?.role === "OWNER" || user?.role === "MANAGER") && <Link href="/team" className="button">{user.role === "OWNER" ? "Manage members and invitations" : "Invite or manage Farm Hands and Read Only members"}</Link>}
      </section>}

      {section === "devices" && <section className="section card">
        <h2>Devices &amp; plan</h2>
        <p>Farm records, basic reports and offline mortality capture are included.</p>
        <div className="ds-actions"><Link href="/settings/plan" className="button">View plan and devices</Link><a href="#cameras" className="button">Set up cameras</a></div>
      </section>}
      {section === "devices" && editable && <SensorAccounts />}
      {section === "devices" && editable && <SensorLayout />}
      {section === "devices" && editable && <ThermometerImport />}

      {section === "cameras" && <><SettingsCameraProviders /><DashboardCameraPicker /></>}

      {section === "email" && <SettingsEmailTemplates />}

      {section === "appearance" && <>
        <section className="section card">
          <h2>Visual style</h2>
          <div className="theme-grid">{themes.map((entry) => <button type="button" key={entry.id} disabled={freeAppearance && entry.premium}
            className={`theme-option ${theme === entry.id ? "selected" : ""}`} aria-pressed={theme === entry.id} onClick={() => setTheme(entry.id)}>
            <span className="theme-preview" data-theme={entry.id} aria-hidden="true"><span className="theme-preview-rail" /><span className="theme-preview-content" /></span>
            <span className="theme-name">{entry.name}</span><span className="theme-desc">{entry.description}</span>
            {entry.premium && <span className="theme-tier">{freeAppearance ? "Upgrade required" : "Premium"}</span>}
          </button>)}</div>
          <div className="ds-actions"><Link href="/design-system" className="button">See every page part in this theme</Link></div>
        </section>
        <section className="section card">
          <h2>Display preferences</h2>
          <div className="grid2">
            <fieldset><legend>Information density</legend><div className="segmented">
              {(["comfortable", "compact"] as const).map((choice) => <button type="button" key={choice} aria-pressed={density === choice} className={density === choice ? "selected" : ""} onClick={() => setDensity(choice)}>{choice === "comfortable" ? "Comfortable" : "Compact"}</button>)}
            </div></fieldset>
            <fieldset><legend>Card shape</legend><div className="segmented">
              {(["soft", "sharp"] as const).map((choice) => <button type="button" key={choice} aria-pressed={radius === choice} className={radius === choice ? "selected" : ""} onClick={() => setRadius(choice)}>{choice === "soft" ? "Soft" : "Sharp"}</button>)}
            </div></fieldset>
          </div>
        </section>
      </>}

      {section === "storage" && <section className="section card">
        <h2>Storage &amp; sync</h2>
        <p>Prepare this device while signed in to record mortality later without a connection.</p>
        <div className="ds-actions">
          <a href="/offline.html" className="button">Open offline mortality workspace</a>
          {user?.role === "OWNER" && <Link href="/reports" className="button">Export farm records</Link>}
        </div>
      </section>}

      </div>
      </div>
    </main>
  </div>;
}
