// Signed Customer apps and license periods (owner, 8 December 2026: "do 1 and 2"; local apps for customers).
//
// 1. License period. An installed Customer app generates new documents only while it holds a valid license code for
//    its license ID. A license code is a short text signed with MX Aero's key (the same key as seat codes,
//    auth/seats.js): ACTA-LIC.<base64url JSON payload>.<base64url Ed25519 signature of the payload part>, the payload
//    {v, id, lic, co, from, until, iat}. The app is created with a code for the paid period (the customer's "App
//    license valid until"); MX Aero sends a new code when the next period is paid, and the customer's Admin pastes it
//    in Help -> License. It works offline. When the period ends the app stops generating new documents; reading the
//    configuration, Config Data, Documents and the usage report keep working, and nothing already generated or saved
//    is touched. A computer clock set back (earlier than the app has already seen, than the app was built, or than the
//    code was issued) stops builds the same way, because an expiry date means nothing on a clock that can be wound back.
//
// 2. Signed settings. The app's settings file (EDITION.json) carries edition_signature, MX Aero's signature over the
//    rest of the file. The public key that checks it is built into the app's code (auth/mx_aero_key.js, written when
//    the app is created), not into EDITION.json, so editing the settings (the lockout, the collector, the license
//    codes, the licensed limits) is detected: the app then refuses to run and says why.
//
// Sites hosted by MX Aero are signed too but have no license period: MX Aero runs them.
// Neither is tamper-proof against someone who edits the app's code; it raises the bar from editing a settings file to
// changing the program, and the contract (license and no-tampering terms) covers the rest.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PREFIX = "ACTA-LIC";
const DAY = 24 * 60 * 60 * 1000;
export const WARN_DAYS = 30;          // the banner shows this many days before the period ends
const CLOCK_SLACK = 36 * 60 * 60 * 1000; // time zones and a computer clock a little off are not a clock set back

export class LicenseError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const b64 = buffer => Buffer.from(buffer).toString("base64url");
const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const publicKeyOf = text => crypto.createPublicKey({key: Buffer.from(String(text), "base64"), format: "der", type: "spki"});
// The end of a license day: valid through 23:59 UTC of its last day, plus the slack, so no time zone loses a day.
const endOf = day => Date.parse(`${day}T23:59:59Z`) + CLOCK_SLACK;

/** The same JSON whatever order the keys were written in: what is signed and checked. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value ?? null);
}
const signedPart = manifest => { const rest = {...(manifest || {})}; delete rest.edition_signature; return Buffer.from(canonical(rest)); };

// ---- Admin app (MX Aero) --------------------------------------------------------------------------------------------

/** MX Aero's signature over a Customer app's settings (everything but edition_signature). `signer` is seatSigner(). */
export function signEdition(signer, manifest) {
  return b64(signer.sign(signedPart(manifest)));
}

/** A license code for one license and period. `until` is the last day the app may generate new documents. */
export function issueLicenseCode(signer, {licenseId, company = "", from = "", until, today = new Date().toISOString().slice(0, 10)}) {
  if (!String(licenseId || "").trim()) throw new LicenseError("Set the customer's License ID before issuing a license code.");
  if (!isDay(until)) throw new LicenseError("Enter the App license valid until date first.");
  if (until < today) throw new LicenseError(`The App license valid until date (${until}) has passed. Enter the end of the paid period.`);
  if (from && !isDay(from)) throw new LicenseError("The start of the license period is not a date.");
  const payload = {v: 1, id: crypto.randomBytes(6).toString("hex"), lic: String(licenseId).trim(), co: String(company || "").slice(0, 80),
    from: from || today, until, iat: today};
  const body = b64(JSON.stringify(payload));
  return {code: `${PREFIX}.${body}.${b64(signer.sign(Buffer.from(body)))}`, payload};
}

// ---- Customer app ---------------------------------------------------------------------------------------------------

/** Whether EDITION.json is as MX Aero signed it. An app built without a key (Admin, Demo, older apps) is not checked. */
export function checkEdition(manifest, publicKey) {
  if (!publicKey) return {checked: false, ok: true};
  const sig = String(manifest?.edition_signature || "");
  if (!sig) return {checked: true, ok: false};
  try { return {checked: true, ok: crypto.verify(null, signedPart(manifest), publicKeyOf(publicKey), Buffer.from(sig, "base64url"))}; }
  catch { return {checked: true, ok: false}; }
}

/** Read a license code against the built-in public key and the app's license ID. */
export function readLicenseCode(code, {publicKey, licenseId}) {
  if (!publicKey || !licenseId) throw new LicenseError("This app does not take license codes.", 409);
  const text = String(code || "").replace(/\s+/g, "");
  const [prefix, body, signature] = text.split(".");
  if (prefix !== PREFIX || !body || !signature) throw new LicenseError("This is not an ActaCert license code. Copy the whole code from MX Aero; it starts with ACTA-LIC.");
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(body), publicKeyOf(publicKey), Buffer.from(signature, "base64url")); } catch { ok = false; }
  if (!ok) throw new LicenseError("This license code is not valid. Copy the whole code from MX Aero.");
  let p;
  try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { throw new LicenseError("This license code is not valid."); }
  if (p.v !== 1 || !/^[0-9a-f]{12}$/.test(String(p.id)) || !isDay(p.until) || !isDay(p.iat) || (p.from && !isDay(p.from))) throw new LicenseError("This license code is not valid.");
  if (p.lic !== String(licenseId).trim()) throw new LicenseError("This license code is for another ActaCert license.", 403);
  return {id: p.id, until: p.until, from: p.from || p.iat, issued: p.iat, company: String(p.co || ""), code: text};
}

/**
 * The license period of an installed Customer app: the codes it holds (the one it was created with, in EDITION.json
 * license_code, and the ones entered since, kept in <dir>/license-codes.json), the latest day any of them covers, and
 * the latest time the app has seen (<dir>/license-clock.json).
 */
export function createLicenseGate({manifest = {}, publicKey = "", dir, hosted = false, now = () => new Date(), log = console.log}) {
  const licenseId = String(manifest.license_id || "").trim();
  const enforced = manifest.edition === "customer" && !hosted && !!publicKey && !!licenseId;
  const codesFile = path.join(dir, "license-codes.json"), clockFile = path.join(dir, "license-clock.json");
  const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
  const writeJson = (file, value) => { try { fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(file, JSON.stringify(value, null, 2)); } catch (error) { log(`[ActaCert license] could not save ${path.basename(file)}: ${error.message}`); } };
  const valid = code => { try { return readLicenseCode(code, {publicKey, licenseId}); } catch { return null; } };

  function codes() {
    const entered = readJson(codesFile, []);
    return [manifest.license_code, ...(Array.isArray(entered) ? entered.map(x => x?.code) : [])].map(valid).filter(Boolean);
  }
  function status() {
    if (!enforced) return {enforced: false};
    const t = now(), at = t.getTime(), list = codes();
    const best = list.reduce((a, c) => (!a || c.until > a.until ? c : a), null);
    // The latest time seen: kept, and compared with now. A clock earlier than what the app has seen, than when it was
    // built, or than when its newest code was issued, has been set back.
    const clock = readJson(clockFile, {});
    const seen = Math.max(Date.parse(clock.latest || "") || 0, Date.parse(manifest.built_at || "") || 0, ...list.map(c => Date.parse(`${c.issued}T00:00:00Z`)));
    const clockBack = seen - at > CLOCK_SLACK;
    if (!clockBack && at > (Date.parse(clock.latest || "") || 0)) writeJson(clockFile, {latest: t.toISOString()});
    const until = best?.until || "", end = until ? endOf(until) : 0;
    const expired = !until || at > end;
    const daysLeft = until ? Math.max(0, Math.ceil((Date.parse(`${until}T23:59:59Z`) - at) / DAY)) : 0;
    return {enforced: true, licenseId, until, daysLeft, expired, clockBack, warn: !expired && !clockBack && daysLeft <= WARN_DAYS,
      latestSeen: seen ? new Date(seen).toISOString() : "", codes: list.map(c => ({id: c.id, from: c.from, until: c.until, issued: c.issued}))};
  }
  /** The build gate: a message when the app may not generate new documents, otherwise "". */
  function blockedMessage(contact = "") {
    const s = status();
    if (!s.enforced) return "";
    const who = contact ? ` Contact ${contact}.` : " Contact MX Aero.";
    if (s.clockBack) return `New documents cannot be generated: this computer's clock is earlier than the time this ActaCert app has already seen (${s.latestSeen.slice(0, 10)}). Set the date and time correctly and try again.${who} Your configuration, your documents and your data are not affected.`;
    if (!s.until) return `New documents cannot be generated: this ActaCert app has no valid license code. Paste the code from MX Aero in Help → License.${who}`;
    if (s.expired) return `New documents cannot be generated: the license period of this ActaCert app ended on ${s.until}. Paste the new license code from MX Aero in Help → License.${who} Documents already generated, your configuration and your data are not affected.`;
    return "";
  }
  /** A code entered in Help -> License: checked, kept, and the new status returned. */
  function add(code) {
    if (!enforced) throw new LicenseError("This app does not use license codes.", 409);
    const c = readLicenseCode(code, {publicKey, licenseId});
    const entered = readJson(codesFile, []), list = Array.isArray(entered) ? entered : [];
    if (!list.some(x => valid(x?.code)?.id === c.id) && valid(manifest.license_code)?.id !== c.id) {
      list.push({code: c.code, entered: now().toISOString()});
      writeJson(codesFile, list.slice(-50));
    }
    return status();
  }
  return {enforced, status, blockedMessage, add};
}
