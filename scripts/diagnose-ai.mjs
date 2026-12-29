import { GoogleGenAI } from "@google/genai";
import { GoogleAuth } from "google-auth-library";
import { accessSync, constants } from "node:fs";

const key = process.env.GEMINI_API_KEY?.trim();
const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || "global";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
if (!key && process.env.ADC_FILE && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  process.env.GOOGLE_APPLICATION_CREDENTIALS = process.env.ADC_FILE;
}
/** Redacts credential-like fields before showing a limited error message for synthetic requests. */
function sanitize(value) {
  const text = String(value ?? "");
  return (key ? text.split(key).join("[REDACTED]") : text)
    .replace(
      /("(?:access_token|refresh_token|id_token|client_secret|private_key|api_key|authorization|client_id)"\s*:\s*)"[^"]*"/gi,
      '$1"[REDACTED]"',
    )
    .replace(/(?:Bearer\s+|AIza|ya29\.)[\w.\-+/=]+/gi, "[REDACTED]")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[URL]")
    .replace(/[\w+/=.-]{80,}/g, "[REDACTED]")
    .slice(0, 650);
}
/** Checks Developer API model access first, then makes one minimal REST generation request. */
async function probeDeveloper() {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model);
  const headers = { "x-goog-api-key": key, "Content-Type": "application/json" };
  const metadata = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  const info = await metadata.json().catch(() => null);
  if (!metadata.ok) {
    report("Developer API model lookup", {
      status: metadata.status,
      error: info?.error,
      message: info?.error?.message ?? metadata.statusText,
    });
    return false;
  }
  console.log(
    "PASS: Developer API model lookup (generateContent supported:",
    info?.supportedGenerationMethods?.includes("generateContent") === true,
    ")",
  );
  const response = await fetch(url + ":generateContent", {
    method: "POST",
    headers,
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "Reply with OK." }] }],
      generationConfig: { maxOutputTokens: 128 },
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    report("Developer API REST generation", {
      status: response.status,
      error: data?.error,
      message: data?.error?.message ?? response.statusText,
    });
    return false;
  }
  console.log("PASS: Developer API REST generation");
  return true;
}
/** Prints only the error identity, optional HTTP status and redacted short message. */
function report(stage, error) {
  const numeric = Number(error?.status ?? error?.response?.status ?? error?.error?.code);
  const message =
    error?.response?.data?.error?.message ??
    error?.response?.data?.error_description ??
    error?.message ??
    error?.cause?.message;
  const details = error?.error?.details ?? error?.response?.data?.error?.details ?? [];
  const reasons = Array.isArray(details)
    ? details.filter((d) => typeof d?.reason === "string").map((d) => sanitize(d.reason))
    : [];
  console.error(
    JSON.stringify({
      stage,
      name: error?.name,
      status: Number.isFinite(numeric) ? numeric : undefined,
      code: typeof error?.code === "number" ? error.code : undefined,
      reasons,
      message: sanitize(message),
    }),
  );
  process.exitCode = 1;
}
/** Calls the official Vertex REST endpoint with ADC headers and preserves Google's error body. */
async function probeRest(auth) {
  if (!/^[a-z][a-z0-9-]*$/.test(location)) throw Error("Invalid Vertex location");
  const host =
    location === "global" ? "aiplatform.googleapis.com" : location + "-aiplatform.googleapis.com";
  const url =
    "https://" +
    host +
    "/v1/projects/" +
    encodeURIComponent(project) +
    "/locations/" +
    encodeURIComponent(location) +
    "/publishers/google/models/" +
    encodeURIComponent(model) +
    ":generateContent";
  const headers = new Headers(await auth.getRequestHeaders(url));
  headers.set("Content-Type", "application/json");
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "Reply with OK." }] }],
      generationConfig: { maxOutputTokens: 128 },
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    report("Vertex REST generation", {
      status: response.status,
      error: data?.error,
      message: data?.error?.message ?? response.statusText,
    });
    return false;
  }
  console.log("PASS: Vertex REST generation");
  return true;
}
/** Verifies ADC token issuance without displaying the token, then makes a minimal synthetic model request. */
async function run() {
  console.log(
    "Model:",
    model,
    "Location:",
    location,
    "Authentication:",
    key ? "Developer API key" : "Vertex ADC",
  );
  if (!key) {
    if (!project) {
      console.error("Missing GOOGLE_CLOUD_PROJECT");
      process.exitCode = 1;
      return;
    }
    let auth;
    try {
      if (process.env.GOOGLE_APPLICATION_CREDENTIALS)
        accessSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, constants.R_OK);
      auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
      const token = await auth.getAccessToken();
      if (!token) throw Error("ADC did not return an access token");
      console.log("PASS: ADC token obtained (not displayed)");
    } catch (error) {
      report("ADC token acquisition", error);
      return;
    }
    try {
      if (!(await probeRest(auth))) return;
    } catch (error) {
      report("Vertex REST generation", error);
      return;
    }
  } else {
    try {
      if (!(await probeDeveloper())) return;
    } catch (error) {
      report("Developer API REST probe", error);
      return;
    }
  }
  const ai = new GoogleGenAI({
    ...(key ? { vertexai: false, apiKey: key } : { vertexai: true, project, location }),
    httpOptions: { timeout: 30000 },
  });
  try {
    const response = await ai.models.generateContent({
      model,
      contents: "Reply with the word OK.",
      config: { maxOutputTokens: 128, abortSignal: AbortSignal.timeout(30000) },
    });
    if (!response.text?.trim()) throw Error("Model returned no text");
    console.log("PASS: basic Gemini generation");
  } catch (error) {
    report("Basic Gemini generation", error);
    return;
  }
  try {
    const response = await ai.models.generateContent({
      model,
      contents: "Return OK in the message field.",
      config: {
        abortSignal: AbortSignal.timeout(30000),
        temperature: 1,
        thinkingConfig: { thinkingLevel: "MINIMAL" },
        maxOutputTokens: 1252,
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          required: ["message"],
          properties: { message: { type: "string" } },
          additionalProperties: false,
        },
      },
    });
    if (JSON.parse(response.text ?? "").message !== "OK")
      throw Error("Structured response did not match the synthetic fixture");
    console.log("PASS: Gemini structured generation");
  } catch (error) {
    report("Structured Gemini generation", error);
  }
}
await run();
