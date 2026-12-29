import { describe, expect, it, vi } from "vitest";
import { ThinkingLevel } from "@google/genai";
import { loadConfig } from "../../config.js";
import { createModel, modelFailure } from "./provider.js";

const excerpts = [{ ref: "N1", title: "Sunrise run", text: "Meet at Gate 3." }];

describe("Gemini provider", () => {
  it("uses the configured model and bounded structured output with one lazy client", async () => {
    const generate = vi.fn(async () => ({
      text: '{"claims":[{"claim":"Gate 3","ref":"N1","quote":"Meet at Gate 3."}]}',
    }));
    const factory = vi.fn(() => generate);
    const provider = createModel(
      loadConfig({ GEMINI_API_KEY: "test-key", GEMINI_MODEL: "gemini-3.8-flash" }),
      factory,
    );
    expect(factory).not.toHaveBeenCalled();

    const answer = await provider.answer("Where?", excerpts);
    await provider.answer("Where?", excerpts);

    expect(factory).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledWith({
      vertexai: false,
      apiKey: "test-key",
      httpOptions: { timeout: 30000 },
    });
    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-3.8-flash",
        contents: JSON.stringify({ question: "Where?", excerpts }),
        config: expect.objectContaining({
          responseMimeType: "application/json",
          responseJsonSchema: expect.any(Object),
          maxOutputTokens: 1252,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        }),
      }),
    );
    expect(answer).toEqual({ claims: [{ claim: "Gate 3", ref: "N1", quote: "Meet at Gate 3." }] });
    expect(loadConfig({}).GEMINI_MODEL).toBe("gemini-3.5-flash");
  });

  it("returns a controlled 503 for a missing key without opening a client", async () => {
    const factory = vi.fn();
    await expect(
      createModel(loadConfig({}), factory).answer("Where?", excerpts),
    ).rejects.toMatchObject({ status: 503, code: "MODEL_UNAVAILABLE" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("uses Vertex AI ADC without a key and defaults the location to global", async () => {
    const factory = vi.fn(() => vi.fn(async () => ({ text: '{"claims":[]}' })));
    await createModel(
      loadConfig({ GOOGLE_CLOUD_PROJECT: " test-project ", GEMINI_API_KEY: " " }),
      factory,
    ).answer("Where?", excerpts);
    expect(factory).toHaveBeenCalledWith({
      vertexai: true,
      project: "test-project",
      location: "global",
      httpOptions: { timeout: 30000 },
    });
    await createModel(
      loadConfig({ GOOGLE_CLOUD_PROJECT: "test-project", GOOGLE_CLOUD_LOCATION: "us-central1" }),
      factory,
    ).answer("Where?", excerpts);
    expect(factory).toHaveBeenLastCalledWith(
      expect.objectContaining({ vertexai: true, location: "us-central1" }),
    );
  });

  it("prefers an explicit Gemini key and refuses ambiguous ambient Google API keys", async () => {
    const factory = vi.fn(() => vi.fn(async () => ({ text: '{"claims":[]}' })));
    await createModel(
      loadConfig({ GEMINI_API_KEY: "key", GOOGLE_CLOUD_PROJECT: "project" }),
      factory,
    ).answer("Where?", excerpts);
    expect(factory).toHaveBeenCalledWith(
      expect.objectContaining({ vertexai: false, apiKey: "key" }),
    );
    factory.mockClear();
    await expect(
      createModel(
        loadConfig({ GOOGLE_CLOUD_PROJECT: "project", GOOGLE_API_KEY: "ambient" }),
        factory,
      ).answer("Where?", excerpts),
    ).rejects.toMatchObject({ status: 503, code: "MODEL_UNAVAILABLE" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("handles malformed JSON and provider failures without leaking details", async () => {
    const config = loadConfig({ GEMINI_API_KEY: "test-key" });
    for (const transport of [
      async () => ({ text: "not JSON" }),
      async () => {
        throw new Error("private provider detail");
      },
    ]) {
      await expect(
        createModel(config, () => transport).answer("Where?", excerpts),
      ).rejects.toMatchObject({
        status: 503,
        code: "MODEL_UNAVAILABLE",
        message: "The model did not respond successfully. Please retry.",
      });
    }
  });
  it("reports only safe diagnostic categories and numeric status", () => {
    expect(
      modelFailure({ status: 403, message: "PERMISSION_DENIED private note or token" }),
    ).toEqual({ status: 403, signals: ["PERMISSION_DENIED"], invalidJson: false });
    expect(modelFailure({ cause: { code: "ENOTFOUND", message: "private hostname" } })).toEqual({
      status: undefined,
      signals: ["ENOTFOUND"],
      invalidJson: false,
    });
    expect(modelFailure(new SyntaxError("private JSON"))).toEqual({
      status: undefined,
      signals: [],
      invalidJson: true,
    });
  });
});
