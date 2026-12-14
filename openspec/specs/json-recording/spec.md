# json-recording Specification

## Purpose
Stores a finished run as a single JSON file made of the recorded frames, so the day can be played back later without running the sim again.

## Requirements

### Requirement: The file holds the whole run
The recorder SHALL write one JSON file with these fields: `schemaVersion`, `seed`, `initialState`, and `frames`. `frames` SHALL hold one entry per recorded tick, in tick order. Each frame SHALL carry the tick number, the state after that tick, the events applied in it, the tasks created in it and the tasks finished in it.

#### Scenario: Twenty-tick run
- **WHEN** a run of 20 ticks ends with the file recorder registered
- **THEN** the file contains 20 frames numbered 1 to 20, the initial state, the seed of the run and the schema version used by the recorder interface

### Requirement: The file is written when the run ends
The recorder SHALL write the file when the run ends and SHALL NOT write a partial file before that. A run that ends writes the file even if it recorded no ticks.

#### Scenario: File appears at the end
- **WHEN** a run of 3 ticks is in progress and has finished its second tick
- **THEN** no file has been written yet, and after the run ends the file exists with 3 frames

### Requirement: The file reads back as the same frames
Reading the file back and parsing it SHALL give frames equal to those a `MemoryRecorder` registered in the same run holds, and an initial state equal to the one it holds.

#### Scenario: Round trip with worker input
- **WHEN** a run with a worker joining mid-run is recorded by both recorders and the file is parsed
- **THEN** its frames and initial state equal the memory recorder's

### Requirement: The destination is chosen by the caller
The recorder SHALL take the file path when it is created and SHALL create missing parent directories. It SHALL replace a file that already exists at that path.

#### Scenario: Missing directory
- **WHEN** the path points into a directory that does not exist yet
- **THEN** the directory is created and the file is written

### Requirement: Writing does not influence the run
A failure to write the file SHALL NOT stop the run or change its result. The failure SHALL be reported through the runner's recorder error handling.

#### Scenario: Unwritable path
- **WHEN** the path cannot be written and the run has 5 ticks
- **THEN** all 5 ticks run, the final state equals that of a run without the file recorder, and the error handler receives the failure
