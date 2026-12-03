# Grand Theft Perth: what separates the demo from a AAA open-world game

The gap analysis behind the November 2026 pass. Each row says what a AAA open-world game (GTA V/VI as the
reference) does, where the demo stood before this pass, what changed in this pass, and what is still left.
"Left" items are either out of scope for a one-mission browser demo or need assets that a procedural pipeline
cannot make well.

## 1. Mission design and readability

| AAA does | Before | This pass | Left |
|---|---|---|---|
| Every mission has an always-visible objective line and a step list | One objective string, easy to miss | Objective line pops in on every change, and a "THE ZOO RUN" checklist card shows the four steps with the current one highlighted | Voice-over lines |
| A world marker shows where to go | Mini-map blip only | Yellow light column with a pulsing ground ring at the next goal, hidden once you're there | |
| Each mission teaches a different core verb, with a reason to care | Board ferry, then berth = win | A four-minute race to save the world from KEVIN, a rogue BBQ AI: run to the jetty, hijack the ferry (F), a boat chase with a helicopter, then steal a car on Mends St to reach Perth Zoo before the clock runs out | Shooting |
| Escalation mid-mission | Fixed 2 stars | Halfway across, the response jumps to 3 stars and POLAIR takes off (scanner message) | |
| Win and lose screens | Small banner | WORLD SAVED with the time to spare and a time bonus, or KEVIN WINS and a fresh run | A cinematic camera at the Zoo gates |

## 2. Wanted system

| AAA does | Before | This pass | Left |
|---|---|---|---|
| Five-star scale | Capped at 2 | 1 to 5 stars. Being seen while wanted builds heat (40 s adds a star, up to 4). Ramming a cruiser or running down an officer adds a star, up to 5 | |
| Helicopter at 3+ stars | None | Police helicopter with rotor audio and a night searchlight. It searches from the last sighting in a widening spiral, so you can outrun it or hide under shop awnings, verandahs, the BP canopy and the Connect South canopies. Marksman fire at 4+ stars | |
| Escalating ground response | One car | Car counts 1/2/3/5/6 by star level. Cops fire from cars at 3+, ram harder at 4+, and roadblocks go up ahead of you at 4+ | SWAT-style vans at 5 stars |
| Search phase you can win | Timer only | Line of sight from every unit and the helicopter. Stars flash while you're unseen, and the search clears after 12 s + 6 s per star | |

## 3. World fidelity (South Perth)

| AAA does | Before | This pass | Left |
|---|---|---|---|
| Recognisable real streets | Mends St was dark boxes and blank lit walls | One- and two-storey painted shops with shopfronts and awnings. Named signs come from OpenStreetMap (The Good Grocer, Priceline, Atomic, La Patisserie, Gogos, Geláre, Roj Kebabs and about 30 more), in plain lettering without company logos | Interior props behind the glass |
| Landmark buildings | Windsor Hotel was a box | Windsor Hotel (1898): tuck-pointed red brick, a two-storey verandah on cast-iron posts with capitals and iron lace along both street fronts, a gable over each entrance, and the name on the parapet | The truncated corner and its gable |
| Everyday places | No BP | BP on the Mill Point Rd corner: canopy, pump islands, console shop and price pylon | |
| Skyline | Civic Heart at 113 m (OSM levels) | 147.5 m and 74 m towers as built | |
| Public art in the right place | Meerkats beside the lizard | Five at the river wall by the jetty, two on the seat west of the numbat, three on the long bench outside Southshore (as in the City's art inventory). Russell Sheridan's family of three emus east of the canopies | |
| Street life and lighting | A dark, bare street | Plane trees and kerbside parking along both sides, lamps on both kerbs, lit fascia signs, awning downlights, and the fairy lights the City strung through the Mends St trees in 2026 | Pedestrian density |

## 4. Rendering

| AAA does | Before | This pass | Left |
|---|---|---|---|
| Clearcoat car paint with flake, real glass and tyre rubber | One material per car | Height and albedo split per car: glass, rubber, and paint with metal flake and clearcoat | Wheel AO decals |
| River colour true to place | Blue-green sea | Tannin-brown Swan River absorption and scatter, so it reads as blue only where it reflects the sky | |
| Stable surfaces | Flickering white patches on the Mends jetty walk | Found the cause: the river-wall coping sat at exactly the deck height under the jetty and z-fought with it. The coping now drops out of sight under any deck. The jetty deck sections no longer overlap. Separately, the sun's direct light fades over the last few degrees above the horizon, low-sun shadows soften, and the sun hands over to the moon without sweeping across the sky | Cascaded shadow maps |
| Believable trees | Blob canopies | Painted leaf-sprig textures for gums and plane trees, drooping peppermints | Photogrammetry or SpeedTree-class models |
| No typographic tells | En and em dashes in UI text | None left in the shipped build | |

## 5. Scope control

The demo only lets you go where it is finished. KEVIN's cordon (src/zone.js) closes the city: ROAD CLOSED barricades across every road out, temporary fencing between them and a buoy line on the river. You can still see all of Perth past them. Traffic queues at the closures, side jobs only use places inside, and the minimap dims everything outside.

## 6. Out of scope for this demo

- Rigged photoreal characters. Tripo can make static meshes, but they arrive unrigged. The current Rocketbox characters are already rigged and animated, so swapping would cost animation quality.
- Voice acting, licensed radio, a cutscene pipeline.
- Interiors you can walk into.
- Multiplayer.
