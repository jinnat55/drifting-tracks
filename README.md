# Drifting Tracks

A daily game for Reddit. Something crossed the snow last night. Read the prints, name each animal, and work out who passed first.

Then leave a trail of your own. Tomorrow another player finds it.

## How to play

1. Open today's post and tap **Read today's tracks**.
2. Tap a trail. Pick the animal that made it.
3. Mark the order the animals passed, oldest first. Where two trails cross, the newer animal trampled the older prints.
4. Lock in your reading. You get one scored attempt per day.
5. Open **Visitor** to read a trail made by another player, then tell them if it was *clear* or *murky*.
6. Open **Leave a trail**, tap 3 to 5 points, pick an animal, press **Check**. If the game can read it, press **Leave it**. It drifts to other players tomorrow.

## What to look for

- **Direction.** Rabbit and hare land their big hind feet *ahead* of the small front feet. A deer print points the way it went.
- **Claws.** Fox and dog leave claw marks. A cat's claws are pulled in, so none show.
- **Tidy line.** A fox steps in a neat, straight line.
- **Two toes.** A deer has two toes, like a split heart.
- **Missing tracks.** A small trail that stops suddenly, with soft wing marks beside it, was taken from above.
- **Time.** At a crossing, the animal that came later pressed over the older prints.

Real tracks vary with snow, speed and the animal, so this is a game and not a field guide.

## Why every day is fair

- Each day's scene is built from the date. Everyone sees the same one.
- The game only publishes a scene when exactly **one** order of events fits the prints. A solver checks this for every scene, including the ones players make.
- The answer never leaves the server until you have played.
- Trails use a fixed set of animals and points, with no free text, so there is nothing to moderate.

## What is new each day

- A new daily scene at 00:00 UTC.
- A visitor trail made by a player the day before.
- A streak and a daily leaderboard.

## For judges

- Play the demo post. No sign-up or sharing is needed to play.
- Scores are only shared if you choose to, as a reply to the post's comment.
- No outside links, no AI-generated content, no data fetched from other sites.

## Run it

```bash
npm install
npm run login      # Reddit developer login
npm run dev        # playtest in a test subreddit
npm run test:unit  # engine and server tests
```

Built with Devvit Web, React, Hono and Devvit Redis.

## Credits

Track facts were checked against public field-guide style sources (see `SOURCES.md`). Original artwork drawn in code.


## Details that make it feel alive

- **Replay the night:** after you lock in, the animals walk their trails again in the true order, so you can see which prints were trampled by whom.
- **Sound and vibration:** soft snow crunches and a short jingle, all synthesized in the browser. A Sound on/off button sits at the top.
- **First-visit guide:** a three-card how-to for new players.
- **Reddit layer:** streak flair (Tracker, Ranger, Warden), snoovatars on the leaderboard, and a per-trail "how many readers named it wrong" panel to spark discussion. Flair needs the app to have flair permission in the subreddit; if it does not, the game carries on without it.
