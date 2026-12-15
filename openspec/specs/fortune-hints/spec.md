# fortune-hints Specification

## Purpose

Lets a player pay coins at the fortune teller for a short creative hint about their own secret brief, kept private like the brief.

## Requirements

### Requirement: A hint costs coins and is limited
A hint SHALL cost 4 coins, taken from the player's elf in the sim, and a player SHALL be able to buy at most 3 hints. A `buy_hint` input SHALL make an event only when the elf exists and is not leaving, has at least the price in coins and has bought fewer than 3 hints; otherwise it SHALL change nothing. The elf SHALL carry the number of hints bought, and a missing number SHALL mean 0.

#### Scenario: Paying
- **WHEN** an elf with 10 coins and 0 hints bought has a valid `buy_hint` applied
- **THEN** it has 6 coins and 1 hint bought

#### Scenario: No hints left
- **WHEN** an elf that has bought 3 hints asks for another
- **THEN** nothing is taken and the request is refused with `no hints left`

#### Scenario: Two in one tick
- **WHEN** an elf with 5 coins has two `buy_hint` inputs in one tick
- **THEN** one is applied and the other changes nothing

### Requirement: A paid hint is always delivered
After the sim has taken the coins, the server SHALL write the hint and store it for the owner. If Mistral is off, slow, fails or gives a text that fails the checks, a curated fallback SHALL be used. A hint that was paid for and not yet stored (the counter is ahead of the stored hints) SHALL be delivered on the player's next request without charging again.

#### Scenario: Mistral fails
- **WHEN** Mistral does not answer within its time limit during a hint
- **THEN** the player still gets a hint, taken from the fallbacks

#### Scenario: Paid but not stored
- **WHEN** the elf shows 2 hints bought and the server holds 1
- **THEN** the next hint request delivers the missing hint and takes no coins

### Requirement: A hint is private to its owner
The text of a hint SHALL be shown only to the player who bought it. It SHALL NOT appear in the event stream, the snapshot, the day file, the public riddle list, or the console. The public event of a purchase SHALL carry the worker id only.

#### Scenario: Not in the stream
- **WHEN** a hint has been bought and delivered
- **THEN** no text of it is found in the stream, the snapshot, the day file, `/api/riddles` or the console output

### Requirement: Only the title and tagline are sent
A hint request to Mistral SHALL hold the title and tagline of the player's brief and the instruction, and SHALL NOT hold the constraint, the player's name or login, or any other player's data.

#### Scenario: What is sent
- **WHEN** a hint is written for a brief
- **THEN** the request body contains its title and tagline and none of the constraint, name or login

### Requirement: Hints belong to the brief held
The hints shown to a player SHALL be those written for the brief they hold now. A re-roll SHALL keep the stored hints and SHALL NOT reset the count of hints bought.

#### Scenario: After a re-roll
- **WHEN** a player with 1 hint re-rolls their brief
- **THEN** the brief panel shows no hint, and 2 more hints can be bought
