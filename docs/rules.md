# Le Souk-Mercatino de Weihnachten: the rules

This is the whole game for a player. Read it once; it is short.

## The market and its elves

The market is a small Christmas market with stalls and visitors, shown on the big screen. Every player is **one elf** for the whole day. Your elf appears when you sign in with GitHub on the market's page, keeps your GitHub name, and stays however many Claude Code sessions you start or end. A session ending releases nobody.

Your elf works on the market's tasks by itself (refilling stalls, cleaning, decorating). You do not control it directly. You steer by the preferences you set for your character on the page. Elves gain experience the longer they work.

## The commit tree

The tree in the middle of the market shows the day's work as a time line.

- **Rows.** The foot of the tree is the start of the day and the star is the end. The day is cut into time slots (one hour by default, the organizer can make them shorter), and every slot is one row of bulbs.
- **Wires.** Each player has one wire of bulbs winding up the tree, in a colour of their own. The first players to commit get the first wires. A few players fit on the tree (four by default); the organizer can allow more.
- **Bulbs and stages.** Every commit you make lights your bulb in the slot where it happens. The bulb grows with the number of commits in that slot:
  - 0 commits: stage 0, a dim bulb,
  - 1 or 2 commits: stage 1, lit,
  - 3 to 5 commits: stage 2, bright,
  - 6 to 9 commits: stage 3, big,
  - 10 or more commits: stage 4, sparkling.
- **The time line.** The slot is the time of day (in the market's time zone) when the commit is seen by the market, not a time you or your computer give. If the day is made longer or the slots shorter, the bulbs are spaced again; no commit is lost.

## Ornaments

Whenever a Claude Code agent of yours finishes (a turn ends, or a sub-agent stops), an ornament is hung on the tree. The tree holds the last 24 ornaments, the oldest one falls off first. Ornaments do not change the bulbs.

## What is sent, and what is never read

A call to the market carries three things: the **event name** (for example `Commit` or `Stop`), your **player name**, and a **hash** of the session id. Nothing else.

The market never reads your prompts, files, tool names, the transcript, commit messages, branch names, the repository's name or what changed. A commit is only counted: the git hook passes no data to the script at all. The hook never slows down or breaks your work: it gives up after a short wait and always exits successfully.

## How to join, hook a repository and leave

1. **Join.** Sign in with GitHub on the market's page and press "Join the market". It shows a command with a one-use code that is good for 15 minutes. Run it in a terminal (Node 18 or newer). It saves the hook script and a private settings file in your home folder, hooks the repository you are in, and sends a test event. Run it again with a fresh code if it did not work.
2. **Hook a repository.** Commits count only in repositories that are hooked. In each repository you work in, run `add-repo`. If the repository already has a `post-commit` hook, or sets its own hooks folder, nothing is changed: the command prints the one line to add by hand.
3. **Check.** Make a commit. Your bulb lights within a few seconds. If it does not, run `doctor`: it names every part that fails and every repository that is not hooked.
4. **Leave.** Run `leave`. It removes the hook lines it wrote (only those that are exactly ours) and its own folder. You can join again later.
