# market-scene Specification

## Purpose
Draws the market as a picture of a plaza, so the team can watch the state of the day instead of reading numbers.

## Requirements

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

### Requirement: The scene is drawn with shapes at a small size
The scene SHALL be drawn with plain shapes on a small canvas that is scaled up without smoothing, and SHALL NOT load images or libraries.

#### Scenario: No assets
- **WHEN** the page is loaded
- **THEN** no image or font file is requested for the scene

### Requirement: The tent can be entered
Clicking the tent on the plaza SHALL open the tent interior for that viewer only. The interior SHALL be drawn on the same canvas, as the picture of the fortune teller at her table (`scene/tent_inside.png`) once it has loaded, and from plain rectangles until then, with the ball, the cat, the candles and the hourglass as the things to click on the picture, the lights dimmed while the candles are out, and the fortune shown on a panel under the top bar of the HUD; SHALL always show a way back, and Escape or the back button SHALL return to the plaza. With a sprite atlas that has it, the back button SHALL be the arrow pill with laurels in the top left, and its picture SHALL cover the region that a click is tested against; without it, a plain box with the text "< Back" is drawn there. While a viewer is inside, the feed and the HUD SHALL continue, and nothing a viewer does inside SHALL be sent anywhere, stored or shown to other viewers.

#### Scenario: Enter and leave
- **WHEN** a viewer clicks the tent and later presses Escape
- **THEN** the interior is shown and then the plaza again, at the position the feed has reached

#### Scenario: Click outside the tent
- **WHEN** a viewer clicks the plaza away from the tent
- **THEN** nothing opens

### Requirement: The interior has things to click
The interior SHALL have a crystal ball, a cat, candles and an hourglass. Clicking the crystal ball SHALL show a fortune from a fixed list, a different one on each click until the list has been used. Clicking the cat SHALL make hearts rise. Clicking the candles SHALL put them out or light them again. Clicking the hourglass SHALL flip it, and it SHALL run out after a few seconds. The pointer SHALL show a hand over anything clickable.

#### Scenario: Fortunes
- **WHEN** the crystal ball is clicked twice
- **THEN** two different fortunes are shown, one after the other

#### Scenario: Candles
- **WHEN** the candles are clicked twice
- **THEN** they are out after the first click and lit after the second

### Requirement: Popular stalls and treated elves show it
A stall with an active modifier above 1 SHALL show twinkling stars over it, and an elf with an active treat SHALL show a warm glow. Both SHALL be derived only from the selected position, so scrubbing back shows what was true then.

#### Scenario: Boost ends
- **WHEN** the position moves past the end of a boost
- **THEN** the stars are gone

### Requirement: Elves show their level
An elf of level 2 SHALL wear a silver badge and an elf of level 3 a gold badge with a sparkle; a level 1 elf wears none. The badge SHALL be derived only from the selected position.

#### Scenario: Level 3
- **WHEN** an elf's level is 3 at the selected position
- **THEN** it wears the gold badge

### Requirement: The scene can be drawn over a background image
`drawScene` SHALL accept an optional background image. When given, it SHALL draw the image over the whole scene as the first layer and SHALL NOT draw the ground, houses, gate, lamps and garlands itself; everything else (tent, stalls, tree, people) SHALL be drawn on top. When it is not given, the scene SHALL be drawn as before. The viewer SHALL pass the image once it has loaded and SHALL keep drawing the old background if it has not loaded or fails to load.

#### Scenario: Image ready
- **WHEN** the scene is drawn with a background image
- **THEN** the image is drawn once at the top left, and no ground fill, house, gate, lamp or garland is drawn

#### Scenario: Image missing
- **WHEN** the scene is drawn without a background image
- **THEN** the drawn background appears exactly as before

### Requirement: The layout fits the background
The stall slots, the tree, the tent and the idle spots SHALL lie on the open ground of the background (x 30 to 290, y 56 to 132) with no stall overlapping another, the tent or the tree, and visitors SHALL never stand inside a stall or the tent.

#### Scenario: Visitors keep out
- **WHEN** a visitor's place is worked out at any time
- **THEN** it is inside the scene and outside every stall slot and the tent

### Requirement: The scene can be drawn with sprites
`drawScene` SHALL accept an optional sprite atlas. With it, stalls, the tree, visitors and elves SHALL be drawn from sprites; without it, they SHALL be drawn as before. A stall in a slot SHALL be an open stall sprite and an empty slot a closed one, with the same look; open stalls SHALL NOT show their stock as a bar, but SHALL keep the low-stock sign and the sparkles. Visitors SHALL use townsfolk sprites by index: the first 41 figures SHALL all look different (39 ordinary townsfolk and the two named ones, Howl and Sophie), and only after that SHALL the ordinary ones start over; Howl and Sophie SHALL appear at most once each and never repeat. Elves SHALL use the sprite for their level, keep the treated glow and the releasing halo, and show a speech bubble while working. The tree SHALL carry one ornament sprite for every ornament of the selected state, its look chosen from the player who hung it, and its lights SHALL show the commits of the selected state's tree (see "The tree is the time line of the day").

#### Scenario: Open and closed stalls
- **WHEN** a scene with one stall in slot 0 is drawn with sprites
- **THEN** slot 0 is drawn with an open stall sprite and every other slot with a closed one

#### Scenario: Ornaments are the hung ornaments
- **WHEN** the state has 5 ornaments
- **THEN** five ornament sprites are drawn on the tree, and none when it has none

#### Scenario: Baubles grow with the tree lights
- **WHEN** a state without a tree is drawn at a tick that gives 8 tree lights
- **THEN** the old time-driven lights are drawn with two baubles, and at 48 lights twelve (only for states recorded before trees were kept)

#### Scenario: Looks are used up before they repeat
- **WHEN** a scene with 80 visitor figures is drawn with sprites
- **THEN** the first 41 figures have 41 different looks including Howl and Sophie, the rest repeat ordinary townsfolk, and Howl and Sophie are drawn once each

#### Scenario: No sprites
- **WHEN** the scene is drawn without an atlas
- **THEN** stalls, tree, visitors and elves are drawn from rectangles as before

#### Scenario: No stock bar
- **WHEN** a healthy stall is drawn with sprites
- **THEN** nothing but its sprite is drawn for it, and a stall at or below the low-stock level also gets the low-stock sign

### Requirement: The sprite atlas is validated
The atlas description SHALL be accepted only with a positive scale and frames that have numeric `x`, `y`, `w`, `h`, `dw` and `dh`; invalid frames SHALL be ignored, and drawing a name that is not in the atlas SHALL draw nothing.

#### Scenario: A bad frame
- **WHEN** one frame has a missing size
- **THEN** it is ignored and the others still work

### Requirement: Things are drawn by depth
Stalls, the tent, the gate's frame, the tree, animals, visitors and elves SHALL be drawn back to front by the vertical position of their feet; a figure whose feet are above the feet of a stall or the tent SHALL be drawn behind it and one whose feet are below SHALL be drawn in front. The low-stock signs and sparkles of stalls SHALL be drawn over all of them.

#### Scenario: Behind a stall
- **WHEN** an elf's feet are above the feet of a stall
- **THEN** the elf is drawn before the stall

#### Scenario: In front of a stall
- **WHEN** an elf's feet are below the feet of a stall
- **THEN** the elf is drawn after the stall

#### Scenario: Stalls among themselves
- **WHEN** the scene is drawn
- **THEN** the stalls at the back are drawn before the stalls in front of them

#### Scenario: The gate's frame stands over those behind it
- **WHEN** the scene is drawn with a background picture and the atlas has a gate picture
- **THEN** the garland, snow, posts and lanterns of the gate are drawn again over the background, cut from the same pixels so nothing moves, with the opening left empty
- **AND** an elf whose feet are above the gate's entry is drawn behind that frame and one at the entry or below it in front

### Requirement: Figures walk round the stalls
Elves and visitors SHALL NOT walk through a stall's body, the tent or the foot of the tree: they SHALL walk round them, by the shortest way that keeps a small margin. The only way between the plaza and the ground below it SHALL be the opening of the gate. A visitor SHALL keep to its slow wander loop by walking after the point of it, at a steady walking speed, so it never jumps from one side of a stall to the other. The idle spots where elves wait SHALL all be on free ground.

#### Scenario: An elf goes to a stall
- **WHEN** a worker's target is a stall's work point on the far side of the tree or another stall
- **THEN** it walks round the obstacle and no step of its walk is inside a stall, the tent or the tree's foot, and it ends on the work point

#### Scenario: A target inside a stall
- **WHEN** a walker is given a target inside a stall's body
- **THEN** it goes to the nearest free spot outside it instead

#### Scenario: Leaving by the gate
- **WHEN** a worker walks from the plaza to the gate entry
- **THEN** it crosses the line of the wall only within the opening of the gate

#### Scenario: Visitors
- **WHEN** the crowd is followed for four minutes
- **THEN** no visitor stands inside a stall, the tent or the tree's foot, and none moves faster than the walking speed from one frame to the next

### Requirement: Figures turn to the way they walk
With sprites, elves and visitors SHALL face the way they last walked sideways: a figure walking left SHALL be drawn mirrored left to right and one walking right as the picture is, and a figure that stands still or only moves up and down SHALL keep its facing. A figure SHALL turn only after walking half a pixel the other way, so a wobbling path does not make it flicker. The level badge, treat star, halo and speech bubble SHALL NOT be mirrored.

#### Scenario: Walking left
- **WHEN** a visitor or an elf has walked to the left
- **THEN** its sprite is drawn mirrored

#### Scenario: Turning back
- **WHEN** a figure that faces left walks more than half a pixel to the right
- **THEN** it is drawn as the picture is again

#### Scenario: Standing still
- **WHEN** a figure stops, or walks straight up or down
- **THEN** it keeps the way it faced

### Requirement: The back stalls have their own look
With a sprite atlas that has them, the two stalls at the back of the square SHALL be drawn as the stargazer's stall (globe, books, stars; back left) and the cheese stall (back right) when a stall of the state is in their slot, and SHALL be drawn closed, with their shutters down and the same straight shape, when not. Without those sprites, they are drawn as the plain straight stalls, open or closed.

#### Scenario: Open back stalls
- **WHEN** the scene is drawn with sprites and the state has five stalls
- **THEN** the stargazer's stall is drawn open and the cheese stall is drawn closed

#### Scenario: Always the same look
- **WHEN** the scene is drawn with sprites, with six stalls
- **THEN** the stargazer's stall and the cheese stall are each drawn once and no plain straight stall is drawn

### Requirement: Decorations stand in the plaza
With a sprite atlas that has them, the scene SHALL draw a snowman, a sled and a snow cat on the ground in front of the tent, the gate and the right-hand stalls. They SHALL be sorted by their feet like every other thing in the plaza, and the ground they stand on SHALL be kept clear of walkers. They are fixed: nothing about them is stored or recorded.

#### Scenario: Decorations are drawn
- **WHEN** the scene is drawn with sprites
- **THEN** the snowman, the sled and the snow cat are each drawn once, at their own places

### Requirement: It snows over the plaza
With a sprite atlas that has the snowflake sprites, the scene SHALL draw falling snow in three layers: 70 tiny slow flakes behind the figures, and 26 medium and 9 big, faster flakes over them. A flake's place SHALL be a pure function of the clock, so nothing about the snow is stored or recorded, and SHALL always lie on or just outside the picture; a flake that leaves at the bottom SHALL start again at the top. Nearer layers SHALL fall faster, and every flake SHALL sway and drift a little to the right. `SceneState.snow` (0 to 1, default 1) SHALL thin the snow, and 0 SHALL draw none. Without the flake sprites, no snow is drawn. The snow SHALL NOT be drawn inside the tent.

#### Scenario: Three layers
- **WHEN** the scene is drawn with sprites at full strength
- **THEN** the far flakes are drawn before the figures and the middle and near flakes after them

#### Scenario: Gentler snow
- **WHEN** the strength is 0.5
- **THEN** about half as many flakes are drawn, and none at 0

#### Scenario: The same snow everywhere
- **WHEN** the snow is computed twice for the same time
- **THEN** every flake is in the same place

#### Scenario: Falling
- **WHEN** half a second passes
- **THEN** nearly every flake is lower, and the nearer the layer the further it has fallen

### Requirement: Cats wander the market
The white and the black cat SHALL move slowly across the open ground of the plaza, pausing to sit, and SHALL never stand inside a stall, the tent or the tree. Each cat's place SHALL depend only on the time and on the elves petting it, so nothing about it is recorded or made a task. An elf with no task whose first wish (first in its preferences order) is `pet_cat` SHALL walk after a cat all the time, beside it; an elf that is leaving, has a task or has another first wish SHALL not. A cat with such an elf beside it SHALL sit still and be petted, with several hearts spawning around it in new places as time goes on. Each cat SHALL have a tolerance for being petted (20 seconds for the white cat, 12 for the black one, the touchier): when it has run out the cat SHALL get up and walk off at once, and SHALL not be petted again for 15 seconds.

#### Scenario: Cats move over time
- **WHEN** a cat's place is taken a minute apart
- **THEN** the two places differ, and every place on its route is on the open ground

#### Scenario: Cats keep out of stalls
- **WHEN** a cat's place is taken at many times over a day
- **THEN** it is never inside a stall, the tent or the tree's foot

#### Scenario: Each cat has a walking, a sitting and a lying picture
- **WHEN** a cat walks, is at rest, or is being petted
- **THEN** it is drawn walking, sitting up or lying (at rest it sits up at one stop and lies at the next; a petted cat lies), and mirrored when it walks to the left

#### Scenario: A cat lover follows the cats
- **WHEN** a worker without a task has `pet_cat` first in its preferences
- **THEN** its target is beside a cat's place, and follows it as the cat walks

#### Scenario: A petted cat sits still with hearts around it
- **WHEN** an elf stands beside a cat
- **THEN** the cat stays in one place and several hearts show around it

#### Scenario: The cat has had enough
- **WHEN** a cat has been petted for its tolerance
- **THEN** it sets off along its route at once, and keeps its distance for 15 seconds

### Requirement: Stalls can be entered
Clicking an open stall on the plaza (the two back stalls always count as open) SHALL open that stall's interior for that viewer only, drawn on the same canvas: a plank wall, a sign with the stall's name, two shelves whose boxes show how full the stall is, the stall's owner large and breathing behind a counter, and the Back button of the tent. Escape or the Back button SHALL return to the plaza. A closed stall SHALL not be entered. The interior is a placeholder layout until each stall has its own picture; it SHALL be drawn from the recorded state and the clock only.

#### Scenario: Entering and leaving a stall
- **WHEN** the viewer clicks an open stall, and then the Back button
- **THEN** the stall's interior is shown, and then the plaza again

#### Scenario: A closed stall
- **WHEN** the viewer clicks a closed stall
- **THEN** nothing happens


### Requirement: A choir sings in front of the tree
While `SimState.choir` is set, and with a sprite atlas that has the choir sprites, the scene SHALL draw four singers, separate from the visitor crowd (they SHALL NOT use up or change any visitor look). They SHALL come in through the gate, walk round the stalls, the tent and the tree to a row in front of the tree, stand there and sing, and walk back out through the gate in the last 12 ticks of the choir. They SHALL be sorted by their feet like every other figure and SHALL use the path-finding of the other walkers. While walking they SHALL show the side pose of the way they go, or the back pose when going away from the viewer, and while standing the front pose, changing between the singing and the smiling face every 2 seconds, each singer a little out of step. While they sing, each singer SHALL send up music notes, one about every second, drawn from the note sprites, that rise about 14 pixels, sway and fade out; a note's place and look SHALL be a pure function of the clock and the singer, so nothing about the notes is stored. Without a choir in the state, or without the sprites, nothing is drawn, and a recording with no `choir` is drawn as before. The narration SHALL say when the choir arrives.

#### Scenario: Four singers in the row
- **WHEN** a choir has been running for 30 ticks
- **THEN** four choir figures are drawn at four different places in front of the tree, none inside a stall, the tent or the tree

#### Scenario: Coming and going
- **WHEN** the choir has been running for 2 ticks, and again when 4 ticks are left
- **THEN** the singers are between the gate and their row, with the side or back pose, not in the front pose

#### Scenario: Notes while singing
- **WHEN** the choir is singing at two times a second apart
- **THEN** each singer has notes above it, at different places at the two times, and none while they walk

#### Scenario: No choir
- **WHEN** a state has no `choir`, or the atlas has no choir sprites
- **THEN** no choir figure and no note is drawn

#### Scenario: Depth
- **WHEN** a singer stands in front of the tree and a visitor stands behind it
- **THEN** the visitor is drawn before the singer

### Requirement: A stall interior sells goods
The interior of an open stall SHALL list the goods of its shelf with name, price and a Buy button to a signed-in viewer with an elf, and SHALL show the viewer's coins. A good that cannot be bought (too few coins, sold out, already bought) SHALL show its button disabled with the reason. After a purchase the panel SHALL show the new coins.

#### Scenario: Cannot afford
- **WHEN** the viewer has 2 coins and an item costs 4
- **THEN** its button is disabled and says "not enough coins"

#### Scenario: Not signed in
- **WHEN** a viewer who is not signed in opens a stall
- **THEN** the goods and their prices are shown without a Buy button

### Requirement: Elves show what they wear and when they are sluggish
An elf SHALL be drawn with each cosmetic in its `wears` list (an unknown id draws nothing), and while its `sluggishUntilTick` is above the selected tick it SHALL look sleepy (a slow bob and a small "z"). Both SHALL be derived only from the selected frame, so scrubbing and replay show them.

#### Scenario: A hat on a replayed day
- **WHEN** a frame is shown in which an elf wears a hat
- **THEN** the hat is drawn on that elf without any call to the sim or the server

### Requirement: The crystal ball offers a hint
Clicking the crystal ball SHALL still show a fortune. For a signed-in viewer with an elf and a brief it SHALL also offer "Ask for a hint" with the price and the number left; a viewer who cannot ask SHALL see the reason (no brief yet, not enough coins, no hints left). While a hint is written a busy sign SHALL show. The bought hint SHALL be shown to its owner only, in the tent, and the number left SHALL be derived from the selected frame.

#### Scenario: Not enough coins
- **WHEN** a viewer with 2 coins clicks the crystal ball
- **THEN** the offer is disabled and says "not enough coins"

#### Scenario: A hint arrives
- **WHEN** the viewer asks for a hint
- **THEN** a busy sign shows, and then the hint text appears in the tent

### Requirement: A stall can be entered
Clicking an open stall on the plaza (a stall of the state is in its slot) SHALL open that stall's interior for that viewer only, drawn on the same canvas: a plank wall, a sign with the stall's name, two shelves whose boxes show how full the stall is, the stall's owner large and breathing behind a counter, and the Back button of the tent. Escape or the Back button SHALL return to the plaza. A closed stall, the back stalls included, SHALL not be entered. The interior is a placeholder layout until each stall has its own picture; it SHALL be drawn from the recorded state and the clock only.

#### Scenario: A closed back stall
- **WHEN** the viewer clicks a back stall whose slot has no stall
- **THEN** nothing opens

#### Scenario: An open stall
- **WHEN** the viewer clicks an open stall
- **THEN** its interior opens, and Escape returns to the plaza

### Requirement: The tree is the time line of the day
The tree SHALL be drawn undecorated from its own picture, with four string-light wires winding from its foot to its star, one for each of the first `players` players to commit (in the order of the state's tree), and one bulb on each wire for each time slot between the configured start and end. The first slot SHALL be at the foot and the last just under the star. A bulb SHALL never be dark: it SHALL have one of five stages chosen by the player's commits in its slot (the 5-minute bins of the state grouped into slots by the configured start, end and slot length; bins before the start in the first slot and bins from the end on in the last): 0 commits dim, 1 or 2 lit, 3 to 5 bright, 6 to 9 big, 10 or more sparkling. The colour of a bulb SHALL be the colour of its player's wire. A bulb SHALL stay where it is, and only its stage and, for the sparkling stage, its twinkle (from the clock) SHALL change. Changing the end time or the slot length SHALL regroup the same commits into the new slots without losing any. A state without a `tree` SHALL be drawn with the old time-driven lights and the baubles for every four of them.

#### Scenario: Nothing yet
- **WHEN** the tree has no commits and the slot length gives five slots
- **THEN** 20 dim bulbs are drawn, five on each of four wires, from the foot to the star

#### Scenario: Commits raise a bulb
- **WHEN** a player has 1, 3, 6 and 10 commits in a slot
- **THEN** that bulb is drawn lit, bright, big and sparkling in turn, and the player's other bulbs are unchanged

#### Scenario: Other end time
- **WHEN** the end time moves from 14:00 to 15:00, or the slot length from 60 to 30 minutes
- **THEN** the bulbs are re-spaced to the new slots and every recorded commit still counts in the slot that holds its time

#### Scenario: Early and late commits
- **WHEN** a commit was made before the start or after the end
- **THEN** it counts in the first or the last slot

#### Scenario: More players than wires
- **WHEN** five players have committed and four wires are set
- **THEN** only the first four players' wires are drawn

#### Scenario: An old recording
- **WHEN** a recording's state has no tree
- **THEN** the tree is drawn with one light per 20 ticks and one bauble for every four lights, as before

#### Scenario: Stable places
- **WHEN** one more commit or ornament arrives
- **THEN** the bulbs and the earlier ornaments are drawn where they were
