/**
 * Environment settings may be named ACTACERT_* (ActaCert, owner 28 November 2026). The code reads the original
 * ISAF_* names, so each ACTACERT_<NAME> is copied to ISAF_<NAME> when that is not set. Existing installations that
 * set ISAF_* keep working. Imported first by the server, the worker and the command-line tools (migration, storage qualification, backup), so child processes inherit the result.
 */
for (const [key, value] of Object.entries(process.env)) {
  if (key.startsWith("ACTACERT_")) {
    const original = "ISAF_" + key.slice("ACTACERT_".length);
    if (process.env[original] === undefined) process.env[original] = value;
  }
}
