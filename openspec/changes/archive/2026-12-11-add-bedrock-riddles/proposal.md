# Proposal

## Why

The handwritten riddles of `add-secret-briefs` are a safe start, but only about 70 combinations exist. You have Bedrock credit for the hackathon, so the riddle of each brief can be written by Claude: stranger, funnier and unique per brief. The template stays as the fallback, so a missing key, an outage or a bad answer never blocks a draw.

## What Changes

- A riddle maker interface: given a drawn brief, it returns the riddle text (async). The default is the template of `riddleFor`.
- A Bedrock riddle maker that calls the Bedrock Runtime Converse API with a Bedrock API key (bearer token), asks for one cozy, absurd riddle of at most 30 words as JSON, and checks the answer.
- Checks on the answer: it must be a string of 10 to 240 characters, must not contain the text of any part of the brief, and has control characters removed. Anything else counts as a failure.
- Any failure (no answer within 8 seconds, an HTTP error, a bad shape, a failed check) falls back to the template riddle. The draw never fails because of Bedrock.
- Configuration by environment: `AWS_BEARER_TOKEN_BEDROCK`, `AWS_REGION`, `BEDROCK_MODEL_ID`. Without all three, the template is used and the start message says so.
- What is sent to Bedrock: the parts of the brief (product, audience, twist, articles) and the instruction. Not the player's name, login or id.

## Capabilities

### New Capabilities
- `bedrock-riddles`: the riddle maker, the Bedrock call, the checks and the fallback.

### Modified Capabilities
- `secret-briefs`: the riddle of a brief comes from a riddle maker (Bedrock when configured, template otherwise).

## Impact

- Code: `apps/server/src/briefs/` (`riddleMaker.ts`, `bedrock.ts`, `routes.ts`), `main.ts`.
- Secrets: the bearer token comes only from the environment and is never logged, returned, stored or put in an error. Tested with an echoing fake.
- External service: briefs leave the server to AWS only when Bedrock is configured; this is the intended use of the user's credit.

## Out of Scope

- AWS access keys with request signing (SigV4): only the Bedrock API key is supported now. If the credentials are access keys, a follow-up change adds signing.
- Amendments for the tombola, the fortune teller's provocations, caching or regenerating riddles, cost limits beyond one call per draw, streaming.
