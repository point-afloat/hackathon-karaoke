# Spec Delta

## Purpose
Draws the market as a picture of a plaza, so the team can watch the state of the day instead of reading numbers.

## ADDED Requirements

### Requirement: The plaza is drawn from the selected tick
The scene SHALL draw, for the selected position, a plaza with a tree in the centre, a fortune tent, houses, an arch gate and six stall slots. It SHALL draw only from the data of that position and SHALL NOT change what the viewer receives or stores.

#### Scenario: Initial position
- **WHEN** a recording or a live feed is loaded at its first position
- **THEN** the plaza, the tree, the tent, the gate and the stalls of that state are drawn

### Requirement: Stalls show their stock
Each stall in the state SHALL take a stall slot in state order and show goods on its counter in proportion to its stock. A stall at or below 20% of its maximum stock SHALL show a low-stock sign. Slots without a stall SHALL be drawn as closed stalls. If the state has more stalls than slots, the scene SHALL say how many are not shown.

#### Scenario: Low stock
- **WHEN** a stall has 15 of 100 in stock
- **THEN** it shows few goods and the low-stock sign

#### Scenario: Closed slots
- **WHEN** the state has one stall
- **THEN** one stall is open and the other five slots are closed

### Requirement: Workers go where their work is
Each worker SHALL be a figure. A worker with a task SHALL stand at the stall of that task, an idle worker near the gate, and a releasing worker SHALL be marked. Figures SHALL move smoothly between places and SHALL NOT jump.

#### Scenario: Worker takes a task
- **WHEN** an idle worker is assigned the refill task of a stall
- **THEN** its figure walks from the gate area to that stall

### Requirement: Visitors are figures
The scene SHALL draw one visitor figure per visitor up to a cap of 60, walking around the plaza, so that a rising count adds figures and a falling count removes them.

#### Scenario: Cap
- **WHEN** the state has 200 visitors
- **THEN** 60 visitor figures are drawn

### Requirement: Events are narrated in a message box
The scene SHALL show the latest messages in a box at the bottom. A visitor change SHALL read as a crowd arriving or leaving with its size, a worker join as the worker joining the market, and a worker release as the worker leaving after its task, each naming the worker by its short id. The box SHALL keep the last 3 messages.

#### Scenario: Join message
- **WHEN** a frame contains a worker join
- **THEN** a message says that the worker joined the market

### Requirement: The HUD shows the time and the counts
The scene SHALL show the market's name, the date and time when a clock is available and the tick number otherwise, the number of visitors and the number of workers.

#### Scenario: Clock
- **WHEN** the clock starts at 10:00 with a tick of one second and the position is tick 90
- **THEN** the HUD shows 10:01:30

### Requirement: The scene is drawn with shapes at a small size
The scene SHALL be drawn with plain shapes on a small canvas that is scaled up without smoothing, and SHALL NOT load images or libraries.

#### Scenario: No assets
- **WHEN** the page is loaded
- **THEN** no image or font file is requested for the scene
