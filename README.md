# Study Together — r/studytgt

A cosy 3D study room that runs inside a Reddit post. Pick a character, take a
seat, run your pomodoro, earn a coin for every focused minute, and spend the
coins on hats and scarves. A new room is posted every day. When you go on a
break you can get up and talk to the other people on break — and only to them.

Built on **Devvit Web** (Three.js client + Hono server + Redis + Realtime) for
Reddit's Game of the Day hackathon.

---

## Deploying it (the parts that need your Reddit account)

Everything is built and tested, but registering the app and installing it on a
subreddit has to be done from your own account in a browser.

```bash
cd "c:\study space\studytgt"

# 1. One-time: register the app. Opens a browser; name the app "studytgt".
#    When it returns, it uploads the build automatically.
npx devvit upload

# 2. Install it on your subreddit. Installing fires the onAppInstall
#    trigger, which posts today's room for you.
npx devvit install r/studytgt
```

That's it — the post will be in r/studytgt.

If the app name `studytgt` is already taken, pick another in the browser and
make sure the `name` field in `devvit.json` matches it before re-running
`npx devvit upload`.

**Do not run `devvit publish`.** The hackathon rules say not to submit the app
for publishing. Upload + install is what the demo link needs.

### While you are working on it

```bash
npx devvit playtest r/studytgt   # live reload + streaming logs
npm run check                    # type-check, tests, build: run this before uploading
npm run type-check               # tsc across client, server and shared
npm test                         # controls regression test (see below)
npm run build                    # vite build into dist/
```

`playtest` streams the server's `console.error` output, which is where to look
if something fails for a real user rather than in the smoke harness.

`npm test` is two files. `move.test.mjs` is the controls regression below.
`rooms.test.mjs` builds **both rooms for real** — no renderer, just the
geometry — and then checks what a screenshot cannot: that every seat exists,
that its standing spot is clear of every collider and within reach of the
chair, and that a flood fill from the spawn can actually walk to all of them.
It also checks the park specifically: the pond is not walkable and its deck
is, the cross paths and the ring round the oak are clear end to end, the
fence holds everywhere but the gate, the four times of day are four different
times, and the lanterns are dark by day and lit at night. It runs off the
JavaScript `tsc --build` emits, so `npm run type-check` comes first — which is
what `npm test` and `npm run check` both do.

### Posting a new room by hand

Two moderator menu items on the subreddit:

- **"Study Together: open today's room"** creates one room post immediately,
  whichever room the day's rotation lands on. The scheduler also posts one
  every day at 00:05 UTC.
- **"Study Together: open Willow & Lantern Park"** posts the park as four
  rooms in one go — morning, afternoon, golden hour and night. Each is its
  own post with its own seats, leaderboard and chat.
- **"Study Together: open Buttercup Bakery"** posts the bakery as five rooms:
  morning, afternoon, a rainy afternoon, evening and after closing.

Posts made by name do not consume the daily slot, so the daily room still
appears as usual the next morning.

---

## How it fits together

```
src/shared/    types, seat layout, room themes, shop catalogue
               (the server validates against the same data the client draws)
src/client/    splash.ts  inline card shown in the feed (no Three.js)
               splashscene.ts the live room behind that card (same room as the game)
               photo.ts   the card for a shared photo post
               game.ts    engine: camera, movement, HUD, networking
               scene.ts   the library: procedural pixel textures + furniture
               park.ts    Willow & Lantern Park
               bakery.ts  Buttercup Bakery
               world.ts   which builder a theme's room comes from
               studio.ts  the photo studio: frames, stickers, captions
               avatar3d.ts characters and accessories
               mats.ts    the shading model, in one place
               move.ts    camera yaw -> world directions (tested)
               preview.ts the turntable in the character creator
               audio.ts   music and sound, all synthesised
               residents.ts the staff and locals who live in the room
               pomodoro.ts timer state machine
               timerwin.ts dragging, resizing and rolling up the timer
               ui.ts      seat list, shop, leaderboard, character creator
src/server/    index.ts   Hono app
               routes/    api (gameplay), menu, scheduler, triggers
               core/      profile, room state, economy, moderation, NPCs
```

### The feed card

The splash is the actual room, full-bleed behind a dark wash, with the Study
TGT logo over it as the title and the day's room named underneath.

The hierarchy, loudest first: the logo (what this is), the room name (what is
different about today), the blurb, the button, then the live counts. The room
name carries a hard dark outline rather than a soft shadow, because over a lit
3D room a drop shadow alone leaves the light edges of letters unreadable. The
wash behind it is a full-width band rather than a pool sized to the text,
which clipped to a visible rectangle at its edges.

`logo.png` is the supplied artwork cropped to its alpha, scaled to 900px and
quantised to 192 colours, which took it from 1MB to 43KB with no visible loss.
It is rendered with normal smoothing, not `image-rendering: pixelated`:
nearest-neighbour is for scaling pixel art up, and this is a downscale, where
it just chews the small lettering on the banner. Not a drawing of it: `splashscene.ts` calls the
same `buildRoom()` and `buildAvatar()` the game does, puts four regulars in
their seats and one on a break doing a lap of the rug, and drifts the camera
slowly across the floor. Change a theme or a piece of furniture and the card
changes with it, because there is only one room.

An earlier version hand-drew an approximation of the room in a 2D canvas to
keep the card tiny. It was a lie about what the game looks like, and at card
size the pixel grain turned it to mush, so it is gone.

Two differences from the in-game render, both deliberate: it is smooth rather
than pixelated, because the chunky grain does not survive being shrunk to a
feed card; and it runs at about 30fps, pauses via `IntersectionObserver` when
the card scrolls off screen, and pauses again when the tab is hidden, so a
feed full of these does not cost anybody their battery.

Three.js is a shared chunk across both entry points, so the browser fetches
it once and the game reuses it from cache.

### What is in the rooms

There are three of them, and a theme says which one it is set in.

**The library**, indoors: twenty-three seats — reading desks along the left
wall, the long shared table, a window bench, an armchair, floor cushions,
stools at the round table, three at the coffee bar, two at the craft table
and a two-seat reading sofa.

**Willow & Lantern Park**, outdoors: twenty-four, across five zones. Six at
the communal tables under the wisteria pergola, four at individual desks on
the pond deck, four at the cafe's two round tables, six on cushions on the
picnic blankets, and four on the benches round the central oak.

**Buttercup Bakery**, indoors: eighteen, across five seating zones. Four
stools at the window bar, four at the two-tops down the west wall, six at the
communal table in the middle, two at the screened desks in the quiet nook,
and two on the lounge bench by the books.

**The two indoor rooms are smaller than their specs say.** Not in the
furniture — the chairs, tables and counters are drawn at the avatar's scale
and have not changed — but in the air between it. A measured plan at a metre
a unit gives a chair a metre of floor from its own table, two and a half
metres between neighbouring bar stools, and four metres between the counter
and the nearest table. Walked, each room was a hall with some furniture in
it, and the people in it were never near anybody.

So both were re-spaced by hand: same pieces, same sizes, same zones, same
order, with the air taken out from between them. The library went from
30 x 24 to 21 x 16.4 and its ceiling from 7 to 5; the bakery from 26.4 x 19.5
to 20 x 15.4 and its ceiling from 4.6 to 3.8. **The park was tried the same
way and put back**: pulling its four zones in toward the oak cost it the
thing an outdoor room is for, and a 24 x 20 garden read as a courtyard. It
stands at its measured site plan, 32 x 26.

The test is what made the indoor re-spacing safe to do: every new gap had to
pass the same flood fill the rooms always had to pass, which is how a
sealed-in pair of window chairs and a lounge corridor five centimetres too
narrow were both found.

The one number that would not come down is the clearance the walk test uses:
0.46 of a unit, plus a sampling grid of 0.25. Under about 1.3 units a gap is
a wall as far as that test is concerned, so a sofa 45 centimetres from its
coffee table — cosy, and right in a real room — is a seat nobody can reach
here. Cosy, in this game, bottoms out at about 1.35.

Adding a seat is an entry in that room's list in `LAYOUTS` plus the furniture
to sit on. The server validates against the same list the client draws from,
and against the room the *post* is in, so a park post cannot hand out a
library chair.

### The menu

Six buttons across the top corner were eating the view, so they live behind a
hamburger now: view, seats, shop, character, board, then music, sound and
pixel size. `M` opens it, `Escape` closes it along with everything else.

### The daily room

`THEMES` in `src/shared/rooms.ts` is a list of room designs — the old library,
a rainy reading room, a cafe, midnight shelves, a greenhouse, a snowed-in
cabin, a study hall at dusk, and the four park rooms. The day number picks
one, so **adding a new daily room is adding an entry to that array**, not
writing new code. The theme id travels in the post's `postData`, so the client
starts drawing the right room before `/api/init` returns.

A theme carries two things beyond its palette: a **layout**, which is the
room's geometry, seat list, spawn and walls, and a **light preset**, which is
the time of day. `buildWorld()` in `world.ts` picks the builder from the
layout; `applyLight()` in `game.ts` puts the preset on the scene. The library
themes all share one layout and the lighting the room always had, so none of
them changed when the park arrived.

### Willow & Lantern Park

The outdoor room, built from the environment design bible to its measured
site plan: 32 x 26 units, X east and Z south, the oak at the origin, five
zones at (-9,-7), (9,-7), (-9,7), (9,7) and (0,0). The seat registry — ids,
positions, facings — is the bible's, verbatim, in `PARK_SEATS`.

The heights are not. The bible's 0.48 chair is a person's chair, and it says
in two places to calibrate to the existing avatar, which sits on furniture
built at this game's scale. So the plan is the bible's and the vertical scale
is the library's, and the animals sit on the park's chairs the same way they
sit on the library's.

It ships as **four posts, one per time of day**. Same geometry, same 24
seats, four lighting presets from the bible's lighting page: morning, bright
afternoon, golden hour with the lanterns coming up, and night with the sun
off, the lanterns at full and fireflies instead of pollen. The sky is a
gradient dome that takes its three stops from the theme, with stars drawn
into it after dark.

The pond is a raised basin, not a hole. Water set below an unbroken ground
plane is water you cannot see, which is exactly how it shipped the first
time: a kerb loop, a bed inside it and the water surface at 0.2 above the
lawn is what makes it read as a pond from across the park. Puddle is a duck
built by hand rather than one of the four species in a duck's colours, which
came out as a rabbit with a beak.

Nothing in the park is placed by eye. `npm run test` builds all three rooms
headlessly and flood-fills every seat back to the spawn across the real
collider set, checks that no resident's post or walking route is inside a
drawn mesh, that the water cannot be walked into, that the bakery's aisles
and its staff-only kitchen are what they claim to be, and that the lantern
count stays inside its budget, that the rain actually moves and wraps, and
that no lamp's colour is too dark to light anything: 1,858 checks. A further 52 drive the photo
studio against a recording canvas — every frame, every sticker, the caption
and the share — because a drawing call that does not exist throws inside a
click handler and the screen just sits there. Lamp posts standing in the
middle of a path, planters sealing off the cafe courtyard and a barista
inside a solid kiosk were all found that way rather than by looking.

Concept art is not geometry, which the bible is explicit about: there is no
bridge, no gazebo, no greenhouse and no signage in the park, and the painted
reference was used only for mood, colour and props.

### Buttercup Bakery

The third room, and indoors again. Built from its environment specification:
a 24 x 18 tile plan, nine lettered zones, eighteen seats, and a palette of
twelve colours. It was built in tiles first, at 1.15 units a tile, which put
the room at 27.6 x 20.7 — and eighteen seats in five hundred and seventy
square metres is the hall described above. The tile grid is gone from the
code now: a seat is a position, the room is 20 x 15.4, and the zones, counts
and facings are still the spec's. The kitchen is the exception and is still
drawn against the tile plan's north-west corner, as a group translated into
place: nothing in it is ever sat on, so it moves as one rigid piece.

The zones are the spec's. Kitchen and prep in the north-west, the display
counter and till across the middle of the north wall, a self-serve pickup
island, the window study bar under the north glass (four stools, the best
seats in the room), two-tops down the west wall, the communal table in the
middle, a screened quiet nook on the east wall, and the books and the lounge
bench in the south-west corner. You come in through the south wall, on the
spec's entry tile.

The kitchen is staff only, and it is the geometry that says so rather than a
sign: the pass counter, the half door and the glass screen beside the till
seal the serving side off, and the test flood-fills from the door to prove a
player cannot walk through the prep table or round the back of the ovens.

One thing is half a tile off the spec. The pickup island, where the plan puts
it, leaves half a metre between itself and the staff screen — and that gap is
the only route to the window bar, so it moved east until two people could
pass. The spec asks for aisles of two tiles; a pinch point that narrow is the
kind of thing you only find by walking it, or by testing it.

Its colours are editable in the room. **Colours** in the menu — bakery posts
only — lists all twenty-nine colours the room is drawn with: the spec's twelve,
the two outline inks, three kitchen metals, six for the lamps and the oven, and
the chalk, flour, leaves and motes. Each has a swatch and a hex box; changing
one writes into the live palette and rebuilds the room around you, keeping your
position and your seat. Picks are kept in `localStorage`, so a reload does not
lose an afternoon of fiddling, and **Copy palette** prints the set as the
`BAKERY_DEFAULTS` block it would be pasted back into. That is the loop it is
for: choose colours by eye, in the room, on the device, under each of the five
lights — then make them permanent in `shared/rooms.ts`.

Nothing else reads the palette, which the test checks: recolouring has to reach
a material and must not move a collider.

The palette it ships with was picked that way: pink walls, white tiles over
grey grout, green woodwork, a deep red oven. One palette for all five hours —
only the light changes, which is the point of having five of them.

Six of the twenty-nine colours are not surfaces but light, and a light's
colour multiplies its intensity, so a lamp painted a dark brown is not a dark
lamp, it is a dim one. Those six keep the hue and the saturation they were
given and have their brightness lifted to where a lamp can still light a
room. Surfaces are left exactly as picked. The test asserts the floor: no
light in the bakery, under any palette, is darker than 0.67.

The rain falls. Each window, and the glass in the door, carries two sheets of
streaks on transparent planes — a fast near one and a slow far one, drifting
sideways out of phase — scrolled by the room's `tick`, which the rainy hour is
the only room to have. Two speeds is what makes it read as depth rather than
as a moving texture, and it costs two triangles a pane. Outside the glass the
backdrop goes to a wet haze instead of drawing its own static rain, so the
only rain you see is the rain that moves. The sound bed shifts with it: a
brighter wind, and a drip off the awning every few seconds.

It ships as **five posts**, one per hour on the spec's lighting page:
morning, afternoon, a grey rainy afternoon with every lamp on at three
o'clock, evening, and after closing. Unlike the park, the lamps never go
fully off — it is a shop, not a lawn, and the light over the counter does not
switch off at noon.

### Photos

A camera button at the bottom of the screen. It takes the frame the game just
drew, and opens a studio: a square crop, five frames (none, cream, polaroid,
lace, bunting), ten stickers you tap onto the picture and drag around, a size
slider, and a caption. Then **Save** puts it on your device and **Post it**
puts it in the subreddit.

Two details worth knowing:

The capture happens inside the frame loop, not in the button handler. A WebGL
canvas is allowed to throw its back buffer away the moment the frame is
composited, so reading it from a click handler gives you a blank picture. The
button leaves a note; the loop hides the pink seat markers, renders once more
and reads the canvas in the same task that drew it. The markers come off
because they are instructions, and a photo with them in reads as a screenshot
of a game rather than a picture of a place.

The photo cannot ride in the post. `postData` is two kilobytes and Reddit's
media upload wants a URL it can fetch, which an app server is not. So the
image is kept in Redis under an id, the post carries the id, the caption and
the author, and a third post entrypoint — `photo.html` — reads the image back
out and shows it in the feed with a **Take a seat** button under it. It is
posted as you, on your account, with the app as a fallback if posting on
somebody else's behalf is refused. Captions go through the same cleaning the
chat does, and there is a rate limit: one photo a minute and a half, eight a
day.

### How it looks

Everything is modelled and textured as pixel art, and rendered at the size
of the screen. Antialiasing is off on purpose: smoothed edges fight the pixel
grid.

There used to be a **Pixels** button offering a half and a third of the
window's resolution, and in the park those turned out to be a bug rather
than a setting: at three screen pixels to one rendered pixel the detail was
landing on half a pixel each and mushing together — outlines broke into dots,
a chair leg and the grass behind it became one smear. The coarse tiers are
gone and the setting with them. If a device cannot keep up, shadows are the
lever to pull, not resolution.

Each room names its own art direction in one field, `look`. The library is
`'pixel'`: shaded surfaces, procedural pixel textures, no outlines — what the
game has always looked like. The park is `'storybook'`, which is the cosier,
illustrated look: flat bands of colour inside a dark line.

`look` is the only thing that changes between them, so the whole art
direction of a room is one field to flip. `mats.ts` owns what it means —
`setShading`, called from `buildWorld` before anything is built, swaps every
material in the room between `MeshStandardMaterial` and `MeshToonMaterial`
with a four-step gradient map. Nothing else in the room code knows which it
is drawing.

The outlines are inverted hulls: a copy of each shape, grown 1.2cm, drawn
inside-out, so the only part you see is the rim sticking out past the real
shape. Doing that per object would be a thousand extra draw calls, so
`buildOutlines` merges the whole park's hulls into one mesh. The animals get
theirs per part, because they move, and only on the parts that make the
silhouette — the torso, the head, the legs.

They are **thin and dark** — half the weight of the first pass, which turned
the park into a tangle of edges, but in ink rather than the washed-out grey
that replaced it. Only objects over half a unit get one; nothing scattered on
the ground does, except the kerb, whose job is to draw the edge of the path.

Every outline material carries a `polygonOffset`, and without it the whole
technique does not survive the pixel grid. A hull a centimetre outside its
shape is less than one rendered pixel at any distance, so the two surfaces
resolve to the same depth and the edge comes out as a dotted, crawling line.
The offset pushes the hull away from the camera in depth without moving it in
space, so the real surface wins wherever they overlap and what is left is the
clean rim.

The park's small detail — grass tufts, kerb stones down both sides of every
path, blossom on the lawn, toadstools and pebbles under the perimeter trees —
is hundreds of pieces, each merged by `scatter` into one mesh per set. The
park is about 1,200 meshes and 32,000 triangles either way, so the detail is
close to free. It is deliberately sparse: at twice this density the lawn read
as speckle rather than grass, which is worse than a plain green floor.

Night is lit to be legible rather than literal. The preset started at a key
of 0.38 over an ambient of 0.22, which with flat banded colour dropped the
whole park into its single darkest band — you could see the lanterns and
nothing else. The sky and the colour temperature carry the time of day; the
levels are set so you can read the ground you are walking on. The toon ramp's
darkest step was lifted for the same reason.

Swapping rooms at runtime frees the old one: `disposeRoom` and
`disposeAvatar` release the per-room canvas textures, the materials holding
them and the merged geometry. The shared unit box and the cached one-colour
materials survive, because they belong to every room.

Either way the room is lit the same: one key light, a hemisphere fill and a
cool bounce from the opposite corner, through ACES filmic tone mapping.

**There are no cast shadows.** There were, from a 2048px map stretched over
a 32-unit park — about sixty pixels to the unit, which is fine for the shape
of a table and far too coarse for a blocky animal lit at a shallow angle.
What it drew was acne: a spiky stipple crawling over fur and tree trunks that
read as damage rather than shade. Raising the bias trades that for shadows
detached from their objects, and a bigger map costs more than the whole rest
of the frame on a phone. The flat banded shading carries the form on its own.
Every mesh still sets `castShadow` and `receiveShadow`, which costs nothing
while the map is off, so turning it back on is one line in `game.ts`.

Every texture is drawn procedurally into a canvas at load: floorboards with
grain and knots, woven carpet pile, plaster tooth, book spines with gold
banding, and a two-layer skyline with lit windows behind the glass. They are
magnified with `NearestFilter` to stay crisp and square, and minified through
mipmaps plus anisotropy, which is what stops the distant floor shimmering.

### The study buddies

Four-legged, not upright. The proportions, the seated pose and the gait come
from the original Whisker Library build, scaled to this room's furniture.

Walking is a diagonal trot: front-left swings with back-right, front-right
with back-left, all four legs moving, with the body bobbing twice per stride.
Sitting drops the body from 0.74 to 0.24, tips the chest up, folds the back
legs so the haunches rest on the seat and swings the front paws forward onto
the desk. While the clock is running they hold an **open book** —
held in the paws rather than resting on the furniture, because half the
seats in the park are benches and cushions with no desk in front of them.
The front paws come up and splay out to its side edges, which is the
difference between an animal reading and an animal with a book floating in
front of it, and it fades in as they settle so it is never seen in front of
a walking animal.

Getting the angle right took a second pass. The book hangs off the body, and
the seated pose tips the body back 41°, so the book inherited that tip and
stood up on its edge — a pale slab in front of the chest that read as a
bug rather than a book. Its rotation is now worked out against the body's
each frame, so it lies at a comfortable angle to the face however far the
chest is tipped, and its covers are a colour of their own because an accent-
coloured book on a white rabbit was a white book against a white chest. The rig's origin is the ground it stands on, so for a seated animal
that is the seat surface itself, and `SEAT_HEIGHT` in `scene.ts` is measured
off the furniture rather than guessed. Those two things together are what keep
the shins from passing through the chair.

### Sound

Everything you hear is generated at runtime. No audio files ship with the app
and nothing is streamed: a real lofi playlist would mean licensing somebody's
music, and streaming one would mean calling a domain Devvit will not allow.

So `audio.ts` builds it: eight bars at 72bpm round the back of a ii-V-I in
F — Dm9, G13, Cmaj9, A7#5, Dm9, Gm9, C13, Fmaj9 — scheduled a couple of bars
ahead on a timer so it never drifts, and ducked while somebody is mid focus
round.

The chords are **rootless voicings** played by a synthesised Rhodes: a sine
with its octave and a touch of third harmonic over it, a fast attack and a
long soft tail, through a lowpass that closes as the note decays. They land
just *after* the beat, once near the top of the bar and once on the and of
three, because a chord straight on the beat sounds like a backing track and
a chord slightly late sounds played. The bass takes the root the chords
leave out, walking root to fifth to a passing note that lifts into the next
bar; the kit is brushes rather than a snare, with swung hats and a rim shot
every fourth bar. Every few bars a couple of notes drift over the top from
an F pentatonic, never the same two — a melody that repeated every loop
would be the thing you noticed instead of your work. Vinyl crackle runs
underneath throughout.

The effects are oscillators and filtered noise: footsteps that follow the
gait and alternate feet, a cloth-and-creak for sitting, a rasp that brightens
as a page flicks over, the gurgle, steam and knock of a coffee machine, and a
murmur of other people talking — two formants per voice, so it reads as
speech without ever resolving into words, and somebody laughs about one time
in five. Outdoors they are mixed by how far you are standing from the zone
making them. Both music and effects have their own toggle in the menu, and
the choice is remembered.

Browsers will not start audio without a gesture, so none of it exists until
your first click or keypress.

### The people who live here

Four residents indoors and nine in the park, built by `residents.ts`. They are not players and not server
presence — they are part of the room, like the furniture. Tilly runs the
reception desk, Moss works the coffee counter, Juni is at the craft table,
and Pip is on a break walking a loop that was picked to miss every piece of
furniture.

The park's nine are the bible's cast, with its colours and its posts: Maple
under the pergola, Mocha behind the cafe counter, Mochi reading by the pond,
Sprout watering the meadow's edge, Tofu asleep on a mat beside the blankets,
Oliver writing by the oak, Puddle swimming a loop of the pond, Chestnut
trotting the path margins and Luna by the noticeboard. They use this game's
four species rather than new rigs, which is what the bible asks for, and not
one of them stands on a real seat: all 24 are always the players'.

Walking is a loop of waypoints, and they used to **teleport** at every
corner: reaching the end of a leg advanced the leg counter but then placed
them with the old leg's endpoints at t=0, which is where that leg started.
So they walked a leg, snapped back to its beginning and walked it again. The
duck's twelve-point pond loop hit it constantly, which is what the stutter
on the water was. Now the overshoot carries into the next leg with the next
leg's endpoints, and they stop at a corner about one time in six rather than
one in two — stopping that often reads as a fault, not a mood.

Mocha stands on a duckboard. The cafe counter top is at 1.26 and a standing
animal is about 1.0, so on the floor behind it she was simply not there.

**All of them can be talked to**, and so can the study buddies the server
seats around the room: walk up, press `F`, and they say something. Tilly's
lines in particular explain how the place works, so there is something to
test and something to learn even when the room is otherwise empty. None of it
touches the server.

### The timer runs on the clock, not on frames

The pomodoro is a deadline — `endAt` in wall-clock time — and the frame only
reads it. It used to be advanced by the render loop's frame delta, and a
browser does not run the render loop of a tab you are not looking at: come
back after five minutes and the clock had not moved, while the delta is also
clamped at 80ms so the gap could never be caught up afterwards either. The
number on the face disagreed with the wall clock and with the server. Now a
gap of any length lands where it should, and one long enough to cross several
phases is walked through one phase at a time, up to a limit — somebody
returning after two hours gets a fresh round rather than six chimes.

Coins are unaffected either way: they are paid against server-side heartbeats
that only a running tab sends.

### The timer is a window

Drag it by the grip in its title bar, make it smaller or bigger with
`-` / `+`, roll it up into just its title bar with `_`, and click the clock
face to retype how long this round should be. Where you left it, what size it
was and whether it was rolled up all survive a reload.

### Controls

`move.ts` owns the one piece of trigonometry that turns the camera's yaw into
world directions, and both the camera placement and the WASD handling call
into it. They used to work it out separately and disagree about a sign, which
made A and D push you diagonally instead of straight across the screen.
`npm test` checks, at 48 camera angles, that W goes where the camera is
looking and that D has no forward component at all.

The camera arm **shortens** instead of being clamped. It used to be pushed
back inside the room on x and z separately, which near a wall or a corner slid
it sideways and swung the view around while you were walking straight — the
camera felt like it had a mind of its own outdoors, where the park's fences
and trees are much closer to the player than the library's walls ever were.
Now, when the spot the camera wants is inside something, it is walked in
along the arm towards the player's head until it is clear. The view direction
never changes; only the distance does.

That distance is **asymmetric in time**: it closes the instant something gets
in the way, and opens again over about a second and a half. Doing both at
full speed is what made the view pump in and out while walking, because the
park is full of small obstacles and the arm snapped back to full length the
moment each one passed. Posts thinner than the camera's own margin — lamp
posts, fence posts, saplings — are ignored outright: one crossing the view
for a moment is better than a lurch.

**Indoors the camera goes through the walls, and the wall gets out of the
way.** The arm shortening is right for a tree or a counter, and wrong for the
room's own shell: in a 21 x 16 library, standing anywhere near a wall folded
the camera up against it and left you looking at the back of your own head.
The shell — four walls and the roof, each as one panel with its skirting,
windows and pictures — is exempt from the arm test, and whichever panel the
line from the lens to the player passes through fades out while it does.
Panels, not meshes: fading a wall and leaving its picture hanging in the air
is worse than not fading it. Out fast, back slowly, for the same reason the
arm opens slowly. The roof is a panel like the others, which is what lets the
camera lift over the player's head and look straight down into the room. The
park has no shell, so outdoors nothing fades and the boundary still holds.

Every key is listed in the app: **Controls** under the hamburger opens a
drawer with one row per binding, rather than the run-on paragraph it used to
be.

Collision **resolves** rather than refuses. An earlier version tested the
destination and simply rejected a move that landed inside something; once you
were already inside a collider every direction was rejected and you were stuck
there permanently, which standing up from a seat reliably caused. Now the
player moves freely and is pushed back out to the nearest surface, which
cannot trap anyone and slides along walls for free.

Each seat also owns a **standing spot**, a step behind the chair, searched at
build time until it is clear of every collider: you walk onto it, press `E`,
and standing up puts you back on it facing away from the desk.

The pink marker used to sit on that spot, which is defensible — it is where
you walk to — but it is not what anyone reads it as. A glowing square a metre
to the left of a chair does not say "this chair is free". It is on the
cushion now, pink in both rooms, with a small beacon turning above it,
because a flat pad lying on a seat is edge-on from standing height and might
as well not be there. A taken seat hides its marker rather than greying it.

### The plan in the corner

`minimap.ts` draws a north-up plan of the room, because the one thing a
prettier park does not fix is that a chase camera two metres off the grass
shows you a hedge and a lamp post, and no amount of detail on the hedge tells
you which corner it is.

It is drawn from the room's own collider set rather than a picture of each
room, so it cannot drift out of date and the library gets one for free: every
solid over knee height becomes a block, every seat a pink dot, and the
layout's `places` put names on the five zones. The walls and furniture are
rendered once into an offscreen canvas and blitted each frame; only the arrow
is redrawn. One scale for both axes, so the oak's ring is a circle and not an
oval.

North stays up — a map that turns with you is one you have to read twice.
It is **off by default** and `N` or the menu brings it up; that choice is
remembered. `npm test` projects
both rooms into the map and fails if any block, label or the arrow lands
outside the frame.

### Coins are decided by the server

The client never says how many coins it earned. While you are seated with the
focus clock running, it sends a heartbeat every 20 seconds. The server checks
how long it has been since it last paid that user — globally, not per post, so
a second tab earns nothing — and pays at most 2 minutes per heartbeat, with a
300 minute daily cap. Standing up or going on break resets the clock.

### Chat

Chat text never crosses the realtime channel. Sending a bubble pushes a
*contentless* nudge on the chat channel and clients fetch the text from
`/api/chat/recent`, so the channel itself carries nothing worth intercepting.

It used to be **break-only**, enforced on the server and not merely hidden in
the client, on the theory that talk during a focus round is what breaks
focus. In a room that is usually one or two people it mostly meant you could
not talk to anybody at all, so the gate is gone: press `Enter` and say
something to whoever is in the room. The rate limit and the filtering below
are the parts that actually needed to be on the server.

Bubbles are trimmed, stripped of control and zero-width characters, have
links removed, run past a slur blocklist, and are rate limited to six per
thirty seconds.

### Redis layout

| Key | Type | Holds |
| --- | --- | --- |
| `u:{name}` | hash | avatar, coins, lifetime minutes, streak, last day |
| `u:{name}:d:{day}` | number | minutes credited today (expires) |
| `u:{name}:lc` | number | when this user was last paid |
| `r:{postId}:s` | hash | seat id → username |
| `r:{postId}:p` | hash | username → presence (expires after 75s) |
| `r:{postId}:f` | number | total focus minutes in this room |
| `r:{postId}:lb` | zset | per-user minutes, for the room board |
| `r:{postId}:c` | zset | recent chat bubbles, 3 minute window |
| `ph:{id}` | hash | a shared photo: the image, caption, author, room |
| `u:{name}:ph` | number | the 90-second gate on posting photos |
| `u:{name}:ph:{day}` | number | photos posted today, capped at eight |

Seats are claimed with `watch`/`multi`, so two people pressing **E** on the
same cushion cannot both get it.

---

## Playing it

| | |
| --- | --- |
| Move | `W` `A` `S` `D`, `Shift` to run, or click/tap the floor |
| Sit / stand | `E`, click a pink seat marker, or use **Seats**. Seated, clicking the ground gets you up and walks you there |
| On a phone | Every prompt says **Tap** instead of naming a key, and the welcome panel is rewritten to match |
| Views | `V` switches 1st / 3rd person; drag to look, wheel to zoom |
| Timer | `T` or **Start**. Only runs while you are seated |
| Talk | `Enter` to talk to the room; `F` next to anyone — staff, locals, or the study buddies |
| Menu | `M`, or the handle in the top corner |
| Photo | The camera at the bottom. Frame it, sticker it, caption it, then save or post it |
| Colours | In the bakery, **Colours** in the menu recolours the room live |
| Timer window | Drag the grip to move · `-`/`+` resize · `_` roll up · click the clock to retype it |
| Talk | `Enter` while on a break |

Standing up during focus pauses the timer. During a break it keeps running so
you can wander.

## Known limits

- Players on a break are not position-synced. They gather on the lounge rug
  rather than each being tracked frame by frame, which keeps realtime traffic
  to one small message per state change.
- Three ambient "study buddies" occupy seats so a brand new room is not empty.
  They never chat, their nameplates are italic and greyed, and they give up a
  seat the moment a real person takes it.
- Coins and characters are per subreddit, because each Devvit installation has
  its own Redis.
- Tested in desktop Chrome, including a headless harness that drives the real
  build with WebGL and fails on any console error. It has not been played on a
  phone yet — that is the first thing to check with `devvit playtest`. If it
  struggles there, the lighting is the first lever to pull.
- The room is always rendered at the screen's own resolution, and standard
  materials cost more than the flat shading this started with. Shadow mapping
  is already off, so if a low-end phone chugs the next lever is the lantern
  point lights in `park.ts` (`MAX_LIGHTS`).
- The park's illustrated look — toon shading and outlines — is one field:
  `look` on its themes in `shared/rooms.ts`. Set the four park themes back to
  `'pixel'` and it renders exactly like the library, outlines and all gone,
  with about a third fewer triangles. It is the first thing to try if the park
  specifically is slow, and the thing to flip if the style is not wanted.
