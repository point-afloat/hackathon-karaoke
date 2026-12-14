# json-lines-recording Specification

## Purpose
Stores a run as it happens, one line per tick, so a crash or a killed process loses at most the tick in progress, and can be read back as the same recording the one-shot JSON file gives.

## Requirements

### Requirement: A header line starts the file
The recorder SHALL start the file when the run starts with one JSON line holding `schemaVersion`, `seed` and the initial state, replacing a file that already exists at the path and creating missing parent directories.

#### Scenario: Header before the first tick
- **WHEN** a run has started and no tick has run yet
- **THEN** the file exists and holds exactly one line, the header

### Requirement: One line is appended per tick
The recorder SHALL append one JSON line per tick as soon as the tick has finished, holding the same frame fields as the one-shot JSON file: the tick number, the state after the tick, the events, the created tasks and the finished tasks.

#### Scenario: Lines grow with the run
- **WHEN** 3 ticks have finished
- **THEN** the file has 4 lines: the header and 3 frames in tick order

### Requirement: The file reads back as a recording
A reader SHALL turn the file's text into a recording with the same fields as the one-shot JSON recording (`schemaVersion`, `seed`, `initialState`, `frames`). A last line that is incomplete because the process died while writing it SHALL be ignored. A bad line anywhere else, or a missing header, SHALL be reported as an error.

#### Scenario: Crash mid-write
- **WHEN** the file ends with half of a frame line
- **THEN** the reader returns the frames before it and no error

#### Scenario: Same frames as memory
- **WHEN** a run with a worker joining mid-run is recorded by the lines recorder and a memory recorder and the file is read back
- **THEN** its frames and initial state equal the memory recorder's

### Requirement: Writing does not influence the run
A failure to write SHALL NOT stop the run or change its result, and SHALL be reported through the runner's recorder error handling. The recorder SHALL keep trying on later ticks.

#### Scenario: Unwritable path
- **WHEN** the file cannot be written during a 5-tick run
- **THEN** all 5 ticks run and the error handler is called

### Requirement: A recorder can continue an existing file
In continue mode the recorder SHALL keep the file's header and the frames it holds, SHALL remove a last line that is incomplete, and SHALL append the following frames after them, without writing a second header. If the file does not exist or has no valid header, the recorder SHALL start a new file as usual. A reader function SHALL give the recording of a file together with the length of its valid part.

#### Scenario: Continue after a crash
- **WHEN** a file holds a header, 5 frames and half of a sixth line, and a run continues it for 3 more ticks
- **THEN** the file holds one header and frames 6 to 8 after frames 1 to 5, with no broken line

#### Scenario: Same file as an uninterrupted run
- **WHEN** a run is stopped after 5 ticks, continued from the state after tick 5 for 3 more ticks, and compared with an uninterrupted run of 8 ticks with the same inputs
- **THEN** the two files have equal headers and equal frames
