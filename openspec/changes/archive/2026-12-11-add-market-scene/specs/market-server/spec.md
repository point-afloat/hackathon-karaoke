# Spec Delta

## ADDED Requirements

### Requirement: The snapshot carries the clock
`GET /api/state` and the `snapshot` event of the stream SHALL also carry a clock: the time the day starts (`startAt`, an ISO time taken from the environment, by default the time the server started) and the length of a tick in milliseconds (`tickMs`). A viewer can then compute the market time of any tick as `startAt` plus the tick number times `tickMs`.

#### Scenario: Clock in the snapshot
- **WHEN** the server is started with a day start of 10:00 and a tick of 1000 ms
- **THEN** the snapshot carries that start time and 1000 as the tick length
