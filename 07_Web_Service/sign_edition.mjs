// Called by scripts/make_edition.py while it creates a Customer app (owner, 8 December 2026): reads the app's
// EDITION.json content on stdin, adds the license code for the paid period and the build time, signs it with MX Aero's
// key (the seat signing key in the Admin data folder, ISAF_SIGN_DIR) and writes {manifest, public_key} on stdout.
// The private key never leaves the Admin data folder.
import fs from "node:fs";
import {seatSigner} from "./auth/seats.js";
import {issueLicenseCode, signEdition} from "./auth/license.js";

const dir = process.env.ISAF_SIGN_DIR;
if (!dir) { process.stderr.write("ISAF_SIGN_DIR is not set: no signing key.\n"); process.exit(2); }
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const signer = seatSigner(dir), manifest = {...input.manifest};
const until = String(input.license?.until || "");
if (until) manifest.license_code = issueLicenseCode(signer, {licenseId: manifest.license_id, company: manifest.customer_name, from: input.license?.from || "", until}).code;
manifest.built_at = new Date().toISOString();
manifest.edition_signature = signEdition(signer, manifest);
process.stdout.write(JSON.stringify({manifest, public_key: signer.publicKey()}));
