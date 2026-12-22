# JOBPOCALYPSE Development Workflow

Commit and push every project change to both the local repository and GitHub (`origin`).

1. Before starting, check the local branch and `origin` status. Preserve any uncommitted user work.
2. Scope each commit to a single clear change. Keep related code, tests, and documentation together and separate unrelated changes.
3. For game changes, run `npm run build` to update `index.html` and verify the build. For documentation-only changes, verify the updated text and links.
4. Before committing, review staged changes with `git diff --cached` and `git diff --cached --check`. Write short, English commit titles matching the repository convention, such as `fix(save): preserve health when resuming a wave`.
5. Push local commits to `main` on `origin`, then compare the local `HEAD` commit hash with `git ls-remote`.
6. Include test results and commit links in the final report. If pushing or verification fails, report the exact local commits and sync status.
