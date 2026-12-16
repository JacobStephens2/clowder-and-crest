# Guild room art

The built-in OpenAI image generator produced four original backgrounds. Each prompt combines the shared art direction below with one scene description. The game adds cats, player furniture and controls at runtime. Both guild layouts and the walkable rooms use the same WebP files.

The source illustrations were encoded with `cwebp -q 94 -m 6 -sharp_yuv -resize 688 300`. New artwork needs a new filename so the offline cache picks it up.

## Shared art direction

```text
Use case: stylized-concept. Asset: a single original background plate for Clowder & Crest, a medieval cat guild game. Generate a very wide 2.35:1 panoramic landscape. Full bleed to all four edges. Classic 16-bit pixel art point-and-click adventure, drawn by a master pixel artist at an effective resolution of about 480 x 205 pixels. Clearly chunky square pixels, clean stair-step contours, clusters of flat tones, deep ink outlines, charming handcrafted details and exquisite lighting using bands of colour, only 28 shades or so. No anti-alias, no blur, no painted gradients, no faux pixel grid, no modern 3D. Simple and atmospheric.
Composition is a stage for cat sprites to be added later. Facing the back wall square on, slight downward view so we see plenty of floor. Wide shot, strong horizontal composition. Wall and storytelling props occupy the upper 55 percent. Leave the lower 45 percent a wide uninterrupted playable expanse of quiet medium-dark floor with very restrained detail all the way to the bottom. Important shapes around the center and middle thirds. No people, no cats, no other creatures, no lettering, no numbers, no logo, no interface, no frames/borders, no black margins, no text of any kind.
```

## The Lean-To

[View guild-lean-to.webp](../public/assets/sprites/scenes/guild-lean-to.webp)

```text
Scene: UNDER a shabby timber lean-to behind the grain market at the edge of a late medieval English town, a stray cat's first precarious home. We are close inside a small makeshift outside shelter in a quiet back yard, looking under the very distinctive low sloping, weather-beaten, patched ocher canvas roof, lashed to crooked rough posts with rope. Its ragged eaves and angled beams frame the top. Left, a small warm glowing brass lantern hangs from the main post over tied grain sacks and a little abandoned nest made of straw with a scrap of red plaid cloth. Behind them stacked timber planks against a mottled old stone granary wall with ivy. To the right a gap in the shelter opens on a cool tranquil misty dawn beyond a low crooked wooden yard fence, distant silhouetted rooftops and a single charming windmill far away against a strip of peach and lavender sky. Honey light pools beneath the lantern onto a simple dark earthen floor scattered with a few golden straw wisps. No street, no rows of houses. Strong silhouettes, simple rustic details, humble and intimate. A warm little island in the blue-green shadows of early morning.
```

## Kitchen & Pantry

[View guild-kitchen.webp](../public/assets/sprites/scenes/guild-kitchen.webp)

```text
Scene: a warmly lit working guild kitchen and pantry in a late medieval English timber hall, inviting firelight, rich copper and deep umber, garnishes of sage green. Large arched stone cooking hearth set into the back wall just LEFT of center, lively golden fire under a hanging black iron stew pot, a stack of cut logs. A hanging braided string of garlic and dried herbs, simple gleaming copper saucepans hang on hooks against chestnut beams. At right, an unmistakable pantry of dark wooden shelves with neatly arranged warm glazed ochre ceramic jars with sunny blue lids, bread loaves and a handful of bright red apples in a basket, soft light filtering through a tiny diamond-paned window over a narrow counter. Counters and shelves stay against the back wall. Lower half is an empty open expanse of warm dark terracotta flagstone tile floor. No foreground table. Strong simple readable silhouettes, a cozy place to return to.
```

## Operations Hall

[View guild-operations.webp](../public/assets/sprites/scenes/guild-operations.webp)

```text
Scene: the operations hall of a medieval cat guild in a small English town. A distinctive blue, deep teal and antique gold planning chamber with a slate-blue stone back wall and a central giant warmly lit tan parchment MAP OF THE WINDING RIVER TOWN pinned on a broad wooden board, tiny bridges, blue river, roads and two red pinheads, completely wordless. A narrow dispatch desk directly below it with a single open ledger, ivory quill and a rolled scroll tied with red ribbon. Left, tall arched leaded gothic window looks out into twilight blue with a crescent moon. Right, slender deep teal hanging swallowtail pennant with a gold diamond and a shelf of rolled scrolls, a small table lantern, warm light on the parchment. No weaponry, no kitchen details. A calm place of plans and mystery. Lower half a great open expanse of dark desaturated polished navy oak plank floor, completely clear, no rugs or objects. Expressive recognizable graphic shapes.
```

## Sleeping Quarters

[View guild-sleeping.webp](../public/assets/sprites/scenes/guild-sleeping.webp)

```text
Scene: the quiet sleeping quarters of a cat guild in a cozy late medieval English hall, a secure home at last. Distinctive mauve-grey stone back wall with aged timber framing and a handsome closed round-topped oak door in the middle with two dark strap hinges. Left of center a tall small arched window looking out at a pale luminous full moon high over the rooftops in a periwinkle night sky, two pulled-back wine-plum curtains. A thick long wooden built-in bench low against the back wall beneath the window, with sleeping nooks made from plump patchwork quilts and tiny pillows in plum, faded blue and burgundy and a wicker sleeping basket. Right of center a small hanging candle lantern glowing golden beside a wooden shelf with neatly folded wool blankets, a trailing green vine and a second snug cushioned sleeping bench. Pools of golden candlelight and dreamy lavender moonlight. Lower part empty open muted dusty violet stone flagstone floor, quiet and simple with no clutter. No human-scale beds. Lovely still intimate atmosphere, soft lambent glow, a warm and well loved place for the guild to sleep. Strong, readable shapes.
```
