// Waits until the API answers /api/health, so the web app doesn't proxy to a server that
// is still compiling (which shows up as ECONNREFUSED in the dev log). No dependencies.
const url = process.env.API_HEALTH_URL ?? 'http://localhost:4000/api/health';
const timeoutMs = Number(process.env.API_WAIT_TIMEOUT_MS ?? 120_000);
const started = Date.now();
let announced = false;

while (true) {
  try {
    const res = await fetch(url);
    if (res.ok) {
      console.log(`API is up (${url}) after ${((Date.now() - started) / 1000).toFixed(1)}s`);
      process.exit(0);
    }
  } catch {
    // Not listening yet.
  }
  if (Date.now() - started > timeoutMs) {
    console.error(`API did not respond at ${url} within ${timeoutMs / 1000}s. Check the [api] output above (is Postgres running? is apps/api/.env present?). Starting the web app anyway.`);
    process.exit(0);
  }
  if (!announced) {
    console.log(`Waiting for the API at ${url} …`);
    announced = true;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
