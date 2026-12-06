// Optional processing of an exported build folder:
//  - DEMO watermark on the exported Word copies (the repository versions stay clean)
//  - PDF copies next to each Word file, converted with LibreOffice
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {pathToFileURL} from "node:url";
import PizZip from "../03_Build_Engine/node_modules/pizzip/js/index.js";
import {addDemoWatermark} from "./demo_watermark.js";
const exec = promisify(execFile);

export function listDocx(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listDocx(full));
    else if (entry.isFile() && /\.docx$/i.test(entry.name) && !entry.name.startsWith("~$")) out.push(full);
  }
  return out;
}

export function watermarkFolder(dir, text = "DEMO") {
  let count = 0;
  for (const file of listDocx(dir)) {
    const zip = new PizZip(fs.readFileSync(file));
    addDemoWatermark(zip, text);
    fs.writeFileSync(file, zip.generate({type: "nodebuffer", compression: "DEFLATE"}));
    count++;
  }
  return count;
}

export function findSoffice(environment = process.env) {
  const candidates = [
    environment.ISAF_SOFFICE,
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    "/usr/bin/soffice", "/usr/local/bin/soffice", "/opt/homebrew/bin/soffice", "/snap/bin/libreoffice",
  ].filter(Boolean);
  return candidates.find(file => { try { return fs.statSync(file).isFile(); } catch { return false; } }) || null;
}

// Word shows a header watermark washed out; LibreOffice prints it at full strength.
// PDFs are therefore made from a temporary copy whose watermark is semi-transparent,
// leaving the delivered Word file exactly as approved.
function pdfSource(file, tempDir) {
  const zip = new PizZip(fs.readFileSync(file));
  const headers = Object.keys(zip.files).filter(n => /^word\/header\d+\.xml$/.test(n));
  if (!headers.some(n => zip.file(n).asText().includes("ISAF_DEMO_WATERMARK"))) return file;
  for (const name of headers) {
    const xml = zip.file(name).asText();
    if (xml.includes("ISAF_DEMO_WATERMARK") && !xml.includes('<v:fill opacity="0.25"/>')) zip.file(name, xml.replace(/(alt="ISAF_DEMO_WATERMARK"[^>]*stroked="f">)/g, '$1<v:fill opacity="0.25"/>'));
  }
  const dir = fs.mkdtempSync(path.join(tempDir, "src-")), copy = path.join(dir, path.basename(file));
  fs.writeFileSync(copy, zip.generate({type: "nodebuffer", compression: "DEFLATE"}));
  return copy;
}

// LibreOffice's --convert-to prints a Word table of contents as it was cached in the file, and Word alone fills in the
// page numbers (the build cannot paginate). So each document is opened by a small LibreOffice Basic macro that
// updates its indexes (table of contents) before exporting the PDF (owner, 5 December 2026). The macro lives only in
// the private, temporary profile used for the conversion. Each list line holds the Word and PDF file URLs.
const TOC_MACRO = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE script:module PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "module.dtd">
<script:module xmlns:script="http://openoffice.org/2000/script" script:name="Module1" script:language="StarBasic">
Sub ToPdf(listUrl As String)
  Dim n As Integer, entry As String, parts
  n = FreeFile
  Open ConvertFromURL(listUrl) For Input As #n
  Do While Not EOF(n)
    Line Input #n, entry
    If Len(entry) &gt; 0 Then
      parts = Split(entry, Chr(9))
      If UBound(parts) = 1 Then ConvertOne(parts(0), parts(1))
    End If
  Loop
  Close #n
End Sub
Sub ConvertOne(src As String, dst As String)
  Dim doc As Object
  On Error GoTo Failed
  Dim args(0) As New com.sun.star.beans.PropertyValue
  args(0).Name = "Hidden" : args(0).Value = True
  doc = StarDesktop.loadComponentFromURL(src, "_blank", 0, args)
  Dim idx As Object, i As Integer, pass As Integer
  idx = doc.getDocumentIndexes()
  REM The second pass settles page numbers that moved when the first changed the contents length.
  For pass = 1 To 2
    For i = 0 To idx.getCount() - 1
      idx.getByIndex(i).update()
    Next i
  Next pass
  Dim f(0) As New com.sun.star.beans.PropertyValue
  f(0).Name = "FilterName" : f(0).Value = "writer_pdf_Export"
  doc.storeToURL(dst, f())
  doc.close(True)
  Exit Sub
Failed:
  On Error Resume Next
  If Not IsNull(doc) Then doc.close(True)
End Sub
</script:module>
`;

// Convert every Word file in the folder tree to PDF beside it. Uses a private
// LibreOffice profile so an open LibreOffice window on the computer is not affected.
export async function pdfFolder(dir, {timeoutMs = 60 * 60 * 1000} = {}) {
  const soffice = findSoffice();
  if (!soffice) throw Object.assign(new Error("PDF copies need LibreOffice (free, libreoffice.org). Install it, then build again. The Word documents were created normally."), {status: 424});
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "isaf-pdf-profile-"));
  const profileArg = `-env:UserInstallation=${pathToFileURL(profile).href}`;
  const started = Date.now();
  const left = () => { const ms = timeoutMs - (Date.now() - started); if (ms <= 0) throw Object.assign(new Error("PDF conversion stopped because it took too long."), {status: 504}); return ms; };
  try {
    const files = listDocx(dir), pdfOf = f => f.replace(/\.docx$/i, ".pdf");
    for (const f of files) fs.rmSync(pdfOf(f), {force: true});
    // The profile is created on the first start; the macro is written into it afterwards, because a new profile's
    // Standard library is replaced by LibreOffice's default on that start.
    let macro = false;
    try {
      await exec(soffice, ["--headless", "--norestore", profileArg, "--terminate_after_init"], {timeout: Math.min(left(), 120000)});
      const lib = path.join(profile, "user", "basic", "Standard");
      if (fs.existsSync(path.join(lib, "script.xlb"))) { fs.writeFileSync(path.join(lib, "Module1.xba"), TOC_MACRO); macro = true; }
    } catch { macro = false; }
    if (macro) {
      for (let i = 0; i < files.length; i += 40) {
        const batch = files.slice(i, i + 40), list = path.join(profile, `list-${i}.txt`);
        fs.writeFileSync(list, batch.map(f => `${pathToFileURL(pdfSource(f, profile)).href}\t${pathToFileURL(pdfOf(f)).href}`).join("\n") + "\n");
        try { await exec(soffice, ["--headless", "--norestore", profileArg, `macro:///Standard.Module1.ToPdf("${pathToFileURL(list).href}")`], {timeout: left(), maxBuffer: 20 * 1024 * 1024}); }
        catch (error) { if (error.status === 504) throw error; }
      }
    }
    // Anything the macro did not convert (or LibreOffice without macro support) is converted directly, without the
    // contents page numbers.
    const missing = files.filter(f => !fs.existsSync(pdfOf(f)));
    const byFolder = new Map();
    for (const file of missing) { const folder = path.dirname(file); byFolder.set(folder, [...(byFolder.get(folder) || []), file]); }
    for (const [folder, group] of byFolder) {
      for (let i = 0; i < group.length; i += 40) {
        const sources = group.slice(i, i + 40).map(f => pdfSource(f, profile));
        await exec(soffice, ["--headless", "--norestore", profileArg, "--convert-to", "pdf", "--outdir", folder, ...sources], {timeout: left(), maxBuffer: 20 * 1024 * 1024});
      }
    }
    const count = files.filter(f => fs.existsSync(pdfOf(f))).length;
    return {count, converter: "LibreOffice", seconds: Math.round((Date.now() - started) / 1000), contentsUpdated: files.length - missing.length};
  } finally { fs.rmSync(profile, {recursive: true, force: true}); }
}

// Apply the requested options to an export folder; failures in PDF conversion are
// reported without discarding the Word build.
export async function postprocessOutput(dir, {watermark = false, watermarkText = "DEMO", pdf = false} = {}) {
  const notes = [];
  if (!dir || !fs.existsSync(dir)) return notes;
  if (watermark) notes.push(`"${watermarkText}" watermark added to ${watermarkFolder(dir, watermarkText)} Word documents.`);
  if (pdf) {
    try { const r = await pdfFolder(dir); notes.push(`PDF copies created: ${r.count} (${r.converter}, ${r.seconds} s).`); }
    catch (error) { notes.push(`PDF copies not created: ${error.message}`); }
  }
  return notes;
}
