/**
 * Usage records (v5.3.28): who used a Customer app, when, and for which program.
 *
 * In a Customer app (createUsageRecorder):
 *  - "app-opened" and "build" events are recorded with the time, license ID, company, user (the named user whose
 *    key unlocked the app), program (name, short name, document prefix, type), phases, document and failure
 *    counts, app version and hosting. Only metadata: never workbook or document contents.
 *  - Each event is appended to a monthly ledger (usage-YYYY-MM.jsonl). Installed apps keep it in
 *    07_Web_Service/usage (or ISAF_USAGE_DIR); hosted sites keep it in a temporary folder, so the collector is
 *    their record. A "[ActaCert usage]" line is also written to the server log.
 *  - When EDITION.json has usage {endpoint, token}, events are sent to the MX Aero usage collector. Unsent events
 *    wait in outbox.jsonl and are resent with the next event and every 10 minutes.
 *  - The customer can download the ledger (usage report) from the Administration tab for an offline install.
 *
 * Account history (owner, 22 November 2026): a Customer app with accounts also records "admin-created",
 * "account-created", "account-disabled", "account-enabled", "role-changed" and "seats-added", with the account's
 * username, name and role, who made the change ("user") and the seats in use and in total, so MX Aero can see how
 * seats are used and reassigned.
 *
 * In the Admin app (createUsageStore, collector routes in server.js): usage is kept per license in
 * <admin data>/usage/<license>.jsonl, de-duplicated by event id, from the collector (ingest or sync) or from an
 * imported usage report. The collector token is HMAC-SHA256(collector secret, license ID): it only lets an app add
 * records for its own license.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

export const ACCOUNT_EVENTS = ["admin-created", "account-created", "account-disabled", "account-enabled", "role-changed", "seats-added"];
export const USAGE_EVENTS = ["app-opened", "build", ...ACCOUNT_EVENTS];
const text = (v, max = 200) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const int = v => Math.max(0, Math.min(1e7, Number.parseInt(v, 10) || 0));

export function usageToken(secret, licenseId) {
  return crypto.createHmac("sha256", String(secret)).update(String(licenseId || "")).digest("hex");
}
export function validToken(secret, licenseId, token) {
  if (!secret || !licenseId || !/^[0-9a-f]{64}$/.test(String(token || ""))) return false;
  return crypto.timingSafeEqual(Buffer.from(usageToken(secret, licenseId)), Buffer.from(String(token)));
}

/** A clean usage event (also used to check events received from apps and imported reports). */
export function cleanEvent(e = {}) {
  const event = USAGE_EVENTS.includes(e.event) ? e.event : null;
  const time = Number.isNaN(Date.parse(e.time)) ? null : new Date(e.time).toISOString();
  if (!event || !time) return null;
  const p = e.program && typeof e.program === "object" ? e.program : {};
  const a = e.account && typeof e.account === "object" ? e.account : null, st = e.seats && typeof e.seats === "object" ? e.seats : null;
  const accountPart = ACCOUNT_EVENTS.includes(event) ? {
    account: {username: text(a?.username, 40), name: text(a?.name, 120), role: a?.role === "owner" ? "Admin" : a?.role === "user" ? "User" : text(a?.role, 20)},
    seats: {total: int(st?.total), used: int(st?.used), added: int(st?.added)},
  } : {};
  return {
    id: /^[0-9a-f-]{36}$/.test(String(e.id || "")) ? e.id : crypto.randomUUID(),
    time, event,
    license_id: text(e.license_id, 60), company: text(e.company, 200),
    user: text(e.user, 120), user_id: text(e.user_id, 40),
    program: { name: text(p.name), short_name: text(p.short_name, 80), doc_prefix: text(p.doc_prefix, 40), type: text(p.type, 20) },
    phases: (Array.isArray(e.phases) ? e.phases : []).map(x => text(x, 20)).filter(Boolean).slice(0, 20),
    documents: int(e.documents), failures: int(e.failures),
    version: text(e.version, 20), hosting: e.hosting === "hosted" ? "hosted" : "installed", edition: text(e.edition, 20),
    ...accountPart,
  };
}

const monthFile = (dir, time = new Date()) => path.join(dir, `usage-${time.toISOString().slice(0, 7)}.jsonl`);
const readLines = file => { try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };

export function createUsageRecorder({ serviceDir, hosted, manifest = {}, version = "", log = console.log, fetchImpl = globalThis.fetch, dir: forcedDir, now = () => new Date() } = {}) {
  const enabled = manifest.edition === "customer";
  const dir = forcedDir || process.env.ISAF_USAGE_DIR || (hosted ? path.join(os.tmpdir(), "isaf-usage") : path.join(serviceDir, "usage"));
  const collector = manifest.usage?.endpoint && manifest.usage?.token ? manifest.usage : null;
  const outbox = path.join(dir, "outbox.jsonl");
  // Usage report lockout (contract term 2.5; owner, 6 December 2026). An installed Customer app stops building when no
  // usage report has reached MX Aero for usage_lockout_days (45 unless the license says otherwise; 0 = off). A report
  // is a successful send to the collector, or a usage report file downloaded for MX Aero (offline installs), which is
  // the last thing the app can see. Sites hosted by MX Aero are never locked: the collector is their record.
  const lockoutDays = Number.isInteger(manifest.usage_lockout_days) ? manifest.usage_lockout_days : 45;
  const lockoutOn = enabled && !hosted && lockoutDays > 0;
  const stateFile = path.join(dir, "report-state.json");
  const readState = () => { try { const v = JSON.parse(fs.readFileSync(stateFile, "utf8")); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const writeState = next => { try { ensureDirEarly(); fs.writeFileSync(stateFile, JSON.stringify(next, null, 2)); } catch (error) { log(`[ActaCert usage] could not save the report state: ${error.message}`); } };
  const ensureDirEarly = () => fs.mkdirSync(dir, { recursive: true });
  if (lockoutOn && !readState().first_seen) writeState({ ...readState(), first_seen: now().toISOString() });
  /** A usage report reached MX Aero (collector) or was downloaded for MX Aero (report file). */
  function markReported(how) {
    if (!enabled) return;
    writeState({ ...readState(), last_report: now().toISOString(), how });
  }
  /** Where the app stands against the lockout. */
  function reportStatus() {
    const st = readState(), since = st.last_report || st.first_seen || "";
    if (!lockoutOn || !since) return { on: lockoutOn, days: lockoutDays, last_report: st.last_report || "", how: st.how || "", due: "", daysLeft: null, locked: false };
    const due = new Date(Date.parse(since) + lockoutDays * 86400000).toISOString();
    const daysLeft = Math.ceil((Date.parse(due) - now()) / 86400000);
    return { on: true, days: lockoutDays, last_report: st.last_report || "", how: st.how || "", due, daysLeft: Math.max(0, daysLeft), locked: now() >= Date.parse(due) };
  }
  /** The build gate: a message when the app is locked for a missing usage report, otherwise "". */
  function lockoutMessage() {
    const r = reportStatus();
    if (!r.locked) return "";
    const last = r.last_report ? `The last usage report was on ${r.last_report.slice(0, 10)}` : "No usage report has been sent since this app was installed";
    return `New documents cannot be generated: no usage report has reached MX Aero for ${r.days} days. ${last}. ${collector ? "Check that this computer can reach the internet, or an" : "An"} Admin of this app downloads the usage report (Administration tab) and sends it to MX Aero; builds resume as soon as the report is downloaded. Documents already generated, your configuration and your data are not affected.`;
  }
  let flushing = null;
  const ensureDir = () => fs.mkdirSync(dir, { recursive: true });

  async function flush() {
    if (!collector || !fetchImpl) return { sent: 0 };
    if (flushing) return flushing;
    flushing = (async () => {
      const pending = readLines(outbox);
      if (!pending.length) return { sent: 0 };
      try {
        const response = await fetchImpl(collector.endpoint, { method: "POST", headers: { "Content-Type": "application/json", "x-isaf-usage-token": collector.token }, body: JSON.stringify({ license_id: manifest.license_id || "", events: pending.slice(0, 500) }), signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`collector answered ${response.status}`);
        const sentIds = new Set(pending.slice(0, 500).map(e => e.id));
        const rest = readLines(outbox).filter(e => !sentIds.has(e.id));
        fs.writeFileSync(outbox, rest.map(e => JSON.stringify(e)).join("\n") + (rest.length ? "\n" : ""));
        markReported("collector");
        return { sent: sentIds.size };
      } catch (error) { log(`[ActaCert usage] not sent yet (${error.message}); will retry.`); return { sent: 0, error: error.message }; }
    })().finally(() => { flushing = null; });
    return flushing;
  }
  if (enabled && collector) { const t = setInterval(() => { flush(); }, 10 * 60 * 1000); t.unref?.(); setTimeout(() => flush(), 5000).unref?.(); }

  function record(eventName, auth = {}, details = {}) {
    if (!enabled) return null;
    const event = cleanEvent({
      id: crypto.randomUUID(), time: new Date().toISOString(), event: eventName,
      license_id: manifest.license_id || "", company: manifest.customer_name || "",
      user: auth?.user?.name || (auth?.user?.id === "company-key" ? "(company key)" : ""), user_id: auth?.user?.id || "",
      program: details.program || {}, phases: details.phases || [], documents: details.documents, failures: details.failures,
      version, hosting: hosted ? "hosted" : "installed", edition: manifest.edition || "",
      account: details.account, seats: details.seats,
    });
    if (!event) return null;
    try {
      ensureDir();
      fs.appendFileSync(monthFile(dir), JSON.stringify(event) + "\n");
      if (collector) fs.appendFileSync(outbox, JSON.stringify(event) + "\n");
    } catch (error) { log(`[ActaCert usage] could not write the usage log: ${error.message}`); }
    log(`[ActaCert usage] ${event.time.replace("T", " ").slice(0, 19)} UTC | ${event.event} | ${event.company} | user: ${event.user || "-"}${event.account ? ` | account: ${event.account.name} (${event.account.username}) | seats: ${event.seats.used}/${event.seats.total}` : ` | program: ${event.program.name || "-"}`}${event.phases.length ? " | phases: " + event.phases.join(",") : ""}${event.event === "build" ? ` | documents: ${event.documents}` : ""}`);
    if (collector) flush();
    return event;
  }
  /** All recorded events (for the customer's usage report), oldest first. */
  function report() {
    let files = [];
    try { files = fs.readdirSync(dir).filter(f => /^usage-\d{4}-\d{2}\.jsonl$/.test(f)).sort(); } catch {}
    return files.flatMap(f => readLines(path.join(dir, f)));
  }
  return { enabled, dir, collector: !!collector, record, report, flush, markReported, reportStatus, lockoutMessage };
}

/** Admin side: usage per license, de-duplicated by event id. */
export function createUsageStore(dir) {
  const fileOf = license => path.join(dir, `${String(license || "unknown").replace(/[^A-Za-z0-9_-]/g, "_")}.jsonl`);
  function list(license) { return readLines(fileOf(license)).sort((a, b) => a.time.localeCompare(b.time)); }
  function add(events, { license } = {}) {
    fs.mkdirSync(dir, { recursive: true });
    const byLicense = new Map();
    let added = 0, skipped = 0;
    for (const raw of events || []) {
      const e = cleanEvent(raw);
      if (!e || (license && e.license_id !== license)) { skipped++; continue; }
      const key = e.license_id || "unknown";
      if (!byLicense.has(key)) byLicense.set(key, new Set(list(key).map(x => x.id)));
      const seen = byLicense.get(key);
      if (seen.has(e.id)) { skipped++; continue; }
      seen.add(e.id); fs.appendFileSync(fileOf(key), JSON.stringify(e) + "\n"); added++;
    }
    return { added, skipped };
  }
  return { dir, list, add };
}

/** Summary for the Admin Usage view: programs and users with first/last use, and the account history. */
export function summarizeUsage(events = []) {
  const programs = new Map(), users = new Map(), accounts = [];
  for (const e of events) {
    if (ACCOUNT_EVENTS.includes(e.event)) { accounts.push({ time: e.time, event: e.event, account: e.account?.name || "", username: e.account?.username || "", role: e.account?.role || "", by: e.user || "", used: e.seats?.used || 0, total: e.seats?.total || 0, added: e.seats?.added || 0 }); continue; }
    const who = e.user || "(unknown user)";
    const u = users.get(who) || { user: who, first: e.time, last: e.time, opens: 0, builds: 0, programs: new Set() };
    u.last = e.time > u.last ? e.time : u.last; if (e.event === "app-opened") u.opens++; else if (e.event === "build") u.builds++;
    if (e.event === "build") {
      const name = e.program?.name || "(program name not set)", key = `${name}|${e.program?.doc_prefix || ""}`;
      const p = programs.get(key) || { name, doc_prefix: e.program?.doc_prefix || "", type: e.program?.type || "", first: e.time, last: e.time, builds: 0, documents: 0, phases: new Set(), users: new Set() };
      p.last = e.time > p.last ? e.time : p.last; p.builds++; p.documents += e.documents || 0; e.phases.forEach(x => p.phases.add(x)); p.users.add(who);
      programs.set(key, p); u.programs.add(name);
    }
    users.set(who, u);
  }
  const list = m => [...m.values()].map(x => ({ ...x, ...(x.phases ? { phases: [...x.phases] } : {}), ...(x.users ? { users: [...x.users] } : {}), ...(x.programs ? { programs: [...x.programs] } : {}) }));
  return { programs: list(programs).sort((a, b) => b.last.localeCompare(a.last)), users: list(users).sort((a, b) => b.last.localeCompare(a.last)), accounts: accounts.sort((a, b) => b.time.localeCompare(a.time)) };
}

const csvCell = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function usageCsv(events = []) {
  const head = ["Time (UTC)", "Event", "Company", "User", "Program name", "Program short name", "Document prefix", "Program type", "Phases", "Documents", "Failures", "Version", "Hosting", "License ID", "Account", "Account username", "Account role", "Seats used", "Seats total"];
  const rows = events.map(e => [e.time.replace("T", " ").slice(0, 19), e.event, e.company, e.user, e.program?.name, e.program?.short_name, e.program?.doc_prefix, e.program?.type, (e.phases || []).join(" "), e.documents, e.failures, e.version, e.hosting, e.license_id, e.account?.name, e.account?.username, e.account?.role, e.account ? e.seats?.used : "", e.account ? e.seats?.total : ""]);
  return [head, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
