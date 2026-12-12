// Admin-only Prospects tab (owner, 11 December 2026): potential customers, one card each, and the NDA MX Aero sends
// them. Records are kept beside the customer register (customerDataDir), outside the app folder, and are never
// committed. The standard NDA texts and the Word master are in admin_templates/, which make_edition.py leaves out of
// Customer and Demo apps.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {customerDataDir} from "./customers.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const NDA_DIR = path.join(HERE, "admin_templates");
export const NDA_MASTER = path.join(NDA_DIR, "MX_Aero_NDA_master.docx");
export const NDA_BUILDER = path.join(NDA_DIR, "build_nda.py");
export const NDA_READER = path.join(NDA_DIR, "read_nda.py");

export const PROSPECT_OPTIONS = Object.freeze({
  status: ["New", "Contacted", "NDA sent", "NDA signed", "Demo given", "Trial", "Won", "Lost"],
  entity_type: ["Corporation", "Limited liability company", "Partnership", "Limited partnership", "Sole proprietorship", "Individual", "Other"],
  nda_kind: ["one_way", "mutual"],
});
const TEXT_FIELDS = ["company", "state", "entity_type", "entity_other", "address", "website", "business", "contact_name",
  "contact_title", "contact_email", "contact_phone", "status", "first_contact", "nda_sent", "nda_signed", "next_followup",
  "notes", "converted_customer_id"];

export function prospectDataFile(environment = process.env) { return path.join(customerDataDir(environment), "ISAF_Prospect_Register.json"); }

/** The standard one-way and mutual NDA texts (admin_templates/nda_texts.json). */
export function standardNdaTexts() {
  const data = JSON.parse(fs.readFileSync(path.join(NDA_DIR, "nda_texts.json"), "utf8"));
  return {one_way: data.one_way, mutual: data.mutual};
}

const clean = v => String(v ?? "").replace(/\r\n?/g, "\n").trim();
function cleanNda(nda) {
  if (!nda || typeof nda !== "object") return null;
  const kind = PROSPECT_OPTIONS.nda_kind.includes(nda.kind) ? nda.kind : "one_way";
  const list = v => (Array.isArray(v) ? v : []).map(clean).filter(Boolean);
  return {
    kind, effective_date: /^\d{4}-\d{2}-\d{2}$/.test(String(nda.effective_date || "")) ? nda.effective_date : "",
    title: clean(nda.title), closing: clean(nda.closing), preamble: list(nda.preamble),
    sections: (Array.isArray(nda.sections) ? nda.sections : []).map(s => ({heading: clean(s?.heading), paragraphs: list(s?.paragraphs)}))
      .filter(s => s.heading || s.paragraphs.length),
  };
}

export function createProspectRegister(file = prospectDataFile()) {
  const read = () => { try { const data = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(data.prospects) ? data.prospects : []; } catch { return []; } };
  const write = list => {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({prospects: list}, null, 2));
    fs.renameSync(tmp, file);
  };
  function save(id, body = {}) {
    const list = read(), now = new Date().toISOString();
    const index = id === "new" ? -1 : list.findIndex(p => p.id === id);
    if (id !== "new" && index < 0) throw Object.assign(new Error("Prospect not found."), {status: 404});
    const record = index >= 0 ? {...list[index]} : {id: "pros_" + crypto.randomBytes(4).toString("hex"), created: now, nda_history: []};
    for (const k of TEXT_FIELDS) if (k in body) record[k] = clean(body[k]);
    if (!clean(record.company)) throw Object.assign(new Error("Enter the company (or person) name first."), {status: 400});
    if (record.status && !PROSPECT_OPTIONS.status.includes(record.status)) record.status = "New";
    if ("nda" in body) record.nda = cleanNda(body.nda);
    // An existing NDA loaded from a Word file (Load existing NDA) is listed in NDA history as loaded.
    if (body.nda_loaded && typeof body.nda_loaded === "object") {
      record.nda_history = [...(record.nda_history || []), {date: now.slice(0, 10), kind: record.nda?.kind || "one_way",
        filename: clean(body.nda_loaded.filename).slice(0, 200), effective_date: record.nda?.effective_date || "", source: "loaded"}];
    }
    record.updated = now;
    if (index >= 0) list[index] = record; else list.push(record);
    write(list);
    return record;
  }
  function remove(id) { const list = read(), next = list.filter(p => p.id !== id); if (next.length === list.length) throw Object.assign(new Error("Prospect not found."), {status: 404}); write(next); }
  function update(id, change) {
    const list = read(), index = list.findIndex(p => p.id === id);
    if (index < 0) throw Object.assign(new Error("Prospect not found."), {status: 404});
    list[index] = change({...list[index]}); list[index].updated = new Date().toISOString(); write(list); return list[index];
  }
  return {file, read, save, remove, update};
}

const article = word => /^[aeiou]/i.test(word) || /^(hour|honest)/i.test(word) ? "an" : "a";
/** "an Ohio limited liability company", "a Delaware corporation", "an individual"; missing parts stay as [STATE] etc. */
export function entityText(p = {}) {
  if (p.entity_type === "Individual") return "an individual";
  const type = p.entity_type === "Other" ? clean(p.entity_other) : clean(p.entity_type).toLowerCase();
  const words = `${clean(p.state) || "[STATE]"} ${type || "[ENTITY TYPE]"}`;
  return `${article(words)} ${words}`;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function longDate(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : ""; }

/** The values written into the NDA's {{fields}}; a missing value is written as a highlighted [PLACEHOLDER]. */
export function ndaFields(p = {}) {
  return {
    effective_date: longDate(p.nda?.effective_date) || "[DATE]",
    company: clean(p.company) || "[COMPANY NAME]",
    entity: entityText(p),
    address: clean(p.address).replace(/\n+/g, ", ") || "[ADDRESS]",
    business: clean(p.business).replace(/[.;]+$/, "") || "[DESCRIBE THE RECIPIENT'S BUSINESS OR ROLE]",
  };
}
export const fillFields = (text, fields) => String(text).replace(/\{\{(\w+)\}\}/g, (all, k) => k in fields ? fields[k] : all);

/** The document as numbered sections and paragraphs, ready for build_nda.py. */
export function ndaDocument(p) {
  const std = standardNdaTexts(), nda = p.nda && p.nda.sections?.length ? p.nda : {...std[p.nda?.kind || "one_way"], kind: p.nda?.kind || "one_way"};
  const kind = nda.kind === "mutual" ? "mutual" : "one_way", base = std[kind], fields = ndaFields(p);
  const paragraphs = [];
  for (const text of (nda.preamble?.length ? nda.preamble : base.preamble)) paragraphs.push({kind: "normal", text: fillFields(text, fields)});
  (nda.sections || []).forEach((s, i) => {
    paragraphs.push({kind: "heading", text: `${i + 1}. ${s.heading}`});
    for (const text of s.paragraphs) paragraphs.push({kind: /^\([a-z]\)\s/.test(text) ? "item" : "normal", text: fillFields(text, fields)});
  });
  const company = clean(p.company);
  return {
    kind, title: nda.title || base.title, closing: nda.closing || base.closing, paragraphs,
    signatory: company ? company.toUpperCase() : "[COMPANY NAME]",
    filename: `MX Aero ${kind === "mutual" ? "Mutual NDA" : "NDA"} - ${(company || "Prospect").replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "Prospect"}.docx`,
  };
}
