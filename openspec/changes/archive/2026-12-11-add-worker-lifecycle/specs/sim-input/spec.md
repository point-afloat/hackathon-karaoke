# Spec Delta

## Purpose

Lets code outside the simulation, such as a test, a script or later a hook, send input that the simulation applies at a well-defined tick, so that what entered a run can be seen in its recording.

## ADDED Requirements

### Requirement: Inputs wait in a queue
The simulation SHALL provide a queue to which outside code can add inputs at any time. Taking the inputs out SHALL return them in the order they were added and SHALL empty the queue.

#### Scenario: Order is kept
- **WHEN** input A, then input B, are added to the queue and the queue is taken out
- **THEN** the result is A followed by B, and a second take returns nothing

#### Scenario: Empty queue
- **WHEN** nothing was added and the queue is taken out
- **THEN** the result is empty

### Requirement: Inputs are handed to the tick as events
Advancing a tick with a list of inputs SHALL turn each input into one event of that tick. Those events SHALL be applied in that tick, after the events from the simulation's own producers, in the order of the inputs, and SHALL appear in that tick's record.

#### Scenario: Input appears in the record
- **WHEN** a tick is advanced with one worker-join input
- **THEN** that tick's record lists one worker-join event, and the event is applied in that tick

#### Scenario: No inputs
- **WHEN** a tick is advanced with no inputs
- **THEN** the tick behaves exactly as it does without the input feature

### Requirement: The runner hands each tick its inputs
When a run is given a source of inputs, the runner SHALL take the inputs available at the start of each tick and hand them to that tick. An input added while a tick is being advanced SHALL be applied in the next tick, never twice and never lost.

#### Scenario: Input added during a run
- **WHEN** an input is added to the queue while tick 3 is being advanced, in a run of five ticks
- **THEN** it is applied in tick 4 and in no other tick

#### Scenario: Run without a source
- **WHEN** a run is started without a source of inputs
- **THEN** it behaves exactly as it does without the input feature

### Requirement: Input does not break recording
A run that receives input SHALL be recorded like any other: every recorder SHALL receive the same records, and the states in the records SHALL be the states the run produced.

#### Scenario: Recorder sees input events
- **WHEN** a run with a worker-join input and a memory recorder completes
- **THEN** the recorded frame of the tick that received the input lists the worker-join event
