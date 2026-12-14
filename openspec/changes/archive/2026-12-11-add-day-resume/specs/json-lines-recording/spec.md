# Spec Delta

## ADDED Requirements

### Requirement: A recorder can continue an existing file
In continue mode the recorder SHALL keep the file's header and the frames it holds, SHALL remove a last line that is incomplete, and SHALL append the following frames after them, without writing a second header. If the file does not exist or has no valid header, the recorder SHALL start a new file as usual. A reader function SHALL give the recording of a file together with the length of its valid part.

#### Scenario: Continue after a crash
- **WHEN** a file holds a header, 5 frames and half of a sixth line, and a run continues it for 3 more ticks
- **THEN** the file holds one header and frames 6 to 8 after frames 1 to 5, with no broken line

#### Scenario: Same file as an uninterrupted run
- **WHEN** a run is stopped after 5 ticks, continued from the state after tick 5 for 3 more ticks, and compared with an uninterrupted run of 8 ticks with the same inputs
- **THEN** the two files have equal headers and equal frames
