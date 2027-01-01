# Showroom (D1047)

Written 18 December 2026. The working plan for the Showroom: a store's products hung as works in a 3D gallery room on its own pages, each
with a wall label that sells it. The owner's words: "display a store's products (think an artist's paintings) in a 3d interactive gallery
setting", and, after five rounds on a prototype (rooms, a passage, lamps with dimmers and colours, walls, ceiling and floor with their own
colour, shine and grain, mirrors): "start phase 1 in the store's code". Flat works first; objects on plinths, AR and room styles sold as
designs come later.

## 1. What Homer sees

- **The owner.** *Showroom* among the builder's components. Adding one hangs the store's products at once: nothing has to be chosen.
  The settings ask three things: which works hang (categories and tags, none for all of them), one of three rooms (*Gallery*, *Evening*,
  *Dark*) and the heading and words on the page. The canvas shows a still picture of the room as chosen, with the store's own works.
- **A work's own size** (D1050) is its product's: width and height typed in centimetres in the product editor, under the variant's
  details, and whether it comes framed. The work then hangs at its real size and its label says so; one said to come without a frame
  hangs without one.
- **A work that is sold** (D1052) keeps hanging, with a red sticker: *Sold* in each visitor's language, or the owner's own words
  ("Acquired"), typed under *Selling*, where the sticker can also be switched off. How many there are of a work is its product's
  stock: 1 for a one-off.
- **Dates the works can be bought between** (D1053): *From* and *Until* under *Selling*, typed on the store's own clock, for a
  showroom of chosen categories or tags. The room stays open to look at. Outside the dates the door, each label and the work's own
  page say when in place of the button, and the cart and checkout refuse the work wherever it is found.
- **Lisa's depth**, under *Customise*: the order and how many works, when a second room opens and what the passage to it is lined with
  (piano black, oak slats, or painted like the walls: then the rooms' own plaster goes on through it, with no lamp in it), how large a work hangs, the light, the
  walls, the ceiling and the floor (material, own colour, shine and grain; a mirror its tint), the frames and what a work is seen
  through, each lamp's dimmer and colour, the glow, the camera's lens, and *Back to the room as it comes*. *Frames* has *None: a
  stretched canvas* (D1074) for paintings: every work hangs as a canvas on its stretcher, with no frame and no glass. *A canvas's
  sides show* (D1076) the picture carried round them, white or black, for every work that hangs without a frame.
  *As it suits each work* (D1080) gives each work a frame of its own: a painting before 1900 a gilded or dark moulding, one before 1945 a
  flat one in pale gold, walnut or oak, a new one a floating frame or none, a sheet of paper a narrow one behind glass. It goes by what the
  product says and by the size, has three kinds of frame at most, and never two alike side by side but in a set. The ordinary look shows it
  at once; a photoreal room is traced once more after the save, and has its old light back at once if the owner goes back to one frame.
- **Windows and a garden** (D1069), under *Windows and garden* in *Customise*: the first room's right-hand wall as a window from
  floor to ceiling, a corner window by the door on the left and one on the right, each switched on by itself. Outside is a living
  garden in the season the owner picks; the window wall can have vertical blinds, turned by a slider, and the corner windows blinds of their own (D1072). The roof's glass is clear, or
  tinted, in large panes or in narrow ones between rafters (*Roof window*, D1080: taken for a photograph about 5 points of 100 more often by day, 85 of 100 in the evening; other bars throw other shadows, so a saved room keeps its own). A second room has the same three of its own (D1070): its right-hand wall, and a corner window at its far end on each
  side. One garden lies along the whole house. With *Photoreal* on, *Behind the glass* (D1080) puts a photograph of a real place there: *Courtyard in the sun* as it comes, or
  *Lawn in autumn*, in all three lights; *Drawn garden* stays a choice. The choice of season is the drawn garden's, and is hidden (its value kept) while a photograph is chosen.
- **Photoreal** (D1080), one switch under the light in *Customise* and in the builder, off as it comes. The room's light is worked out for
  that very room when it is saved (about three minutes; the room has its ordinary look until then and turns by itself), so shadows,
  reflections and colours are as in a photograph, and the works keep their own true colours. The line under the switch says how its light
  stands. It draws every choice in *Customise*, mirrors, windows and blinds too; behind the windows lies the same living garden as in the
  ordinary look. *Bench* (none as it comes, leather or oak), under the switch, is this look's alone.
- **The visitor.** On the page: a still picture of the room with the first works, the heading, *Enter the showroom*, and the same works
  as an ordinary product list under it (or, where the owner switched the list off, a link on the door that shows it, D1077). In the room: a walk from work to work (arrow keys, a tap on a work or the floor, or *Start with
  the first*), a look around by dragging, a closer one with the wheel or two fingers (it holds what lies under them, and on bare wall the nearest work: `meant()` in `pointer.ts`), and beside the work in front its label: title, size and frame, price, stock (or a sold
  work's sticker), *Add to cart* or *View product*, *Copy link*. Escape steps back from a work, then leaves. They walk at 2.3 metres a second at most, no walk takes
  longer than six seconds, and the look goes on for a moment after the finger that turned it (`gait.ts`); whoever asked for less motion is there at once. No walk ends before
  bare walls: whoever would see nothing there with the look they had turns to the nearest work as they go (`lookFrom()` in `arrival.ts`). None ends in a bench either, and one that a bench in the middle of a room stands in the way of goes round it, 45 cm off, while the look turns as on a straight one (`aroundBenches()` in `hanging.ts`).
- **Kaizena Flow's own pages.** The same component with a store and a market chosen first; its labels link to the product in its store.

## 2. Rules

- **No 3D until a visitor asks.** The page holds the still picture, the words and the list, all in the server's HTML, a script of 7 kB
  for the door and 9 kB of styles, and only on a page that has a showroom: any other store page carries the door's name alone, in its
  list of lazy parts (123 bytes). The room (`ShowroomRoom`, 31 kB) is fetched as a pointer, a touch or the keyboard reaches *Enter*,
  and Three.js with the engine (730 kB, 194 kB compressed) on the press, behind a dark veil. Three.js comes from the platform's own
  build, never from another host. `e2e/showroom.spec.ts` holds a page to no 3D before the press. Only a photoreal room is fetched ahead of it (below).
- **A photoreal room is fetched while its visitor is at the door** (D1080, `useRoomAhead()`, `early.ts`, `files.ts`). Once the door is within 240 px of the screen, the page has loaded and has nothing left to do,
  the engine's code and the files this very room needs on this device come at low priority: its light, its floor, the sky, and of a photographed garden the fine photograph, the ground and the terrace. About 3.1 MB for a
  phone and a room with the courtyard, also for a visitor who never enters. Not for whoever saves data or is on a slow net, not without a graphics card, not before the room's light is there, and never on the builder's
  canvas. `files.ts` holds what has come until the room asks, so nothing is fetched twice; a file added to the look or a garden is added to `filesOf()` (`early.test.ts` says so). Browsers keep `/showroom/` for a day and
  show it for a week more while they ask anew (`PUBLIC_FILE_HEADERS`). A file the net fails to bring is asked for three times more (`fileOf()`), and the garden's fine photograph, its ground and the clouds again whenever
  somebody looks out without them (`untilDone()`). Each folder's files have a mark of its contents in their address (`MARKS`, `files.scan.test.ts`), so a photograph never lies on the shape of another release.
- **Customise inside the room** (D1067). Staff who may change the page's website get a chip *Customise* beside *Leave*: three rooms
  and the light in front, the walls, the ceiling, the floor, the frames, the lamps and a second room one press away, each choice
  seen in the room at once and nothing changed for visitors until *Save*, which writes the look to that showroom of the published
  page (a version is kept; a draft with the same look follows). The panel is fetched only by a browser that may be staff's, after
  the room is seen (about 5 kB compressed); a visitor's room fetches nothing more and asks no server. On a store's own domain the
  press asks the admin for the editing pass and comes back into the room with the panel open. Which works hang, the words and how
  they are sold stay in the page builder. `e2e/signed-in/showroom-customise.spec.ts` holds it, and
  `e2e/showroom-customise-hosts.spec.ts` the pass and the return on a store's own host.
- **The photoreal look** (D1080) is another drawing of the same room, and never the only one. Its light is path-traced beforehand by a
  service on Modal in the EU (`services/light`), told shapes and colours alone, and kept as files in the public bucket `showroom-light` under
  a hash of the room's shapes and colours (`commerce.showroom_lights`); two rooms that hang alike share one light. The page works that key
  out from the works it hangs and names the light's address; the browser looks whether it is there, and draws it only when the room it has
  built is the very room the light was traced for (6 mm). Otherwise, and until it is there, the room has its ordinary look. A visitor never
  starts a trace and never waits for one: saving from inside the room asks at once, and the every-minute pages job asks for every other way a
  page is published, for works that come, go or change their size, and again for one that failed; at most 25 a day for a store and 100 for
  all, about 5 US cents each. Mood, dimmers, lamp colours, shine and grain change on the light that is there, at once. A visitor
  downloads about 1.8 MB for the room's own light, 0.4 MB for the materials all such rooms share and up to 0.4 MB for its floor. With a graphics
  card the door waits 4 s for this look alone, and as long again once its programs are made, and mostly the ordinary one is never drawn (`PHOTO_WAIT`). So it is in a room with a photographed garden as well, whose
  programs are made beside the look's (`planting()`); one with the drawn garden, which takes long itself, has the ordinary look first. Otherwise the ordinary one comes first
  and this one is laid over it; without a card, or where it proves too slow, the ordinary one stays.
  What comes straight from the sun, and straight from a spot onto a wall or a work, is not in the files: the browser works it out for every
  dot (`straight.ts`: `LIVE`, `spotAt()`, `roofNumbers()`), since no file could be fine enough for the shadow under a frame; the tracer
  leaves out exactly that, and `straight.test.ts` holds the two together. A passage painted like the walls lies in neither room, and there the browser knows of no
  lamp (`litHere()`): the job of such a room names those walls (`baked`), and the tracer lays what the lamps beside the opening send them on the sheet as well (`light-job.test.ts`). In the evening the strips over the ledge start out at a third of what their dimmer gives
  (`MOODS` in `photo-look.ts`), so the ceiling is light at its edge and what no lamp points at is not black; under spotlights they start out all but dark. Those over a passage's slats are never seen themselves and have two numbers of their own in every mood (`passage`: as they start out, and full up).
  By day both are on, in the daylight's own white until the owner chooses a colour, and the camera is a third of a stop further closed, less so where the owner turns them down: the sky leaves the ceiling and the tops of white walls grey, which judges took for a drawing. Those along the foot and the head of a black passage's lining start out dark: a bright, even line at its foot
  was the first thing judges held against it. Turned up they shine a little unevenly, as a real strip does (`uneven()` in `film.ts`): the lights are added up once, and then what lies in the passage (`within()`) gets its own strips' share. A spot's beam falls off as such lamps are measured to (`beam()` in
  `solid.ts`), so the pools on a wall run into each other; the lamps and lit strips a dull floor mirrors are worked out too (`gleam()`), for a
  ray would find one of them so seldom that the floor sparkled. What else is small and bright, such as a lit label far down a dark room, is held to eight times what the walk's small, smooth
  picture of the same place says (`dullSeen()`): one ray in a hundred found it, and lay on the floor beneath its image like sand. The camera sets itself: by the light the works hang in
  (`cameraFor()`), further down for a picture full of sky or sun (`closesFor()`), and by up to 1.3 stops further open, over about a second, where
  the visitor stands in a dark room with nothing lit before them (`widensFor()`). Over it all lies a camera's noise, still and under one of a
  screen's 255 steps (`film.ts`). The rails, the lamps and the bars in the roof are white where walls and ceiling are both pale and without a colour of
  their own, and black elsewhere and under a mirror (`whiteMetal()`): judges gave the same wide view 64 of 100 with white ones and 47 with black. No
  option, and no new light: the tracer is told of black ones either way. The light on a lamp's tube is evened out round it (`roundOf()`): each of its sixteen narrow sides is lit half by chance, and striped like that a white one passed for glass. A change to what the tracer does raises `TRACER` in
  `src/server/showroom-light.ts`, or rooms keep the light they had.
- **What stands in the photoreal room besides the works** (D1080, `solid.ts`): what a real gallery has and nobody asks for. Sockets, one of them
  beside the last post of a corner of glass, where the wall is worn as beside the opening; a climate box by a corner at the height of an eye (`CLIMATE`), a detector, a slot for the air. A service door with a lit exit sign stood here until 30 December 2026: judges
  took rooms with it for photographs more often, but the owner found it made a room look less luxurious, and took it out. Do not put one back. A fire
  extinguisher stays out: one view fell from 79 to 62 with it. At the foot of every wall a skirting board 70 mm high (`SKIRT`, `glsl/skirt.ts`), painted with the wall, the most
  usual kind in the photographs of galleries held beside ours: a shade off and smoother, its upper edge round so that it catches
  the light, with a joint every few steps and a crack at the floor that comes and goes. In the angle before it, where no machine
  gets, lie the mop's dirt and crumbs of paint (`inAngle()` in `glsl/floor.ts`). It ends in the post of a window, and shows its
  end where the wall opens to a lined passage; through a painted one it goes on. What a floor or lacquer mirrors of it a ray is
  told by the nearest line alone:
  the crack, or the board's edge (`wallMet()`); on a walk no ray stops on the board's thin upper side (`sliver`), or a pane showed it as a row of dots. Before it the walls ended over a dark gap,
  and people who looked but once named that black line first. The lamps hang as if someone had aimed them: up to 42 cm beside their work, a hand's breadth off its middle, two for a work over 1.1 m, no two
  alike, and the middle of every work keeps 80 to 135 % of its light. A work that hangs alone has two as well, one of them from over a metre beside it, so that it throws two shadows. And where a wall is
  bare for a stretch one more lamp hangs before it, with the widest lens there is (`WASHED`): in photographs of galleries in the evening a wall that nothing hangs on has about a tenth of the light
  there is in a lamp's pool, and in our rooms, before, a fiftieth, which judges called an even dark that pools fade into: with these lamps two evening views got 54 and 62 of 100, and 44 and 54 without. All of it goes by the room's own numbers, so a room looks the same on every visit. All
  of it is in the light too: a change of these pieces gives every photoreal room a new key, and the pages job has it traced anew.
  Where the lamps' light falls, the browser moves once more, and no light is traced for that (`aimed.ts`): judges' first word on a lit wall was a smooth pool in just the right place. Every lamp over a work lies 5 to 17 cm
  beside what it was meant for and up to 20 cm too high, a little turned; of two on one work one lights it, and the other, of another year's white, takes the edge off its shadow; and each work
  gets as much light as before. Each lens has a hot place of its own beside the middle, rings, streaks, and a soft edge a good way out where its tube ends (`lensOf()` in `straight.ts`).
- **What breaks the photoreal room's plain box** (D1080, `breaks.ts`). In a corner of the first room pipes are boxed in from the floor to the ceiling, 35 by 45 cm, with a hatch painted over like
  the wall. From there a casing goes on along the wall under the ceiling, in two pieces of unlike size, and a beam 38 cm high comes down: across the room before its far wall, or along the opening in the
  roof where a room is too short for that. Judges who saw a picture once gave the same three rooms 61 points of 100 with them and 52 without: four unbroken walls under one tray of a ceiling were
  taken for a drawing. Where all of it is comes from what hangs in the room alone (`breaksOf()` in `solid.ts`), the same on the server and in the browser: works, their plaques and
  glass have their places first, and a room without a free corner has none of it. Under a ceiling lower than 3.3 m, under a mirror ceiling and in a room with a window wall only the pipes stand there. Lamps
  keep 55 cm off the beam, their rail and the ledges end before it, and its shade in their straight light is one slant for each lamp (`shadeOf()`). The ordinary look has none of it.
- **An owner may have a room without the details of a real building** (D1080): the look's `building`, left out as it comes and `false` once it is switched off (*Details of a real building*, under *Walls*). Then
  there are walls, a floor, a ceiling and lamps. The plan says so (`hangingOf()` in `opening.ts`), and whatever draws a detail asks the plan: the beam and the pipes
  (`breaksOf()`), what is screwed to walls and ceiling (`fittings` in `solid.ts`), the loose thing on a wall (`looseOf()`), and the lids in the ceiling and the boxes in the floor, which are only drawn (`uFitted`).
  The lamps' rail, the skirting and the roof window stay. A new detail asks the plan too. It is another room, so it has a light of its own.
- **The photoreal look's bench** (D1080, `ShowroomLook.bench`, `BENCH` in `solid.ts`, `bench.ts`, `glsl/bench.ts`) is the owner's choice: none as it comes, one of black leather or one of oak. The first is a cushion sewn down in 4 by 13 squares, on a rounded edge of steel and
  four round legs: a design of our own, no maker's. The light, the rays and every mirror know it as 27 flat pieces, so its shadow on the floor is the traced one, made as dark under it and round each foot as
  photographs have it (`standing()` in `glsl/wood.ts`), and floors, lacquer and mirrors show it. What is looked at is a round mesh in their place, made when the room opens and drawn by a program of its own, which a room
  without a bench never fetches. The oak one is two thick boards on two slabs (`OAK_BENCH`, 20 pieces, `bench-oak.ts`), every edge of it rounded as a hand does it, and no board quite straight. How the leather lies was found by letting a sheet of it settle over foam (`services/light/leather`, 29 kB as `bench.webp`): no two squares alike, small folds across the seams, and its spring lost where people sit. By day the camera is open for dark walls, and
  there the leather is held back as the works are (`uBlack`), or the roof in it made silver of black.
  It finds its own place (`benchesOf()` in `hanging.ts`), as in a museum: in the middle of each room and along it, some two degrees askew. Where a passage leads on it stands 1.1 m beside the way through, on the
  side where it is less in the way of whoever looks at a work. It is never nearer than a metre and a half to a work, one hung by hand too, and a room too small for that has none. A walk goes round it. It is a piece of the room: with another bench,
  or a change of `BENCH`, the room's light is made anew. Until this look takes the room over nothing stands in its place. A room without this look has plain wooden seats, and no choice of a bench.
- **The photoreal look's passage of oak slats** (D1080, `JAMB`, `SLAT` and `SLOT` in `solid.ts`, `slats.ts`, `glsl/wood.ts`). At each mouth stands a jamb of solid oak, two boards and one across,
  a little proud of the plaster; between the two the slats stand on dark felt, a finger's breadth over the floor. They come in panels of twelve, and no fitter gets two of those quite level: each panel, and each slat on it, is a
  little off its place, its height, its breadth and its tone; one in five is of two lengths, a few are new, and a crate once caught a few at the height of a knee (`ownSlats()`). The light is traced with every slat plumb and
  in line, and the browser moves them after that (`asHung()`), so none of this needs new light. How much they differ is measured on battens on a wall in a photograph: in tone by
  an eighth from one to the next, in breadth and place by a hair (`OFF`). Where two panels meet the gap stands open by two millimetres. The plaster ends beside a jamb in a shadow gap a centimetre broad (`beaded()`): narrower, the board hid it from whoever came from the side.
  Nearer than the scan is fine the oak has its yearly lines, pores and here and there a pin knot (`grown()`, `slatNear()`), and in
  the gaps one sees felt, screws and fluff (`feltNear()`); far off, where several slats meet in one dot, their own numbers are gathered instead (`farSlats()`), or they would shimmer.
  The ceiling between is plaster with a smoke detector, and it ends 6 cm before the slats on each side. In that slot, painted as the ceiling is, lies the one lit strip of such a passage, behind the ceiling's edge where nobody sees it: it washes down
  over the wood and dies away long before the floor, by the dimmer and the colour of the strips. Its light is on the sheet of the lamps behind the frames, which do not reach into the passage (`beside`, `within()`), so it is
  no file more, but a room with such a passage fetches that sheet as long as its strips are on (0.2 to 0.3 MB). As a real strip it is not quite even (`washed()` in `film.ts`).
  The dirt that dries in a skirting's angle (`inAngle` in `glsl/floor.ts`) stops at the mouths: there is no such angle under slats, and along their foot it lay as a black strip with teeth. What is there is a thin soft shade.
- **The photoreal look's walls** (D1080, `glsl/paint.ts`, `glsl/plaster.ts`). Paint is drawn from one small pattern made when the room opens: a roller's stipple up to the
  middle of *Wall grain*, a wall laid on by hand at its end. What paint mirrors is taken off its own colour, so its mean stays the owner's, which is all the stored light knows. How
  much a wall varies is measured on plain gallery walls in photographs: hardly at all, near by as little as from across the room. Within three metres there is the roller's stipple, seen
  by nothing but the light that falls along it (a lamp shows a quarter of it, `rise`: with all of it a wall beside a label was taken for embossed paper), and a nib, a hair or a filled hole here and there; a soft pattern a hand wide, in the paint's tone or in its relief, was taken for a
  picture laid over the wall. Where the wall meets the moulding there is a joint as fine as a hair. What else is on it is placed by `marks.ts` from the room's own numbers and never beneath a work or a label: a few
  mended places, two or three odd touches of a roller, and one loose thing a room (`looseOf()`), a duct or a cable from a socket up to the ceiling, painted over with the wall (a black cable, seen from across a white room, was taken for a crack). And what
  the walls have been through since they were built is placed by `worn.ts`, one thing for about three metres of wall, never two of a kind in one picture, and each beside what left it there: a joint between
  two boards, the two holes of a work that was wider or hung higher, a closed socket with the slot of its cable, a place by a work that was gone over with a small roller, a scuff beside a way in or under a
  work's corner, the grey of hands beside an opening; and on dark paint the lanes of the roller. Each is a flat piece a hair before its wall that takes a share of whatever light is there, by one short program
  (`glsl/worn.ts`), so the room's long programs know nothing of them. How much there is of all this, the mended places too, is the look's `worn`: 1 as it comes, 0 as if painted this morning. What the walls' own program draws of it (scuffs, filled holes, knocks and the grey of hands at an opening's edge, dust and mop's
  haze on the skirting) is multiplied by the same number, `uYears`: a new sign of use has to be, too (`worn.test.ts`). Judges took soft
  clouds over every wall, a crack and dark scuffs for a picture made by a computer, and a smear by itself on a wall for something put there. All of it is
  drawn, not built, so none of it needs new light. The sides of the well under the roof's glass are drawn 28 % darker than the ceiling's paint (`wellNear`), as if dusty: in the
  ceiling's own white a camera would press them flat by day. The stored light is not told of it. A passage lined with lacquer mirrors with its sides alone: its ceiling is satin
  black (`LID` in `glsl/wood.ts`). As lacquer it showed whoever stood in a room the work on the far wall once more, upside down over itself, and looked like a house built wrong.
  The first room's duct or cable runs up a wall that a visitor faces as they come in (`frontOf()` in `marks.ts`), where one of those has a place for it.
- **The photoreal look's floors** (D1080, `src/lib/showroom/glsl/floor.ts`). Oak boards, herringbone (blocks of 7 by 42 cm), marble, dark limestone and
  chequered tiles are laid piece by piece in the shader: each board, slab or tile takes a place of its own in one scan, turned its own way, and has a shade of
  its own, and nothing repeats in two rooms. One coat of finish lies over them all, on wood not half as rough as its
  slider alone says and on tiles a quarter less: a doorway or a work stands in it so that one can name it, and since no two pieces lie quite level, and boards are cupped, its edge is broken a hair at their joints.
  At rest all dots stray alike within a picture, but for a hair: each by its own chance they left the soft image like sandpaper, and shared out among sixteen neighbours like a weave.
  The marble has eight pictures of slabs, and one is met five times in a look, so each slab bends the veins its own way and has them at a size of its own. They are soft and grey, for light goes into
  marble and comes out again beside. The slabs come from four unlike blocks: half of them are calm, others grey and clouded, veined, or warmer. They are honed, twice as rough as the slider alone says, with
  the strokes of a sealer's mop in their gloss, and the joints are a millimetre or two wide and mixed to the stone: polished slabs of one block between dark joints were taken for a picture laid again and again.
  A row begins with what was left over from the last, so its joints lie nowhere quite at the middle of the next row's slabs.
  Wood has the same cure. Nearly half of the pieces were sawn across the rings: they show the scan's arches drawn out three times as long, which is what straight grain looks like. One in six is
  browner, some joints are shut and some stand open with dirt in the wood beside them, and boards lie in three widths by turns (`ROWS`). A herringbone's blocks hardly
  differ from the next, for else it is taken for a tiled texture: its tone changes over some steps instead, block by block and never in patches across them. Four of its joints in five are shut and all but
  gone, and its lacquer is clearer, and worn dull where people walk (`walked()`). Boards under that lacquer were believed less than before: their images looked smeared.
  At rest the scan is looked at once a picture, as fine as a dot is wide (`seenAt()`), for the pictures lie a little beside each other and gather by themselves: the renderer of our test machines reckons
  a slanted filter from neighbouring dots, whatever it is told, and smeared the colours along every joint. No two
  showrooms have the same floor either: all of it goes by two numbers made of the room's measures and those of its works in the
  room's one frame (`ownNumber()`, `measuresOf()`): frames that suit each work leave them alone, and the walls' tone with them. Joints
  and eased edges fade by the width of a dot, so none shimmers far away. Concrete is one poured floor: a scan laid twice at sizes that never line
  up, once read soft for its slow clouds and once for the breath of small marks a sealed slab has, the trowel's sweeps, a hue that wanders a little, a hairline
  crack in some panels, sawn cuts with worn edges, one of which runs straight through the opening, and a duller strip along the walls (how far off a wall is, `toWall()`, runs on across the opening in it: a step there drew a straight line over every floor; and on every floor the strip thins out without an edge, `dustBy()`: one that went in and out by a hand stood as a row of dark teeth in what a floor seen flat mirrors); close by the clouds fade and, while the visitor
  stands still, there are sand and gravel, thick where the slab dried last, a net of hairline cracks, a scratch or two, pores of one to four millimetres and somewhere a spot of paint. Whatever is dealt
  out by cells (a stone, a heel's mark) ends within its own cell: cut off at the border it drew a straight edge. Each of two rooms is poured by itself: its scan starts elsewhere and lies another way
  round, and its cuts share that room out. The walls, the dark panel of a passage and the works stand in every floor but the mirror as tall soft shapes: a finish lies
  in waves, so it strays what it mirrors two times further up and down than aside, and lacquered wood three and a half times (`TALL`, which the rays at rest, the lamps' gleam and the walk's gathering all go by). The
  tracer knows the floor's colour alone, so every pattern comes to 1 on average (`floor.test.ts` runs the shader's own lines over the pictures) and the owner's colour stays what bounces.
  *Floor shine* is how rough the floor is (`floorRough()`), *Floor grain* how strong its pattern; a marble its owner made
  black (darker than `BLACK`) is another stone with a picture of its own, `marquina.webp` (`scanFor()`): few white veins that run on through a slab, branch and fade, and slabs with hardly any. Chequered tiles are two stones, the one four or five times lighter than the other and only the pale one veined, while the dark ones are clouded, each a shade and a polish of its own; only the end of the grain slider makes a chessboard of them.
- **How light a photoreal floor is** (D1080, `THROWS` in `photo-look.ts`). The colours to choose from are those of floors in pictures, with the light already in them; lit once more by rays,
  concrete was as light as chalk walls by day and marble lighter. In photographs of galleries a floor has a fifth to three quarters of the light its walls have, so each floor throws back a share of its
  colour (0.52 to 0.7; the dark limestone all of it), an owner's own colour too, which keeps its hue. The tracer, the camera and the shader read it in one place (`madeOf()`), so a change gives every
  photoreal room a new key, and the pages job has them traced anew.
- **A photoreal floor is an ordinary day old** (D1080): people walk before the works, through the opening and round a bench where there is one (`walked()`), so there the
  polish is duller and the grout darker, while along the walls it is left, with a little dust in the joints. On marble and tiles, clear enough to show it, lies
  what a week leaves (`soilAt()`): the mop's strokes, dust and the marks of shoes, seen only in what the floor mirrors. A few tiles have lost a corner, and that was filled, and one stone in a dozen has cracked right through. Over wood something was dragged
  here and there. Into the floor of each room two boxes are let for a lamp's plug, with lids of brushed steel a hand wide (`boxIn()`): on either side of the middle and a fifth of the room's length from one of its ends,
  clear of wherever a bench may stand, and in no two showrooms at the same place. A mirror floor has none.
- **Where the floors' pictures come from** (all CC0 or our own; a visitor fetches only the one of the floor that lies there, 210 to 385 kB):
  `floor.webp` (concrete) is Poly Haven's `brushed_concrete_2` with the sweeps of `brushed_concrete`. `boards.webp` (eight oak boards, for both wooden floors and the oak bench)
  is Poly Haven's `wood_floor`. `limestone.webp` is our own, made by a script from noise. `marble.webp` (marble and tiles) is one photograph of a slab of Carrara,
  `Stone-3392.jpg` of texture.ninja (CC0: "Public domain … No account, no attribution required", read on 23 December 2026): the photograph's own light was divided out
  by a very wide blur, and eight slabs of 1.2 x 0.6 m were cut from it by a script, each at another place, so that no slab in sight is the twin of another; its
  ninth field is a week's wear, made by a script. The black marble's slabs are drawn by a script alone (`services/light/marble/veins.py`), from no photograph.
- **The photoreal look's sky, windows and garden** (D1080, `src/lib/showroom/photo-sky.ts`, `photo-garden.ts`). What is seen through the glass is a
  layer of its own, drawn live under the picture at rest, so clouds drift while the room stands still; it is drawn only while a pane is in
  view and something moves. By day and at dusk two layers of photographed cloud (`clouds.webp`, Poly Haven, CC0) pass at their own pace, wear away
  and form again; at night the sky is still. By lamplight the glass in the roof mirrors the room twice, as two panes do (a window's mirrors it once: who walks has one ray for each dot, and what it showed turned double as they stopped), before a sky about a tenth as bright as
  a lit wall. By day a camera open for the room would show the sky as one white, so it is held back, as a second, darker exposure laid into the roof
  does it (`daySeen()` in `glsl/sky.ts`); the layer's fourth number tells the lens's glow how bright it really is. On the glass lie a film of dust, the
  tracks of dried rain, silt along its lower edges and a leaf or two (`ON_GLASS`). Reflections show a smooth average sky. The sun's patch is
  drawn once for each room, from the roof's bars and all that lies on its glass, as soft further down as the sun's disc makes it (`glsl/patch.ts`), and
  looked up wherever the sun can fall. Off the second room's roof a taller house next door keeps it: the same slanting patch in both was taken for a copy, and half of one
  for a stage. The ordinary look has it so only while it waits for this one; without Photoreal the sun falls into both rooms. A visitor comes in while a cloud leaves a trace of the sun, and it stays so for two thirds of the time: every minute or two it comes out for less than one
  (`sunBy()`), because judges took a room without a sun patch for a photograph more often (50 of 100 against 40). The courtyard is the other way round: its photograph was taken at noon in the sun, so
  that is out in the room from the first moment and mostly stays (`clear` in `photo-look.ts`), twice as strong as in the room's own day (`NOON`), and falls on the floor with the posts' shadows.
  Floor and walls throw a fifth of the sun's light about on a veiled day and all of it in the sun (`thrownMore`). A picture at rest goes with the clouds: while the sun comes
  or goes, new pictures join the mean it is made of (`strays`), and then it rests again. Windows on the garden are traced like the rest of the room: panes, frames
  and every slat of the blinds (cloth that lets some light through) are pieces (`glass-pieces.ts`). A frame is a real one (`PROFILE`): posts of black tube 66 mm deep, rails between them with the
  bead that holds the pane, rubber in a groove against the glass, a gap over the head; close by it has dust, a seal along the floor, screws and the hairlines of its joints (`frameNear` in
  `glsl/windows.ts`). Outside stand terrace, lawn, hedge and trees as
  plain sheets in the season's colours (`outside-pieces.ts`), so the floor by the glass is lit green, or white when snow lies. The sun through the
  panes is worked out live, with the shadows of bars and slats (`glsl/windows.ts`, numbers from `glass-light.ts`). Behind the panes lives the ordinary
  look's garden: by day it is held back, as a second picture of the window would be, darker (`BURNT` in
  `glsl/windows.ts`): sky and stone nearly white, lawn, leaves and their shade each told apart, in rooms of any colour and in what mirrors it. A camera set for
  the works has all of it white, and the garden was drawn so from 24 to 31 December 2026: more photograph than drawing to judges, but nobody saw a garden.
  The camera closes for a window by up to 1.3 stops (`COUNTS` in `glass-light.ts`), so the walls beside it are
  light grey and not white, and by day its light lies over the whole picture as a thin veil from the lens, less of it with every step from the glass, with no ring of glow round the posts (`veilOf` in `photo-look.ts`).
  Under a cloud the garden has the light the cloud spreads, not the sun's shadows. Its leaves are broken up into leaves of their true size, softer and paler the further off they stand.
- **The photographed gardens** (D1081, `src/lib/showroom/photographed/`). A panorama is thrown back onto the ground, the walls and the trees it was taken of, from the place its camera stood
  at, put about where one stands before the glass: near things move against far ones as one walks. What lies between the glass and the photograph (slabs, leaves, grass over their edge, the
  roof's edge over a white sky) is built. `room-garden.ts` decides which garden a room has: the drawn one, unless a photograph is chosen **and** the photoreal look has the room or is on its way;
  a device too weak for that look, or a room whose light is another's, gets the drawn garden. No file of a photograph is fetched otherwise. Until the look is there, the ordinary one shows the photograph's own coarse picture of itself.
  That picture is made for mirrors, so `photographed/afar.ts` takes back what was done to it for them: the stronger colours, and by day the light it was held back by (it came in as a dusk). It is read where things lie: what is
  below the eye is looked for on the ground, all else 20 m off, for the room one stands in. Along the second room's glass only its slabs are right, and by a corner a strip of lawn no side of it saw is a mirrored piece of the next.
  A photograph is right only near the place it was taken from, so each room looks at it from its own window, as if it had been taken there, and the second room, and a corner window in the west, have it turned
  round (`views.ts`): whoever walks from room to room does not meet the same oak twice. It has no hours of its own but the one it was taken at: evening and night are made in the pane (`pane.ts`, the
  numbers in `places.ts`): the sky's blue light is left, shades are opened, hues go, and the lamps of the room light what lies near the glass.
  In the court the houses, the far tree and the sky stand where the limes do (`quad.py`): 4 to 8 m too near, which nobody sees, while what was made up behind the limes showed as smears to whoever stood aside.
  How much of each dot is sky is known beforehand (`sky.py`), so the evening's sky keeps the photograph's own fine edges.
  Its window has a pane that opens, the second from the far wall, with a sash, a handle and hinges, and a black gasket round every pane (`sashAt()` in `glsl/windows.ts`): drawn on the glass, as a piece of its own would be another room with a light of its own. A mirror would not show it, so a room with one goes without.
  What mirrors a garden dully or far off (black lacquer, floors, benches) has its picture of itself, six sides of it. Each side is taken from just outside its own glass, that past an end wall in halves, one for each corner window
  there, and is looked at from where the ray goes out (`uGardenBy` in `photo-garden.ts`): looked at from one place for all, as the drawn one is, the slabs before a far corner window were looked for under the court's limes.
  Along the first room's window wall how far a ray goes out beside its middle counts as well, or the floor by one end of the glass mirrors what stands before the middle.
  A mirror ceiling looks down on the lawn from some five metres up, and the camera stood on it: every leaf there was four times as long as it is wide. So behind that mirror alone the lawn is the scan from straight above (`lawn.webp`, `uAbove` in
  `photographed/seam.ts`), with the photograph's light, hue and share of leaves at each place, and gives way to it where that has no lawn. The court reads that scan only once a mirror ceiling asks for it.
  **The court's lawn** (`photographed/ground.ts`): its camera saw them aslant from metres away, so close to the glass a dot of the photograph was as long as a finger, and its patches had borders.
  There lies what the same camera saw at its own foot (`ground.webp`), as light and as green as the photograph is at each place, a shadow's edge included, and on it leaves where the photograph has them, brown where those are.
  The light and the share of leaves are read from the photograph blurred, so its squares never show. The leaves are russet to ochre, bent, each with its shade, and lean on the blades, so they are seen from aslant. From some 15 metres out it goes over into the photograph
  in patches, over many metres: nowhere on the lawn may a line show where one ends. The autumn lawn (`seam.ts`) does the same, and keeps the photograph's own carpets of leaves. Under either the photograph is read plainly (`uLaid`), which pays for the grass. It is there from the first look where the door has seen to it (`early.ts`), or else comes once the room has opened, and half as large where a phone has little memory (`ample`).
  **How fine the photograph is**: 6144 dots across on a computer, 4096 on whatever is held in the hand. Where the door has fetched it every device opens on that; otherwise on the small one (2048), and takes the finer one once the room is open. A phone kept the small one
  until its owner saw the squares its file is packed in. Two fingers bring the garden up to four times closer: so a hand-held device with memory to spare (`ample`) also has the strip along the horizon, where the trees' feet and the stairs are, as fine as the panorama
  (`horizon.webp`, 6144 across, `HORIZON` in `places.ts`): twelve megabytes on the card, where the whole picture as fine would take 72.
  By day the pane gives back less of the room than glass would, since the garden behind it is held back too.
  **What moves**: the leaves and boughs of the trees that stand near, the grass at the terrace's edge and, over the lawn, slow patches of thicker cloud; with the sun out, its light goes with the look's own clouds.
  **What does not**: there are no birds, the water is still, and so are the wood and the clouds in the photograph itself. Who asked for less motion has all of it still.
  The tracer is told what stands there (`outsideOf`), as high and as bright as the photographs have it, so a room with a photograph has a light and a key of its own, and every other room keeps the one it has. Under the lawn's white sky no sun comes in, by the roof
  either.
  Its light was traced under a clear blue sky, so by day the sky's light is made white (`OVERCAST` in `photo-look.ts`), and the camera takes that for the white it is (`cameraFor()`): it took the mending for a warm light once, and the walls were cold and grey before a yellow park.
- **Where the photographed gardens come from** (all CC0): the lawn is Poly Haven's `tiergarten` (Greg Zaal), the courtyard `quadrangle_sunny` (Savva Zakharov); the slabs are ambientCG's
  `PavingStones112`, the leaves its `LeafSet030`, `012` and `015`, the grass Poly Haven's `grass_medium_01` (Rob Tuytel, Rico Cilliers). Addresses, checksums and how each file is made of them:
  `services/light/outside/photographs.txt`. With the terrace, a phone fetches 1.1 MB for the
  lawn and 0.8 MB for the courtyard, a tablet 2.1 and 1.6 MB, a computer 2.5 and 1.6 MB.
- **The photoreal look's mirrors** (D1080, `src/lib/showroom/glsl/mirror.ts`). A mirror floor and a mirror ceiling are followed, not faked: a ray goes on from mirror to
  mirror, up to seven times, and only in rooms that have one. The ceiling is of cassettes of polished aluminium, 60 by 120 cm,
  laid so that none at a wall is a sliver (`platesLaid()`), each a hair out of true, buckled a little by the folding of its edges (`BUCKLED`) and a breath lighter or darker than the next, so that a work mirrored across a joint is broken there as in a lift. They are wiped, not clear, and end in a dark gap and a flat white
  frame round the roof's opening, painted by the shader (`framed()`): judges took the clear glass it was first for a fault, the image cut off in the air. By day a white wall's image has hardly a line in it: the duct that runs up a wall goes on in it (`looseMet()`), or one took what hangs there for matt boards. The floor is dark stone poured in one go under a clear coat: people took one that threw back all it was shown for the room's own picture upside down, and
  one laid in slabs for a drawing, so it has no joints. It mirrors a third of the light at one's feet and nearly all of it far off (`coatOf()`, `COATED` in `photo-look.ts`), and under the coat lie the stone's own light,
  in soft clouds a step or two wide, and the shadows on it (`stoneOf()`). What stands on the floor is sharp and clear in it; all is softer and paler the further it is from it (`ROUGH`, `HAZE`), and what is straight swims a little (`WAVES`) and shivers (`RIPPLES`): a floor that was soft alone, and evenly so, judges took for a blurred picture.
  At rest the dots of four rows and columns look aside sixteen ways, others in each picture, and each look takes in as much as lies between it and the next, so that softness shows neither as grain nor as strokes.
  What lies on the floor a day after it was wiped is one picture (`wear.webp`, 22 kB, made by a script). The mop's film (red) takes a few hundredths from the mirror, more the flatter one looks, and shows itself there instead: pale before
  a dark wall, dull before a white one, bright in the sun. The marks of shoes, scuffs and dried drops (green) throw what is mirrored aside and dull the polish a little, so they show beside something bright and hardly elsewhere. The sun by way of the floor is worked out live
  (`sunHere()`); for all else the tracer puts mirrored copies of the lamps beyond the mirror (`Mirrored` in `services/light/trace.py`), because a ray never finds a lamp in a
  mirror by chance: against brute force the light agrees within about 2 %. It lays the same coated stone, whose numbers the job of a room with a mirror floor brings along (`coated`), and only such a room's key has them. The garden in a mirror is drawn once more from the eye behind it (`mirrored-eye.ts`), as sharp
  as in the window; a phone draws it only at rest, and the largest phones have no room for it. A mirror floor changes no piece of the room; a mirror ceiling adds the LED strips' own light on the ledge, which only its mirror shows.
- **On a walk** the photoreal room is drawn with at most one straight ray a dot, only where a visitor sees the room mirrored, and nothing left to chance: what a floor mirrors, a dull one or the mirror floor, is drawn first at half the size,
  blurred as the floor is rough and the thing in it far off, so that stopping changes little but the fineness. What matt walls and things mirror is looked up in two small round pictures of
  each room, a blurred one and a sharper one for what lies near (`glsl/round.ts`), drawn when the room is hung or its light changes: so a dark wall is as dark
  on a walk as it is at rest. By lamplight matt walls, and always the satin ceiling of a passage lined with lacquer, have no more than that at rest either (`UNSOUGHT` in
  `photo-shaders.ts`): of a dark room's rays one in dozens found the one lit wall, and what those few found lay on the paint as grain for as long as anyone looked. The opening in the roof
  looks another from every place on a wall, and by day it is so bright that, blurred as it was in those pictures, it lay along the top of the walls as a haze: paint has a pair of its own without it, and what
  it mirrors of the opening is reckoned for each place by itself (`skyward()`). By day walls send rays at rest (`sought`). A look from within the passage is followed to
  the doorway it leaves by, and looked up in the room there (`outOf()`). Walls whose shine an owner turned up send rays at rest. A walk's sharpness follows the clock (`pace.ts`), down to 0.42 of the dots each way, and up again within two seconds where there is room; a phone with eight gigabytes whose walk shows room to spare rests as fine as its screen (`sharpness.ts`, 2.4 million dots at most). A device on which even that takes a tenth of
  a second a picture keeps the ordinary look for as long as the page is open: a few pictures are timed once, before anybody sees the look, and `data-light` says
  `weak`. *Customise* says why, and shows the look all the same to staff who ask for it: there whoever goes somewhere is there at once. A finished room draws
  nothing more; with clouds or a garden in view only what is behind the glass is drawn anew, and the room itself while the sun comes or goes.
- **How soon the look is there** goes by its graphics programs, above all on Windows, where every function is written out in each place it is called
  from. So a program holds only what its room has (`photo-kinds.ts`: which floor, a passage's slats or lacquer, benches, blinds, mirrors, a garden),
  chance numbers come out of a small picture (`glsl/dice.ts`), and `photo-kinds.test.ts` counts the words. It counts the pictures each program reads as well: a graphics card has places for
  sixteen and makes none that reads more, without a word to the visitor, so all that is told in numbers is one picture (`rays.ts`, `numbersOf`). They are made beside the page
  (`programs.ts`) in three lots (`lotsOf`): with the first the look is on, with the second what the room mirrors comes in over a third of a second,
  and the last are those of the pictures at rest. `lots.ts` says when each is begun: the last right behind the second, once it is known that the device will draw a picture at rest at all, and in a browser that
  cannot say when a program is done (Firefox) only for a visitor who stands still. What a graphics card refuses is not waited for: the walk's picture stays. What takes a compiler longest is a ray that is followed from mirror to mirror, for it is a loop with others in it. So whatever such a ray meets
  has its light ready on a sheet (`glsl/falls.ts`: what the lamps and the sun throw straight on each piece, drawn once in strips as soon as the room stands), and a picture at rest is drawn in two
  steps: short programs, one for each kind of surface, write down what is seen in each dot (`glsl/noted.ts`), and a single one follows the rays from there, for all of them. That is done for a quarter of the picture at a time, in the two small
  pictures a walk has for what the floor mirrors, so it takes no memory of its own (`photo-plan.test.ts` adds up what a device holds). A room with a mirror floor or ceiling, or one polished till the room shows in it, waits for the first two. A visitor at the door waits no more
  than four seconds after the ordinary look can be seen; until the photoreal one is there the room has that. Then it comes in over half a second
  for whoever stands still, and at once for whoever is on the move or asked for less motion. A device without a graphics card makes the programs with
  the processors that draw the room, so until they are made its garden and clouds come at most four times a second, or twice (`restraint()`).
- **How the look is held against photographs.** The workflow `light.yml`, run by hand on a branch, traces and draws rooms of `looks.json` with
  that branch's code. The works it hangs are small copies of our own (`services/light/page/pictures/`, 31 paintings in the public domain from
  the Art Institute of Chicago's open collection, CC0); no store's page uses them.
- **What opens the room.** On a store's page: the online shop is on and the store's account has the Showroom extension
  (`showroomFacts().open`, kept with the store's tag and no longer than the extension lasts by date). Without it the page shows the same
  works as a product grid, so nothing an owner published disappears when a trial ends. A browser without scripts or 3D, a fetch that failed
  and graphics memory the browser took back leave the visitor at the list, with a line that says so.
- **Which works.** A product grid's own choice (`showroomList()`: categories, tags, order, number), read where the page is shown in the
  shopper's market, so the works are prerendered with the page. Only products with a picture hang, at most 30. Up to 8 hang in one room;
  more open a second through a passage, unless the owner chose.
- **The lens** (D1080, `lensFor()` in `hanging.ts`) is one for both looks, or the room would jump as one turns into the other: 42 degrees high on every
  wide screen, higher on an upright one, up to 72 on a phone's. Judges took the same view of a white room for a photograph far more often at 42 degrees than at 50.
- **What a visitor sees first** (D1080, `arrival.ts`) is the room from across it: every wall at least fifteen degrees aslant wherever a whole work can be seen so, and never one work from near by. Eight judges a picture
  took the room for a photograph far more often (71 of 100 against 44 on a wide screen, 60 against 45 on an upright phone). Whatever hangs, a visitor is tried in every corner and along every
  wall, looking into each far corner, and comes in where the picture is best: whole works, as many as the place allows, told from their four corners, clear of the picture's edge and of the
  label; the roof window over them, at a tenth of the picture and never over a quarter; a strip of floor, the corner of the room, and the way to the second room. The store's name (`NAME`) stays behind them: a picture that cut its letters got 33. They look a
  little up: at most as `gaze()` has it, 4.6 degrees, on a wide screen up to 8, less where the strip of floor would be lost, and less where a work would else stand behind the label
  (`behind()`); a little down only where no other picture holds a whole work. Much ceiling and a passage's sides seen from near are against a place. The label counts
  by its real height (174 points at a phone's foot, 153 where its words fit on one line). Beside an open panel the place is chosen for what is left of the screen. Whoever turns their phone
  before they have taken a step comes in anew.
  All this holds where the owner has Photoreal switched on, from the first moment, whether that look has come in yet or not. **Without it the first view is what it was before**
  (`ordinaryArrival()`, `arrival-ordinary.ts`): chosen by the same worth with a door counted for a point where it stood then, and the next best only where the label stands before more than half of a work
  or some of the store's name is in the picture.
- **Where they hang.** `src/lib/showroom/hanging.ts`, pure arithmetic in metres: the works' centre line at 1.5 m, the
  visitor's eyes at 1.6 (as high as the works, the horizon would run through every one's middle), at least 1.1 m of
  wall between two, the rooms grown until every wall fits its works. A work hangs in its picture's own shape, never stretched
  (`hungSize()`): its longest side is its product's longest side (D1050; on the wall at least 10 cm and at most 3 m,
  `SHOWROOM_HUNG_CM`). Works without a size all hang at one that suits the walls (D1080, `hungWorks()`): 110 cm with up to ten, less
  as the walls fill, down to 70, and never so large that the rooms grow for it; the owner may set one size for them (20 to 200). While
  there is a work for each of two rooms neither is bare: of two works the first hangs beside the passage, where a visitor looks as they
  arrive, the other where it is seen through it.
- **In groups (D1080)**, when the owner chooses it (*Hanging: One by one / In groups*, `SHOWROOM_HANGINGS`; one by one is what a showroom
  starts with). As a gallery hangs: two to four works that come after each other 25 to 50 cm apart, in a row or two over two; a large work
  alone, on the wall seen first where the order allows it; and 1.5 m of bare wall or more between the groups. The labels hang under the works.
  `src/lib/showroom/grouping.ts` weighs every way to share the works over the walls in the order they come in, by what a curator looks at,
  and takes the best; some walls stay bare, no room does. One room without glass is as small as its works allow, from 5.0 x 6.0 x 3.2 m
  (`SMALL_ROOM`; the opening in its ceiling ends 10 cm short of the lamps' rails, `openingIn()`), and holds 12 works before a second opens (8
  one by one). Each lamp is turned down by what its neighbours' throw on its work. Choosing either way hangs every work anew, those hung by
  hand too: the settings ask first where there are any, and their places come back if the owner switches back before saving. A work moved by
  hand in groups stays, and the others hang in groups round it. A room smaller than the ordinary smallest has no bench, or a visitor would stand too near a large work.
- **A work's own size (D1050)** is `product_variants.width_mm`, `height_mm` and `framed`, typed in the product editor. The room states
  what every variant on sale shares (`showroomFacts().sizes`, `.framed`): a print sold in three sizes states none and hangs by its
  picture's shape, and its own page says which size is which. The label says "50 × 70 cm · Framed", the decimal as the page's
  language writes it (`sizeWords()`); the plaque the size alone. The door's own words promise a size on the wall only where every work
  hung has one. A download has no size. A work whose every variant comes without a frame hangs bare (`ShowroomWork.bare`, the
  engine's `BARE`): no bars, no mount and no glass, its sides a canvas's on its stretcher, in the room and on the still picture,
  whatever frame the look gives the others. The builder's canvas draws the look's frame round every work.
- **The label is the page's, the plaque the room's.** The label's price is drawn by the server as the store shows it; its stock and
  whether it can be bought from here are asked by the door (`/api/shop/tiles`, never cached or prerendered): once as its still picture
  is first seen, and each time the room opens. *Add to cart* is for a product that needs no choice; any other links to its page. The
  plaque painted on the wall names a price only where every shopper is shown the same. Where it hangs under its work, whoever steps up to the
  work has it in view as well (`standpoint()`).
- **A plaque is set as a museum prints one** (`plaques()` in `textures.ts`, the same in both looks): who made the work, heavy, and its title in italics with the year behind it; after a little air
  what it is and how large, and last, smaller and paler, what it costs, written as every price of the store is (`plaquePrice()`, D429); ragged right. A title without a maker comes
  first. A tap on it is a tap on its work (`workAt()`). A room's cards are of one width, 11 to 17 cm, no wider than most of their words need (`plaqueWide()`), and each is as high as its own words
  (`plaqueWords()`). The photoreal look's light is traced with the largest card in every place; the browser draws the cut one in a part of that place, by its upper left corner (`cutCards()` in
  `by-hand.ts`, `cardPlace()`), so new words need no new light. Its shadow, what mirrors it and a sold work's sticker go by its own size. It is board of 1.6 mm, taped
  nearer one end, and stands up to 3.7 mm off its wall at the other, another one on every work (`offWall()` in `glsl/straight.ts`): its shadow is no even line, by day and under a lamp.
- **What a plaque is printed in** (`labelType()`, `label-type.ts`): the store's own typeface (without a bold of its own its heavy line gets more ink: `lacksBold()`); without one the photoreal
  look's, EB Garamond (EB Garamond Project Authors, SIL Open Font License 1.1, `public/showroom/type/OFL.txt`; npm `@fontsource/eb-garamond` 5.3.1, cut to the letters of the languages written in
  Latin ones), upright and italic, 39 kB, and 20 kB more for Polish, Czech, Hungarian, Romanian and Turkish. It is fetched from our own host with that look alone, and the room does not wait for it
  longer than four seconds: until it is there, and for words in letters it does not have (Greek, Cyrillic), the device's Helvetica or its twin. Without Photoreal labels are set as they were
  before it (`setOrdinary()`, D1080): the title first and heavy, then the maker, the work and its price, all of one size and ink. The owner's setting decides (`painted()`), and the labels are
  made anew when it is switched.
- **A work that is sold (D1052)** is one the store's stock calls sold out (`isSold()`). It keeps hanging, with a red sticker
  (`SHOWROOM_STICKER_RED`) under it on the still picture, over its plaque in the room (`Room.setSold()`, one draw for all of them) and
  on its label in place of the stock's sentence. The words are `stickerWords()`: the owner's (`ShowroomBlock.stickerText`, translated
  with the page) or the page's language's word for sold; `sticker: false` hangs none. On Kaizena Flow's own pages the sticker hangs
  too; the stock's own sentence, which is in the store's language, is said only where the label sells.
- **The dates its works can be bought between (D1053)** are `ShowroomBlock.buyFrom` and `buyUntil`, moments in UTC, and hold only for
  a showroom of chosen categories or tags (`blockDates()`): dates on a room of every product would close the whole store. Whether a
  work can be bought is the database's answer, never the page's: `commerce.page_buy_windows()` reads the dates from the published
  page into `pages.buy_windows`, and `commerce.buying_dates()` says for any product whether a showroom with dates lists it and
  whether one of those showrooms' dates holds now. The cart's add, the cart's lines, `placeOrder()`, a quote request and a weekly
  delivery ask it (`WITHIN_BUYING_DATES`), so a work is held wherever it is sold; what the owner sells by hand is not. It is read to
  the shopper in the stock's own statement (`stockAndDatesOf()`): a label, a tile and the product's page say the work's sentence
  (`buyingSentence()`) in place of the button, or the last moment beside it. The door says the showroom's own dates by the visitor's
  clock (`useBuyingState()`), since the page is kept for hours. Moments are written in the store's time zone with the zone's name
  (`momentWords()`). Held is not sold: the stock's facts and the sticker are untouched. A store's own: Kaizena Flow's pages set none.
- **Sold by auction (D1055; in the database so far, S7.1).** A showroom that says `auction` beside an end date and chosen works is an
  auction: there is no table of auctions, and its dates are the dates above. A work becomes a lot with its first bid
  (`commerce.auction_lots`); the lot keeps its country, currency, starting price and end, and never reads the page again. A bid is
  the most its bidder will pay (`commerce.auction_bids.max_minor`): `commerce.place_bid()` takes it under the lot's lock and
  `commerce.replay_lot()` works the lot out from its bids in order, so the higher limit leads at one step
  (`commerce.bid_step()`) over the other's and the earlier of two equal limits wins. A bid in a lot's last three minutes (the
  lot's `soft_seconds`) moves its end three minutes from the bid. A work on auction is bought nowhere else:
  `commerce.buying_dates()` holds it before, during and after the bidding, and while a lot holds it whatever became of the page.
  `commerce.auction_state()` tells a page what such a work stands at, and its asker whether they lead: never a name, never
  another's limit. A bidder's bids are in their export, left with nobody on them by an erasure (`commerce.forget_bidder()`) and
  moved by a merge (`commerce.move_bidder()`). What a bidder keeps to bid is one row a person and store (`commerce.auction_bidders`,
  D1058): where a work they win is sent, and the card saved at Stripe on the store's account as a weekly delivery's is, with when
  they agreed to be charged if they win. The address is in their export and the agreement among their consents; an erasure
  detaches the card and deletes the row; a merge keeps the row with the card and is refused when each account has one; a customer
  with a card is not deleted outright. No page can say `auction` before the builder's switch (S7.5), so none of it is reached
  yet. A store's own: Kaizena Flow's pages hold no auction.
- **A link to one work** is the page's address with `#showroom=<the product's handle>`: it opens the room in front of that work.
- **The store's tags** hear `view_item_list` once, `view_item` for each work stepped up to and `add_to_cart`, with the ids the
  product's own page uses (`showroomFacts().tagIds`), and only in a store that has a tag.
- **A drawing** (an SVG picture, as the demo catalogue's are) may say no size: the still picture gives it room, and the room reads its
  file, gives it a size and hangs it from a `blob:` address of the page's own (`sizedDrawing()`).
- **Less motion.** A visitor who asked for less motion is moved from work to work at once.
- **Words.** A visitor's: `src/lib/messages/{en,nb,sv,da}-showroom.ts` through `showroomText()`, apart from `t()` so only a page with a
  showroom loads them; a language translated by AI takes its `ui:showroom.*` texts. The settings': a catalogue of their own
  (`src/lib/admin-words/showroom-settings.ts`), answered by the editor's own words action when a showroom's settings first open
  (`panelWords("showroom")`).
- **One cached read, no server action of its own.** The platform counts every cached read and every action (the server-reference
  budget, `scripts/route-budget.json`). A showroom has one read, `showroomFacts()`: whether the room opens, its pictures' shapes,
  the ids its store's tags take and its works' own sizes. A new fact joins it; a new word for the settings joins their catalogue.
- **The builder's first scripts carry the lists alone.** The page model reads `src/lib/showroom-choices.ts` (the names a setting
  takes, the limits, `showroomList()`); the still picture's tables and what the room is handed are `src/lib/showroom.ts`, which only
  the showroom's own parts load.
- **The platform.** On Kaizena Flow's own pages a showroom hangs a chosen store's works (`ShowroomBlock.from`), as a product grid
  there shows a store's products, and sells nothing: Kaizena Flow has no cart of goods. It needs no extension there.

## 3. Where it is

| File | What |
|---|---|
| `src/lib/showroom-choices.ts` | Pure: what a page keeps (`ShowroomLook`, the names its settings take, its limits) and `showroomList()` |
| `src/lib/showroom.ts` | Pure: the three rooms, the work the room is handed, the still's colours |
| `src/lib/showroom/` | The engine: `hanging.ts` (the plan), `arrival.ts` and `arrival-ordinary.ts` (where a visitor comes in), `gait.ts` (how a visitor moves), `room.ts` (`createRoom()`, Three.js) with `room-base.ts` (what a room is made of) and `room-build.ts` (its walls and its hanging), `textures.ts`, `shaders.ts`, `pictures.ts` |
| `src/lib/showroom/solid.ts`, `breaks.ts`, `light-map.ts`, `light-job.ts`, `opening.ts` | The photoreal look's room as solid pieces, what breaks its plain box, their places on the sheets of light, what the tracer is told, and how a room is opened, the same on the server and in the browser (D1080) |
| `src/components/showroom-ahead.ts`, `src/lib/showroom/early.ts`, `files.ts` | What a photoreal room needs, fetched at its door, and held until the room asks for it |
| `src/lib/showroom/photo-room.ts`, `photo.ts`, `photo-look.ts`, `photo-shaders.ts` with its parts in `glsl/`, `rays.ts`, `straight.ts`, `public/showroom/photo/` | The photoreal look in the browser: whether the room may have it, its drawing, and the light it works out itself, fetched only with a light |
| `src/lib/showroom/photo-kinds.ts`, `programs.ts`, `lots.ts` | What the look's graphics programs are made for (a room without slats gets none that knows them), which of its pieces are drawn with which (`groupOf`, `paintsOf`), and their making beside the page: what the look needs first, what follows mirrors next, those of the pictures at rest last. `photo-kinds.test.ts` holds how long they may be, `programs.test.ts` and `lots.test.ts` their order |
| `src/lib/showroom/photo-plan.ts`, `pace.ts`, `sharpness.ts` | How many dots, looks and pictures the look draws on a phone and a computer, what that takes of the graphics card's memory (`photo-plan.test.ts` holds it), and the pace of a walk |
| `src/lib/showroom/bench.ts`, `bench-oak.ts`, `services/light/leather/` | The photoreal look's benches as they are seen: their round meshes, the light they take from the flat pieces that stand in for them, and how the picture of the leather is made (`bench.webp`) |
| `src/lib/showroom/photo-sky.ts`, `photo-garden.ts`, `glass-light.ts` | What is seen through the room's glass, live under the picture at rest: the clouds over the roof, the living garden behind the windows as a lens has it, and the sun the windows let in |
| `src/lib/showroom/glass-pieces.ts`, `garden-site.ts`, `outside-pieces.ts` | The same room's glass on the garden as solid pieces: its panes, joints and blinds, where the garden lies, and what stands outside for the tracer |
| `services/light/`, `.github/workflows/light.yml` | The light tracer: Blender's Cycles in a function on Modal, installed by CI, which also traces three of the rooms of `looks.json` with it. Run by hand on a branch, the workflow installs nothing: it traces the rooms it is told with that branch's tracer (artifact `light-sample`) and draws the views it is given with that branch's code, a machine for each (`page/`, artifacts `drawn-*`): how the look is held against photographs |
| `src/server/showroom-light.ts`, `showroom-light-jobs.ts` | Which light a page's room has, and having it worked out, followed and dropped |
| `src/lib/showroom/room-finish.ts`, `room-timed.ts` | The owner's finishes on the room's materials (walls, ceiling, works, floor, frames); the smoothness reading's own timings |
| `src/lib/showroom/made.ts`, `framing.ts`, `frame-rings.ts`, `glsl/frames.ts`, `src/lib/showroom-frames.ts` | *As it suits each work*: what a product says of its work, the frame that suits it, and that frame drawn in the ordinary look and in the photoreal one |
| `src/lib/showroom/room-glass.ts` | What a room's glass asks of it (D1070): where the garden lies (`gardenSite()`), which of it is in view, and the blinds |
| `src/lib/showroom/room-garden.ts`, `photographed/`, `public/showroom/photographed/`, `services/light/outside/` | Which garden a room has and how it comes; the photographed ones (D1080), a chunk of their own; their pictures; and how those are made |
| `src/lib/showroom/garden.ts`, `garden-layout.ts`, `garden-plants.ts`, `garden-birds.ts`, `garden-shaders.ts`, `public/showroom/garden/` | The garden outside (D1069) and its pictures: a chunk of its own, fetched only by a room with glass |
| `src/components/showroom-section.tsx` | The server's part: the works, the prices, the door and the list |
| `src/components/showroom-door.tsx`, `showroom-still.tsx` | The door on the page and its still picture |
| `src/components/showroom-room.tsx` | The room over the page: the dialog, the label, the keys, the tags |
| `src/server/showroom.ts` | `showroomFacts()`: whether the room opens, the pictures' shapes, the tags' ids, the works' sizes |
| `src/lib/buying-dates.ts`, `src/components/buying-state.ts` | Pure: the dates' shapes, sentences and moments (D1053); the door's clock |
| `supabase/migrations/20261218202633_auction_bidding.sql`, `src/db/auction.test.ts` | The database's functions of an auction, and what holds them (D1055) |
| `src/server/product-conditions.ts`, `catalog.ts` | `WITHIN_BUYING_DATES`, asked wherever a work is sold; `stockAndDatesOf()`, the dates read with the stock; `datesSentence()`, their words, loaded only for a product with dates |
| `src/components/admin/product-editor.tsx` | A variant's width, height and frame, under its details (D1050) |
| `src/components/admin/showroom-fields.tsx`, `showroom-stand-in.tsx` | The builder's settings and its canvas |
| `src/components/inline-edit/showroom-customise.tsx`, `src/server/page-showroom-edit.ts`, `src/app/api/platform/editor/showroom/route.ts` | *Customise* inside the room on the live site, for staff: the panel, what it may save and the route between them (D1067) |
| `src/components/inline-edit/showroom-arrange.tsx`, `src/lib/showroom-arrange.ts`, `src/components/admin/showroom-arrange-room.tsx` | Hanging the works by hand (D1068): the tool, what it computes, and the room the builder opens it in |
| `src/server/showroom-works.ts` | The works a showroom hangs, read once for the page and for the builder's room (`showroomHung()`, `showroomRoomData()`) |

## 4. Steps

| Step | What | Migration |
|---|---|---|
| S1 | The component, the room, the label, the list, the builder's settings and canvas, Kaizena Flow's own pages, the extension's row (not offered) (D1047) | `bright_vector`, `showroom_extension` |
| S2 | Artwork size on products: width, height and framed or not, on the label, the plaque and the wall, and named in the door's words; a work without a frame hangs bare (D1050) | `colossal_madame_web`, `validate_variant_size`, `copy_variant_size` |
| S3 | The extension offered: €29 a month, €19 founding, in the Everything bundle and the Advanced and Plus plans; the marker in the builder's palette, the landing page (a draft) and the help article (D1063) | `showroom_offered` |
| S4 | The AI manager hangs a collection: a showroom is one of the page studio's designs, added by `edit_page` or planned by `build_page`, its heading and words written only from the works that hang (D1066) | none |
| S5 | Dates the works can be bought between: outside them the room stays open to look at, and the cart and checkout refuse the works wherever they are found (the owner, 18 December 2026; D1053) | `page_buy_windows_fn`, `overjoyed_lethal_legion`, `buying_dates_fn` |
| S6 | A sticker on a work that is sold, in the owner's own words ("Bought", "Acquired"); it keeps hanging, and how many there are to sell is its stock (the owner, 18 December 2026; D1052) | none |
| S7 | A true auction: bids from the label, the highest bid beside the work. A bidder is signed in with a card kept, and the winner is charged when it ends (the owner, 18 December 2026), in five parts: | |
| S7.1 | The database: lots, bids as limits, the three minutes, the hold on the works, what a page is told, a bidder's bids in the privacy tools. Nothing reaches a visitor yet (D1055) | `mighty_nextwave`, `auction_bidding` |
| S7.2 | What a bidder keeps: the table of a card and a delivery address, and a person's rights over it (export, erasure, merge, delete). No page saves a card yet (D1058) | `glamorous_kylun` |
| S7.3 | Bidding in the storefront: the Bidding page under My account, where the card and the address are kept, changed and removed (D1059); the bid from the work's own page, the highest bid beside the work on its label, tile and page, the email to a bidder who is outbid (D1060) | none |
| S7.4 | Ended lots settled: the winner's order at the winning bid, the charge, a pay link when the card fails, the work let go when nobody pays (D1061) | none |
| S7.5 | The builder's switch, open bidding or hidden limits chosen by the owner, and the owner's screen of lots and bids: take out a bid, start a work's bidding again (D1062) | none |
| S7.6 | Bidders emailed when the store takes out their bid or starts a work's bidding again; the Auction badge on orders an auction made (D1064) | none |
| S8 | *Customise* inside the room on the live site: staff who may change the page's website set the room's look where they stand, see each choice at once and save it to the published page, without the builder; on a store's own domain through the editing pass (the owner, 21 December 2026; D1067) | `black_molten_man` |
| S9 | The works hung by hand: each dragged to its place and pulled to its size on the wall, or set by its fields, from *Customise* inside the room on the live site and from *Arrange on the walls* in the page builder; *Hang them all evenly again* gives the hanging back to the room (the owner, 21 December 2026; D1068) | none |
| S10 | Glass on a garden outside: the first room's right-hand wall as a window, a corner window by the door on each side, each by itself and off until switched on; the season, blinds at the window wall, and a clear or tinted roof (the owner, 21 December 2026; D1069) | none |
| S11 | The second room's own glass: its right-hand wall as a window and a corner window at its far end on each side, each by itself; one garden along the whole house, one season and one set of blinds (the owner, 21 December 2026; D1070) | none |
| S12 | Blinds of their own at the corner windows, hung and turned apart from the window wall's, in the same cloth; and the passage's lacquer mirrors a corner window's garden (the owner, 22 December 2026; D1072) | none |
| S13 | A sky of three layers of cloud that form and fade, a skylight of real glazing bars, and *None: a stretched canvas* among the frames (the owner, 22 December 2026; D1074) | none |
| S14 | Heaped clouds with height, seen from the side at a slant; the small high clouds as separate cloudlets that come and go one by one; and what a canvas's sides show: the picture, white or black (the owner, 22 December 2026; D1076) | none |
| S15 | The works' labels beside them or under them: under, works that belong together hang 2 cm apart; and the list of the same works under the door switched off, with a link on the door that shows it (the owner, 22 December 2026; D1077) | none |
| S16 | Works sold as a set: a bundle of works that hang in the room is offered on each one's label, beside the work or in its place where the bundle sells them only together (the owner, 22 December 2026; D1078) | additive (`products.bundle_together`, `sold_together()`, `buying_dates()`) |
| S17 | A set of works auctioned as one lot, its bundle's own: one highest bid, one winner, one order line; the works take no bids of their own and are held with it (the owner, 22 December 2026; D1079) | additive (`auction_sets()`, `auction_windows()`, `buying_dates()`) |
| S18 | The photoreal look: the light traced on Modal for each saved room, the switch *Photoreal*, and the room drawn with it (the owner, 23 December 2026; D1080). Step 1: concrete floors, plain ceilings, no windows. Step 2: every floor, wall, ceiling, frame, canvas and passage. Step 3: the roof's sky with clouds that drift, mirrors, windows and blinds, and phones | `friendly_sersi`, `showroom_light_bucket` |

S18's tests: `src/lib/showroom/solid.test.ts` (the room's pieces, their light's places and what a ray meets), `src/lib/showroom.test.ts` (the
switch and how a page keeps it), `src/server/showroom-light.test.ts` (which choices change the light, that every one has a light, the pictures' shapes),
`src/server/showroom-light-jobs.int.test.ts` (asked for, handed over, followed, tried again, the day's limits, dropped),
`src/db/showroom-lights.test.ts` and `e2e/signed-in/showroom-photo.spec.ts` (switched on in the room, saved, the light that comes by
itself, and a visitor's room).

S8's tests: `src/server/page-showroom-edit.int.test.ts` (who may, each refusal, the draft that follows or keeps its own, the version,
the audit), `src/app/api/platform/editor/showroom/route.test.ts`, `src/db/page-version-kinds.test.ts`,
`e2e/signed-in/showroom-customise.spec.ts` (the owner's whole round in the room, a phone, a Read-only member, a visitor who fetches
neither the script nor the route) and `e2e/showroom-customise-hosts.spec.ts` in CI's `hosts` job (the chip's press, the pass and the
return into the room on a store's own host).

S9's tests: `src/lib/showroom/hanging.test.ts` (the plan with works hung by hand), `src/lib/showroom-arrange.test.ts` (the tool's
arithmetic), `src/server/page-showroom-edit.int.test.ts` (the hanging saved with the look, left, taken away and refused) and
`e2e/signed-in/showroom-arrange.spec.ts` (a work dragged, pulled by a corner and set by its fields in the room, saved and hung
evenly again; the builder's room: Cancel, Done, published, and evenly again from the settings).

S17's tests: `src/db/auction.test.ts` (when a set is one lot, a running lot over a changed setting, sets that share a work, another
store) and `src/server/auction-settle.int.test.ts` (bids on a set, its works held, the winner's one line and the stock of each work).

S16's tests: `src/db/buying-dates.test.ts` (a bundle through its parts: dates, an auction, sold only together, another store),
`src/server/buying-dates.int.test.ts` (the cart, the tile, `placeOrder()`, the room's facts and the words), `src/server/bundles.int.test.ts`
(the editor's save), `src/lib/showroom.test.ts` (which sets a label offers) and `e2e/showroom.spec.ts` (both ways, on a computer and a phone).

S15's tests: `src/lib/showroom/hanging.test.ts` (works put on one spot settle a plaque apart, and 2 cm apart with the plaques
under them; the plan says its limits), `src/lib/showroom-arrange.test.ts` (the tool keeps a work within the plan's own limits),
`src/lib/showroom.test.ts` (the names, the schema, a room set to and from them, where a plaque hangs), `e2e/showroom.spec.ts` (a
showroom whose list is off: the door alone, the link, and the list unasked where the room cannot be shown) and
`e2e/signed-in/showroom.spec.ts` (the builder's two settings).

S14's tests: `src/lib/showroom/sky.test.ts` (the heaps' height is the code's, and the shader asks how small a dot is only at the
top of `skyClouds`), `src/lib/showroom.test.ts` (a canvas's sides by name: the room's own names, the schema, a room set to and from
them) and `e2e/signed-in/showroom.spec.ts` (the builder's choice).

S13's tests: `src/lib/showroom/sky.test.ts` (the shader's clouds stand where the code's do, they form and fade, the room opens
with the sun out), `hanging.test.ts` (a frameless canvas hangs at the work's own size) and `src/lib/showroom.test.ts` (the still
picture without a frame).
S10's tests: `src/lib/showroom/hanging.test.ts` (no work on glass, each corner by itself, where to stand to look out),
`src/lib/showroom.test.ts` (the names are the room's, the schema, `withGlass()`, a room set to and from a look with glass) and
`e2e/signed-in/showroom-glass.spec.ts` (a room without glass fetches no garden; a corner by itself, the window wall with
blinds, the season and a tinted roof, saved), `e2e/showroom.spec.ts` (a visitor's room saved with glass opens on its garden) and
`e2e/signed-in/showroom.spec.ts` (the builder's switches, published). The two that draw the garden keep a small page and few
steps: the test browser draws in software, which costs by the dot (ci-red #184). For the same reason a room draws nothing by
itself that takes long: the sharper picture at rest keeps to `REST_MOST`, and the clouds and the garden stand still on a device
that takes longer than `LIVE_MOST` over a picture. The signed-in specs that open the room are three files and not one
(`showroom-customise`, `showroom-arrange`, `showroom-glass`, sharing `e2e/signed-in/showroom-room.ts`), so two workers share
them, and the test that draws the garden is alone in its file: no room opens in a browser that has just drawn the garden. Their
tests have their limit from the start (`ROOM_TEST_MS`, `test.describe.configure()`), not only from their body: on a slow runner a
browser that has just drawn a room took over 30 seconds to hand the next test its context, the test failed before it began, and
the job ran out of its 25 minutes trying it again (ci-red #185). The job's limit is 35 minutes since: it stops a run that hangs.

S11's tests: `src/lib/showroom/hanging.test.ts` (the second room's plan is the first room's in a mirror: nothing on its glass,
each corner by itself, where to stand), `src/lib/showroom.test.ts` (`SHOWROOM_GLASS_BY_ROOM`, `withGlass()` with either room's
window wall, the schema) and `e2e/signed-in/showroom.spec.ts` (the builder's switches for the second room, published). The
engine's pictures of looks that existed before were compared with the released engine's, dot for dot; the new looks were looked at.

S12's tests: `src/lib/showroom.test.ts` (`withBlinds()`, `hasCornerWindow()`, `blindsHang()`, the corner windows' blinds going
with the last corner window, the schema, a room set to and from a look with them) `e2e/signed-in/showroom.spec.ts` (the
builder's switch and slider, published) and `e2e/signed-in/showroom-glass.spec.ts` (the switch in *Customise* inside the room,
offered with a corner window, saved beside the window wall's). The engine's pictures with the switch off were compared with the released engine's, dot
for dot; the blinds and the lacquer's mirror were looked at, in both rooms, beside a window wall, by day and at dusk. The same
day the owner found the lacquer without the corner blinds: they were hung in the panel, on a room already up, and nothing asked
for the lacquer's picture again (`retakePassage()`). Hung, turned, recoloured and taken down on a room already up, the lacquer now
follows; the mirror floor and ceiling, drawn each frame, always did.

Later: objects on plinths, AR, room styles sold as designs, sound; a size chosen on the label for a print in several, and the size on
the product's own page, in the product file and from the AI manager's product tools.

## 5. Still open

1. ~~The price, and which plans include it.~~ Settled 19 December 2026 (D1063): €29 a month, €19 founding, in the Everything bundle and
   Advanced and Plus; the platform admin changes any of it at Platform → Plans → Extensions.
2. The landing page `/showroom` is a draft: the owner publishes it, and adds it to the menu's *Sell* column and the footer if wanted.
