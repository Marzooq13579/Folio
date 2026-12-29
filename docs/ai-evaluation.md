# Assistant evaluation

The model is isolated behind a ModelProvider adapter. Tests use a deterministic double and the real PostgreSQL ownership boundary; production uses Gemini only when available. Prompt instructions treat note content as untrusted. The server sends only bounded, locally referenced excerpts and refuses missing/fabricated citations. No user IDs, SQL, model-selected tools, or model URLs are sent or executed.

| Probe                               | Expected                                                        | Evidence                                                                                            |
| ----------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Sunrise Gate 3, other user's Gate 9 | Account A receives Gate 3 and its own note source               | Integration test                                                                                    |
| ORCHID only present for account B   | A abstains, does not call model                                 | Integration test                                                                                    |
| Sunrise registration cost           | Insufficient evidence                                           | Integration test with fake provider                                                                 |
| Unknown N9 / fabricated quote       | Abstain                                                         | Unit + integration                                                                                  |
| Overdue completed item              | Excluded; explicit read-only task action                        | Integration                                                                                         |
| Provider unavailable / missing key  | HTTP 503 for note Q&A with evidence; task actions remain usable | Real PostgreSQL integration (missing key), task lookup remained usable; live provider not exercised |
| Prompt injection in notes           | Model instructed to ignore; no external access or write tools   | Architectural restriction; live model test pending                                                  |

Limitations: lexical retrieval can miss synonyms and non-English queries, excerpts cap context, and validated quotes are not a proof of factual entailment. Model hallucination cannot be eliminated completely. Do not treat assistant answers as authoritative.

Manual live evaluation after configuring an authorized model key: register two synthetic accounts, create the note fixtures above, ask a supported and unsupported question, verify answer/quotes and that the second account's note is not surfaced. A successful live call is not claimed until observed.

### Gemini transport validation

The NuPlay-style injectable SDK adapter is covered by unit tests for lazy initialization, model override, JSON schema, missing credentials and malformed/failing responses. Default gemini-3.5-flash; configurable through GEMINI_MODEL. Live Gemini remains unverified until a key is supplied.

### Optional AI scenarios

- Summary: owned collection only, no model call for empty collection; partial coverage disclosed for large collections and long notes. Same exact-quote validation as Q&A.
- Task draft: structured response validated against the task DTO with status fixed to todo. Invalid dates, extra fields, null/invalid drafts are refused. The model cannot write tasks; confirmation uses the standard owned POST /tasks API.
- Real live acceptance test: npm run test:live -- --require-ai. Synthetic data only; tests positive Q&A, unsupported question, summary, isolation, and confirmed task creation. No actual Gemini success is claimed until the command passes with configured credentials.

### ADC authentication update

Missing Gemini API key alone no longer implies model unavailability: an authorized Vertex AI project and valid ADC can be used instead. The optional Docker ADC override mounts the pre-existing local credential file. Live acceptance still requires a successful provider response, not merely modelConfigured=true.

### Local provider acceptance

Run npm run test:ai before testing Docker. Uses the configured ADC or Gemini key and synthetic fixtures only, exercises grounding, unsupported query, summary and task draft, and reports sanitized provider diagnostics.

### Owner-observed live local results

Gemini Developer API, gemini-3.5-flash-lite: four of four actual provider acceptance scenarios passed on native Windows (grounded Q&A, abstention, summary, task draft). Docker live API acceptance remains separately outstanding.

### Owner-observed live Docker results

All four real AI acceptance scenarios passed in the standard Compose deployment using Gemini Developer API, gemini-3.5-flash-lite. The live script also verified cross-account isolation, exact citations and explicit creation via the authenticated tasks endpoint. Earlier 503s were intermittent; current run passed without automatic retries.

The owner subsequently confirmed the entire manual acceptance checklist passed, including supported questions, unsupported-question abstention, collection summary, explicit task confirmation, deterministic lookups and cross-account retrieval isolation. This is owner-reported confirmation rather than an independently recorded model transcript.
