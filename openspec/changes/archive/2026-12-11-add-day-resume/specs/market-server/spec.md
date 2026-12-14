# Spec Delta

## ADDED Requirements

### Requirement: A restart can continue the day
When started with resume enabled and a day file exists with a valid header, the server SHALL continue that day: the run starts from the state after the last finished tick in the file, uses the seed stored in the file, appends to the same file, and keeps counting ticks from there. If the file does not exist, the server SHALL start a new day.

#### Scenario: Resume after a kill
- **WHEN** the server is killed after tick 40 and started again with resume enabled
- **THEN** the market continues at tick 41, the file has one header and consecutive frames, and a viewer's snapshot shows the state after tick 40

### Requirement: A new day never overwrites an old one
When started without resume and a day file already exists, the server SHALL rename that file to a backup file next to it before starting, and SHALL tell the user where it went.

#### Scenario: Start without resume
- **WHEN** the server is started without resume and a day file with 100 frames exists
- **THEN** that file is kept under a backup name and a new file with a new header is started
