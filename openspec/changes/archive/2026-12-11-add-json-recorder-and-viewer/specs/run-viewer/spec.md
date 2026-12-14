# Spec Delta

## Purpose
Lets a person step through a recorded run in a browser and see the state of the market at any tick, to check that the recording holds what is needed to play a finished day back.

## ADDED Requirements

### Requirement: A recording is loaded and checked
The viewer SHALL load a recording file and show its first position (the initial state) once loaded. It SHALL refuse a file whose `schemaVersion` it does not know, and a file that is not valid JSON or lacks the fields of the recording, and show a message saying why instead of a tick.

#### Scenario: Unknown version
- **WHEN** the file's `schemaVersion` is not one the viewer supports
- **THEN** no tick is shown and the message names the version found and the versions supported

### Requirement: A tick shows the state of the market
For the selected position the viewer SHALL show the tick number, the visitor count, one stock bar per stall with its stock and maximum, each worker as busy, idle or releasing, each task with its type and assignee, and the events applied in that tick. A worker is busy when a task names it as assignee, and releasing when it carries the release mark.

#### Scenario: Busy releasing worker
- **WHEN** the selected tick has a released worker that is still on a task
- **THEN** that worker is shown as releasing and the task lists it as assignee

#### Scenario: Initial position
- **WHEN** the recording has just been loaded
- **THEN** the position shows tick 0 with the initial state and no events

### Requirement: The viewer moves through ticks
The viewer SHALL offer a scrubber covering every position from the initial state to the last frame, and play and pause controls. Moving the scrubber SHALL show that position. Playing SHALL advance one position per interval and stop at the last frame.

#### Scenario: Scrub to a tick
- **WHEN** the scrubber is moved to tick 12
- **THEN** the view shows the state after tick 12 and the events of tick 12

#### Scenario: Play to the end
- **WHEN** play is pressed on tick 18 of a 20-tick recording
- **THEN** the view advances to tick 20 and stops there with playback paused

### Requirement: The viewer only reads the recording
The viewer SHALL show only what the recording file contains and SHALL NOT run or import the sim's logic.

#### Scenario: No sim code in the page
- **WHEN** the viewer page is loaded
- **THEN** its scripts contain no import of sim code that runs at runtime; types used from the sim are erased at build time
