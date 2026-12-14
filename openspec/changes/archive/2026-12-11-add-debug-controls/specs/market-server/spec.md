# Spec Delta

## ADDED Requirements

### Requirement: A local test mode accepts debug actions
With test mode on, `POST /api/debug` SHALL accept a JSON body with an `action` of `add_worker`, `remove_worker` (a worker id), `visitors` (a whole number, absolute value at most 100) or `create_task` (a stall id), and SHALL queue the matching input for the next tick, answering with 202. It SHALL answer 400 for an unknown action or a bad body, and 413 for a body over the size limit. With test mode off, the endpoint SHALL answer 404.

#### Scenario: Add an elf
- **WHEN** `{"action":"add_worker"}` is posted in test mode
- **THEN** the answer is 202 with the new worker's id, and the next tick has a worker_join event for it

#### Scenario: Off by default
- **WHEN** the same request is posted without test mode
- **THEN** the answer is 404 and nothing is queued

### Requirement: Test mode is local and safe from other pages
The server SHALL refuse to start with test mode on unless it listens on a loopback address. The endpoint SHALL accept only a JSON content type (415 otherwise) and SHALL answer 403 to a request whose `Host` is not a loopback name or whose `Origin` is present and is not the server's own address. The snapshot SHALL say whether test mode is on.

#### Scenario: Not on a public address
- **WHEN** the server is started with test mode on and a non-loopback host
- **THEN** it refuses to start and says why

#### Scenario: Request from another page
- **WHEN** a request carries an `Origin` of another site
- **THEN** the answer is 403 and nothing is queued

#### Scenario: Rebinding
- **WHEN** a request carries a `Host` of a name that is not loopback
- **THEN** the answer is 403 and nothing is queued
