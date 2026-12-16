# Tasks

## 1. The new kind (sim)

- [x] 1.1 Add the kind to the table, the cat keys, `SimTask.cat`, the producer and the stamina effect. Verify: sim tests for the chance, the cap, no repeated cat, the stamina and its cap, and the preferences validation.

## 2. The cats (viewer)

- [x] 2.1 Add `catPosition` (routes, pauses, keeping off stalls, tent and tree) and draw the wandering cats in place of the fixed ones. Verify: viewer tests that cats move, stay on open ground and never stand in an avoided rectangle over a day.
- [x] 2.2 Send elves to the cat they pet; the cat sits and shows a heart while petted; unknown keys do nothing. Verify: scene model and draw tests for the target, the sitting cat and an unknown key.
- [x] 2.3 Add the words ("wants a cuddle", "pets the cat") and the preference label "Pet a cat". Verify: viewer tests for known and unknown keys.

## 3. Check

- [x] 3.1 Run all packages and `openspec validate`; run a three-hour simulation and a screenshot. Verify: all green; a few petting tasks an hour; the market stays calm; the cats walk.
