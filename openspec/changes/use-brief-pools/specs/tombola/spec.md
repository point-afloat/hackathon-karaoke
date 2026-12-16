# Spec Delta

## MODIFIED Requirements

### Requirement: The ambo winner gets a secret amendment
The ambo winner SHALL get one amendment, an entry of `tombolaTwists` in the pool file chosen at random, shown only to the winner.

#### Scenario: Amendment text
- **WHEN** the ambo prize is drawn
- **THEN** the winner's own view holds one of the twists and the public view says only that a prize went to them

#### Scenario: Private text
- **WHEN** the ambo prize is drawn
- **THEN** only the winner's own view holds the amendment; the public view says only that a prize went to the winner
