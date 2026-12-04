# Drifting Tracks: Decision Brief (4 Dec 2026)

## One line
A daily Devvit game where players read animal tracks in the snow to work out who passed and in what order, then leave a trail of their own that drifts to other players the next day.

## Hackathon facts
Reddit Game of the Day Hackathon (Devpost). Deadline Tue 8 Dec 2026 6:00 pm PT = Wed 9 Dec 08:00 Dhaka. Internal submit target: Tue 8 Dec 18:00 Dhaka. Judging: Delightful UX, Polish, Reddit-y, Daily Content (equal weight). Needs: demo post on a public subreddit under 200 members (or the organizers' helper app), README, app listing link, optional video under 1 minute. Do not publish the app for review.

## Problem and player
People want a quick daily puzzle that feels fresh and that they can talk about in comments. Most Devvit dailies are one fixed mechanic with no way for players to add content.

## Solution
- Part A (works alone): a daily seeded scene of three trails. Name each animal and the order they passed. One scored attempt, server-side answer, streak, leaderboard.
- Part B (Reddit-y): players draw a trail from a fixed vocabulary (animal plus 3 to 5 points). A solver checks that the finished scene has exactly one answer. Accepted trails appear next day as the "visitor" scene. Readers vote clear or murky. Authors get a count of solvers.

## Prior art (searched 4 Dec 2026)
- On Devvit: no track-reading game found. Moth Monster, stacking, crowd-match, ghost racing, Daily Verdict and others were reviewed and dropped as crowded or weak.
- Off Devvit, the idea exists: itch.io "Footprints" (grid logic puzzle on snow) and PuzzleFleet "Wildlife Case Files" (15 fixed cases, identify trails and order them). Claim: novel on Devvit as far as searched, not novel as a concept.
- Our difference: daily seeded scenes without a fixed case list, overprint-based order reading, solver-guaranteed single answer, and player-made trails that drift to others.
- Solver-validated player-made levels are a known Devvit pattern (Ice Hop, Daily Nonogram), which supports feasibility.

## Judging fit (own estimate, unvalidated)
- Delightful UX: tap-only, no text entry, clear feedback. 3 to 4.
- Polish: canvas look is clean but not yet photoreal. 3 to 4 if time remains.
- Reddit-y: visitor trails, clear/murky votes, comments. 4 if Part B ships and is seen.
- Daily Content: new scene daily plus a visitor. 4 to 5.

## Weakness register
| Weakness | Status |
|---|---|
| Concept exists off Devvit | Disclosed. Differentiate on the community loop. |
| Cold start: no visitors on day one | Fixed in design: visitor tab explains and invites. For the demo, seed a visitor from a second account the day before judging. Residual: judges see few trails. |
| Cheating via client | Fixed: answer stays on the server; one attempt via atomic claim. Tested. |
| Unreadable or unfair player trails | Fixed: solver rejects any trail without exactly one answer. Tested over many seeds. |
| Moderation | Fixed: no free text, fixed vocabulary. |
| Track science | Rules checked against public sources (SOURCES.md). Simplified. Needs zoologist review by the user. |
| Journeys telemetry | Implemented from the official docs. Events are only recorded after Reddit approves the app map, so cannot be confirmed before launch. |
| Real device performance | Not tested on phones. Canvas is small; risk is low but unverified. |
| Runtime on Devvit | Server routes tested against an in-memory Redis stand-in, UI tested in a local harness. Not yet run inside Reddit. Needs `devvit login` and a playtest. |
| Visual realism | Version 1. Prints are drawn shapes with light edges. Could be improved with more time. |
| New account mod-queue risk | Possible. Post early and tell moderators. |

## Schedule
- Fri 4 Dec: research, engine, server, client, tests, video draft. Done.
- Sat 5 Dec: login, playtest in Reddit, fix runtime issues, create demo subreddit, first posts.
- Sun 6 Dec: polish prints and layout; second-account visitor trails; zoologist review of species.
- Mon 7 Dec: mobile device check, final video with real Reddit footage, README check.
- Tue 8 Dec: submit by 18:00 Dhaka. Buffer until 08:00 Wed.

## Cut list if time runs short
Leaderboard polish, author stats screen, streak display, deer/mouse extras. Never cut: server-side answer, solver, one attempt, README, demo post.

## Submission checklist
Public repo with licence; demo post URL; app listing link (unpublished); README; video under 1 minute with voiceover (draft made); Devpost text; screenshots.
