---
inclusion: always
---

# Commit rules

- One logical change per commit.
- Subject format: `Area: what changed`, at most 72 characters.
- Body says why the change was made and how it was verified.
- Wrap commit bodies at 72 characters.
- No attribution lines of any kind (no co-author or generated-by trailers).
- Stage by path (`git add <path>`), never `git add -A` or `git add .`.
- Never push.
- All commits go on branch `wip/build` only. Never switch branches and never touch `main` (no checkout, switch, merge, rebase or branch changes); the reviewer lands commits on `main`.
- Never use `git reset` in any form. Fix staging mistakes with `git restore --staged <path>`.
- Report at each checkpoint: real `git status` output, the commit list, test results with time, measured speeds, and anything not done or not verified, said plainly. Do not report credit figures.

## Small tasks, frequent commits
- Keep tasks small. A task that would touch more than a few files or take more than one sitting must be split into smaller tasks.
- Every task ends with its own commit, containing the code and its tests, as soon as the tests pass.
- A task that still grows is committed in several working steps, not in one commit.
- Never put sub-tasks of different parent tasks in one commit.
- A piece of code and its tests go in ONE commit, never two. Do not commit code first and its tests later.
- This applies from the map-views block on.
- Every commit must build and pass the default suite.

## Commit pace (from Blocks C to G on)
- A spec amendment goes in ONE commit for all three documents (requirements, design, tasks), not one commit per document.
- Task status files (the status marks in `tasks.md` and `tasks.meta.json`) are committed only at checkpoints, not after each task.
- Closely related sub-tasks of one task (the same parent task) may go in one commit. Sub-tasks of different parent tasks never do.
- Each commit is still one logical change that builds and passes the default suite. Code and its tests still go in one commit.
