# Design

## Context

`riddleFor(drawn)` makes the template riddle synchronously; the draw route calls it. Node 26 has `fetch`. No SDK can be installed here, and the Bedrock API key needs no request signing, so the Converse call is a plain HTTPS POST. See proposal.md for scope.

## Decisions

**1. A `RiddleMaker` is `(drawn: DrawnBrief) => Promise<string>`.** `templateMaker` wraps `riddleFor`. `withFallback(primary)` returns a maker that tries `primary`, validates the text and returns `riddleFor(drawn)` on any failure. The route awaits the maker; it never sees an error.

**2. The Bedrock call.** `POST https://bedrock-runtime.<region>.amazonaws.com/model/<modelId>/converse` with `Authorization: Bearer <token>`, JSON body `{ system: [{ text }], messages: [{ role: "user", content: [{ text }] }], inferenceConfig: { maxTokens: 300, temperature: 1 } }`. The model id is URL-encoded as one path segment. The answer text is `output.message.content[0].text`. The system text says: write one cozy, absurd, cryptic riddle for a closed stall at a Christmas market, at most 30 words, reveal nothing directly, never use the words of the parts, answer only as JSON `{"riddle": "..."}`. The user text lists the parts. The model's text is parsed as JSON after cutting it to the first `{` and the last `}` (models sometimes add a sentence around it).

**3. Untrusted output.** The riddle is a string from a model. It is cleaned of control characters, trimmed, length-checked, and checked to contain none of the part texts (case-insensitive). It is shown only through `textContent` in the viewer (already so).

**4. Failure is quiet and safe.** An `AbortSignal.timeout(8000)`, try/catch around everything, and one log line with a fixed kind ("timeout", "status 503", "bad answer", "rejected riddle"). No body or header of the response is logged.

**5. Configuration.** `loadBedrockConfig(env)` returns `{ enabled: true, config }` or `{ enabled: false, missing }`. The region must look like `[a-z]{2}-[a-z]+-\d` (it becomes part of a host name, so anything else is refused); the model id is non-empty and has no whitespace. `main.ts` builds the maker and prints the on/off line.

**6. Privacy.** The request holds only the parts. The stored riddle and the log never hold the token. A test uses a fake that echoes the request into error bodies and checks all outputs.

## Risks / Trade-offs

- **Cannot be tried against real Bedrock from here.** → Fake-fetch tests cover the contract; the setup note lists how to try it once and the model id to use (`aws bedrock list-inference-profiles` or the console).
- **A model may still give a riddle that hints at the product through meaning, not words.** → Only word-level checks are possible; the prompt asks for cryptic hints and the owner can see it on the page.
- **Access keys instead of an API key are not supported.** → Out of scope, see proposal.
