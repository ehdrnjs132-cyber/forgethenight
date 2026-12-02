// The 왕성 잠입 world map (user 2026-12-01: "1-1…1-4 각각의 점들로 이런 스타일의 스테이지 월드맵", two pixel-art
// castle-valley references). No text in the picture: the stage dots and names are drawn in code.
//   npx.cmd tsx tools/art/gen-worldmap.ts world1      → art-samples/worldmap_world1.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const PROMPTS: Record<string, string> = {
  world1:
    'Detailed 16-bit pixel art landscape painting, tall vertical composition, at golden dusk with dramatic purple clouds. ' +
    'At the very bottom, the foreground: a small blacksmith forge hut with a glowing chimney at the start of a winding dirt road. ' +
    'The road winds upward through a cosy village of red-roofed cottages (lower third), then through a busy village market square with colourful stalls and tents (middle), ' +
    'then up to a massive stone castle gate with a drawbridge and towers set into a high castle wall (upper middle), ' +
    'and behind the wall at the top a huge dark gothic royal castle with many spires on a rocky mountain, one glowing golden treasury tower. ' +
    'Forested hills and mountains on the sides, torches along the road. The four places (village, market, gate, castle) are clearly separate along the road, from bottom to top. ' +
    'Rich colours, crisp pixel clusters, painterly retro game key art. No text, no letters, no numbers, no characters, no UI.',
};

// the whole kingdom (2026-12-01, user: "40 스테이지, 드래그·확대할 만큼 큰 왕국 대륙맵"): 10 regions, 4 stages each,
// from the forge's village in the south-west corner to the royal capital in the far north, reached through
// the secret passage
PROMPTS.kingdom =
  'A huge detailed fantasy kingdom continent map, seen from high above at a slight tilt, painted like a richly illustrated 3D game world map, ' +
  'with ten clearly different regions along one long winding route: ' +
  '(1) bottom-left: a small farming village with red roofs and a tiny glowing blacksmith forge, ' +
  '(2) a dark pine forest, (3) a misty river delta with wooden bridges and swamps, (4) rocky hills with old mine entrances and tunnels, ' +
  '(5) a dry red canyon badland, (6) snowy frozen peaks with a frozen lake, (7) a smoking volcanic wasteland with lava rivers, ' +
  '(8) a grand cathedral city with white towers, (9) enormous fortified castle walls with gatehouses ringing the capital, ' +
  '(10) at the top centre: a gigantic dark royal palace with golden spires on a mountain, glowing ominously. ' +
  'A faint glowing dotted underground tunnel line runs beneath the land from the village to the palace (the secret passage). ' +
  'Rivers, coastline and sea around the edges, roads, little landmark buildings, clouds at the corners. ' +
  'Rich colours, crisp detail that stays sharp when zoomed in. No text, no letters, no numbers, no labels, no UI, no characters.';

// the same kingdom as a tall aerial view (2026-12-01, user's reference: a photo-like aerial valley with the
// castle on the mountain at the top): phones drag up from the forge at the bottom to the palace
PROMPTS.kingdom_tall =
  'Breathtaking aerial view of a vast fantasy kingdom seen from very high above, tall vertical composition, painterly semi-realistic matte painting, ' +
  'soft golden daylight, light clouds drifting at the edges. A long winding river and road lead from the bottom to the top through ten distinct lands: ' +
  'at the very bottom a tiny farming village with a small blacksmith forge among patchwork fields, then a dark pine forest, a misty river delta with bridges, ' +
  'rocky hills with mine entrances, a red rock canyon, snowy frozen peaks with a frozen lake, a smoking volcanic valley with lava, ' +
  'a large white cathedral city, huge fortified walls ringing the capital city, and at the very top a gigantic royal castle with golden spires on a great mountain. ' +
  'Every land clearly separate from bottom to top, many small towns, farms and forests, sharp detail that stays clear when zoomed in. ' +
  'No text, no letters, no numbers, no labels, no UI, no characters.';

// a straight top-down hand-drawn atlas page (2026-12-01, user: "위에서 쳐다보는 느낌, AI 티 안 나게"): an original
// continent, inked and watercoloured on old paper; the place names are written in code, not in the picture
PROMPTS.kingdom_atlas =
  'An antique hand-drawn fantasy atlas map of an original kingdom, viewed straight from above (orthographic top-down), tall vertical page. ' +
  'Traditional cartography: fine brown ink linework with soft watercolour washes on aged cream parchment, subtle paper grain, slight stains and worn edges, ' +
  'muted natural colours, restrained and hand-made, like a real printed map from an old book. ' +
  'One long continent of an original, irregular shape filling the page, surrounded by sea drawn with fine wave hatching and a few small sailing ships. ' +
  'Ten distinct lands from the far south to the far north: farmland with a small village in the south, a dark pine forest, a marshy river delta, ' +
  'hills with mines, a red-ochre canyon desert, white snowy mountains drawn as little hatched peaks, a dark volcanic land, a large walled cathedral city, ' +
  'a ring of great fortress walls, and in the far north a royal capital with a castle drawn as a small detailed ink illustration. ' +
  'Forests drawn as many tiny trees, mountains as small shaded peaks, rivers as thin blue lines, roads as faint dotted lines, tiny town and castle icons. ' +
  'A decorative compass rose in one corner and an ornamental border. No text, no letters, no words, no numbers, no labels, no legend.';

// B's look from higher up (2026-12-01, user picked B "이런 느낌" + "위에서 쳐다보는 느낌"): the same rich illustrated
// style, seen almost straight down so the stage dots sit well, wide, the route running across the land
PROMPTS.kingdom_top =
  'Redraw the reference fantasy kingdom map in the same rich illustrated style and the same ten lands, but seen from much higher, ' +
  'almost straight top-down (a slight tilt only), as a wide landscape map. The land lies flat like a real map: ' +
  'the farming village with the glowing blacksmith forge in the bottom-left, then the pine forest, the misty river delta with wooden walkways, ' +
  'the hills with mine entrances, the red canyon, the snowy peaks with a frozen lake, the volcanic land with lava, the white cathedral city, ' +
  'the great ring of castle walls, and the dark royal palace with golden spires in the top-right. ' +
  'One clear winding road and a faint glowing underground tunnel line link them all in order. Coastline and sea around the edges. ' +
  'Natural, slightly softer colours, hand-painted texture, crisp small details. No text, no letters, no numbers, no labels, no UI, no characters.';
// a photo-like aerial view (2026-12-01, user's reference: a long kingdom of towns and white palaces between a cliff
// and the sea, seen from a hilltop path)
PROMPTS.kingdom_real =
  'Breathtaking photorealistic aerial view from very high above of a long narrow fantasy kingdom stretching into the distance, tall vertical composition, ' +
  'natural daylight, deep blue sea along the right side with surf breaking at the foot of towering sea cliffs, a huge sheer rock cliff wall on the left. ' +
  'From the bottom to the far top, many lands one after another: green farm hills with a small village and a blacksmith forge at the bottom, a pine forest, ' +
  'a river delta, hills with mines, a red rock canyon, snowy peaks, a smoking volcano, a dense red-roofed city with a white cathedral palace, ' +
  'great fortress walls, and at the far distant top a giant white royal palace on a mountain. A winding road links them all. ' +
  'Realistic matte painting, real-world textures and light, not cartoonish. No text, no letters, no numbers, no labels, no UI, no people.';
// E's layout in the game's own painting style (2026-12-01, user: the morning/dusk kingdom screen "그림체는 이걸로
// 뚜렷하게"): crisp hand-painted game art, purple-gold dusk sky, warm glowing windows
PROMPTS.kingdom_game =
  'Redraw the first reference image (a tall aerial view of a long kingdom between a huge rock cliff on the left and the sea on the right, ' +
  'from a village with a blacksmith forge at the bottom, through a pine forest, a river delta, hills with mines, a red canyon, snowy peaks, a smoking volcano, ' +
  'a walled cathedral city and fortress walls, up to a royal palace on a mountain at the very top) with the same layout and lands, ' +
  'but in exactly the art style of the second reference image: crisp hand-painted fantasy game background art with clean defined shapes and clear outlines, ' +
  'warm purple, pink and gold dusk sky, glowing warm windows, braziers and lanterns, carved stone with gold trim, clear readable silhouettes, sharp and vivid, not blurry. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// nine lands (2026-12-02, user: "8 대성당 도시는 없애 줘, 총 9스테이지" and the 상성 rule — each land from 3 on is
// held by foes of one element, only the counter weapon bites; never shown, so the land's look is the only clue)
PROMPTS.kingdom9 =
  'Redraw the first reference image as the same tall aerial view of one long kingdom between a huge rock cliff on the left and the sea on the right, ' +
  'in exactly the same crisp hand-painted fantasy game art style and purple-pink-gold dusk colours, seen from high above at a gentle tilt, ' +
  'but with exactly NINE clearly separate lands stacked from the bottom to the top, each one large, distinct and easy to tell apart, joined by one winding road: ' +
  '1 at the very bottom a cosy village with a blacksmith forge and glowing furnace; ' +
  '2 a dark black pine forest; ' +
  '3 a misty river delta with many water channels, pools and waterfalls (a land of water); ' +
  '4 rocky brown hills full of old mine entrances, rails, boulders and earth pillars (a land of earth and stone); ' +
  '5 a red canyon with burning fires, lava cracks and smoke (a land of fire); ' +
  '6 snowy frozen peaks with glaciers and ice spikes (a land of ice); ' +
  '7 a dark high plateau under a thunderstorm, purple storm clouds and lightning striking tall stone spires (a land of lightning); ' +
  '8 huge fortress walls and gatehouses of the royal capital with banners; ' +
  '9 at the very top a royal palace with golden domes on a mountain peak, a long winding stair, a green serpent emblem on its banners. ' +
  'No cathedral city, no volcano. Warm glowing windows, braziers and lanterns along the road, clear readable silhouettes, sharp and vivid. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 1's own stage map in the kingdom map's look (2026-12-01, user: "1탄 대장간 마을 그림이 전체 지도와 안 맞아"):
// a closer view of the same village, the road climbing past the four stage places
PROMPTS.land1 =
  'A closer, more detailed view of the village area of the first reference image, in exactly the same art style and colours as both references ' +
  '(crisp hand-painted fantasy game art, purple-pink-gold dusk sky, warm glowing windows, lanterns and braziers along the road), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear wide dirt road winds from the bottom to the top and passes, in order: ' +
  'at the bottom the blacksmith forge with its stone chimney and glowing furnace; then a cluster of village houses around a small tax office with a red banner; ' +
  'then a lively market square with colourful stalls and a fountain; then a fortified village gatehouse with two towers across the road; ' +
  'and at the top a rich walled manor house of the tax collector with a small golden tower, the treasury. ' +
  'Fields, pine trees and the rock cliff on the left, the sea cliffs on the right as in the reference. The road is clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// the PC (landscape) version of land 1 (2026-12-01, user: "지도 두가지 비율 핸드폰 피시 버젼으로 정확하게 맞춰서 꽉차게"):
// the same village, laid out wide, the road running from the forge on the left to the treasury on the right
PROMPTS.land1_wide =
  'Redraw the first reference image (a tall map of a dusk village) as a WIDE landscape composition, in exactly the same art style, colours and buildings ' +
  '(crisp hand-painted fantasy game art, purple-pink-gold dusk sky glow, warm glowing windows, lanterns and braziers along the road), seen from high above at a gentle tilt. ' +
  'One clear wide dirt road winds from the bottom-left corner across the whole picture to the right edge, gently curving up and down, and passes, in order from left to right: ' +
  'at the far left the blacksmith forge with its stone chimney and glowing furnace; then a cluster of village houses around a small tax office with a red banner; ' +
  'then a lively market square with colourful stalls and a fountain; then a fortified village gatehouse with two towers across the road; ' +
  'and at the far right a rich walled manor house of the tax collector with a small golden tower, the treasury. ' +
  'Fields and pine trees, a rock cliff along the top edge, the road clearly visible the whole way and never hidden. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 2, 검은 소나무 숲 (2026-12-02, user: "스테이지 2는 언데드 느낌으로"): a haunted black pine forest of the dead
PROMPTS.land2 =
  'A closer, more detailed view of the dark pine forest of the first reference image, in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), at night under a purple dusk sky, tall vertical composition, seen from high above at a gentle tilt. ' +
  'A haunted forest of tall black pines, cold blue-green fog, eerie green glowing will-o-wisps, dead twisted trees. ' +
  'One clear winding dirt path runs through the whole picture and passes, in order: first an old overgrown graveyard at the forest edge with crooked tombstones and an iron gate; then an abandoned woodcutters hamlet of broken log cabins with collapsed roofs and green ghost lights in the windows; then a huge rotten hollow dead tree shrine with hanging chains and pale candles; and at the end a dark stone crypt entrance with a skull carved over its door and green mist pouring out. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land2_wide =
  'The same haunted black pine forest as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines, night under a purple dusk sky, cold blue-green fog, green will-o-wisps), seen from high above at a gentle tilt. ' +
  'One clear winding dirt path runs through the whole picture and passes, in order: first an old overgrown graveyard at the forest edge with crooked tombstones and an iron gate; then an abandoned woodcutters hamlet of broken log cabins with collapsed roofs and green ghost lights in the windows; then a huge rotten hollow dead tree shrine with hanging chains and pale candles; and at the end a dark stone crypt entrance with a skull carved over its door and green mist pouring out. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 3, 안개 강 삼각주 (2026-12-02)
PROMPTS.land3 =
  'A closer, more detailed view of this land of the first reference image (a misty river delta of many winding water channels, reed beds, lily pads, small waterfalls and pools, glowing blue water, soft mist, at dusk under a purple sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first an old wooden ferry dock with moored boats and lanterns in the mist; then a village of wooden houses on stilts over the water with a big turning water wheel; then a tall waterfall with a dark grotto cave behind it and wet glittering rocks; and at the end a white stone lake temple on an island with a glowing blue water crystal on top. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land3_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; a misty river delta of many winding water channels, reed beds, lily pads, small waterfalls and pools, glowing blue water, soft mist, at dusk under a purple sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first an old wooden ferry dock with moored boats and lanterns in the mist; then a village of wooden houses on stilts over the water with a big turning water wheel; then a tall waterfall with a dark grotto cave behind it and wet glittering rocks; and at the end a white stone lake temple on an island with a glowing blue water crystal on top. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 4, 폐광 언덕 (2026-12-02)
PROMPTS.land4 =
  'A closer, more detailed view of this land of the first reference image (rocky brown hills full of old abandoned mine entrances, wooden support beams, mine cart rails, boulders, earth pillars and dusty paths, warm amber lantern light, at dusk under a purple sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a mine entrance camp with tents, a wooden headframe tower and a big dark tunnel mouth; then a junction of rail tracks with abandoned mine carts on a wooden trestle bridge over a deep pit; then a glowing cave of huge amber and brown crystals breaking out of the rock; and at the end a carved stone gate into an underground hall with a giant stone throne lit by braziers. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land4_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; rocky brown hills full of old abandoned mine entrances, wooden support beams, mine cart rails, boulders, earth pillars and dusty paths, warm amber lantern light, at dusk under a purple sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a mine entrance camp with tents, a wooden headframe tower and a big dark tunnel mouth; then a junction of rail tracks with abandoned mine carts on a wooden trestle bridge over a deep pit; then a glowing cave of huge amber and brown crystals breaking out of the rock; and at the end a carved stone gate into an underground hall with a giant stone throne lit by braziers. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 5, 붉은 협곡 (2026-12-02)
PROMPTS.land5 =
  'A closer, more detailed view of this land of the first reference image (a deep red rock canyon with burning fires, glowing lava cracks and rivers, smoke and embers, sharp red cliffs and stone arches, at dusk under a purple and orange sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a scorched outpost camp of burnt tents and charred palisades at the canyon mouth; then a narrow stone bridge over a river of glowing lava; then a cave of fire with flaming geysers and burning rocks; and at the end a huge fire altar on a red mesa with a giant flaming brazier. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land5_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; a deep red rock canyon with burning fires, glowing lava cracks and rivers, smoke and embers, sharp red cliffs and stone arches, at dusk under a purple and orange sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a scorched outpost camp of burnt tents and charred palisades at the canyon mouth; then a narrow stone bridge over a river of glowing lava; then a cave of fire with flaming geysers and burning rocks; and at the end a huge fire altar on a red mesa with a giant flaming brazier. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 6, 얼어붙은 봉우리 (2026-12-02)
PROMPTS.land6 =
  'A closer, more detailed view of this land of the first reference image (snowy frozen mountain peaks with glaciers, ice spikes, frozen waterfalls, blue crystal ice and falling snow, at dusk under a purple sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a snowed-in mountain hut camp with a frozen signpost; then a narrow ice bridge across a glacier crevasse; then a cave of giant blue ice crystals and a frozen waterfall; and at the end an ice palace of spires on the summit with a glowing frost crystal throne. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land6_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; snowy frozen mountain peaks with glaciers, ice spikes, frozen waterfalls, blue crystal ice and falling snow, at dusk under a purple sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a snowed-in mountain hut camp with a frozen signpost; then a narrow ice bridge across a glacier crevasse; then a cave of giant blue ice crystals and a frozen waterfall; and at the end an ice palace of spires on the summit with a glowing frost crystal throne. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 7, 뇌운 고원 (2026-12-02)
PROMPTS.land7 =
  'A closer, more detailed view of this land of the first reference image (a dark high plateau under a violent thunderstorm, purple storm clouds, lightning bolts striking tall black stone spires and metal rods, glowing violet runes, at night), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a ruined watchtower with a lightning rod at the edge of the plateau; then a field of tall black stone spires with lightning arcing between them; then a circle of standing stones crackling with violet electricity; and at the end a floating stone storm altar under the eye of the storm. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land7_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; a dark high plateau under a violent thunderstorm, purple storm clouds, lightning bolts striking tall black stone spires and metal rods, glowing violet runes, at night), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a ruined watchtower with a lightning rod at the edge of the plateau; then a field of tall black stone spires with lightning arcing between them; then a circle of standing stones crackling with violet electricity; and at the end a floating stone storm altar under the eye of the storm. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 8, 왕도 성벽 (2026-12-02)
PROMPTS.land8 =
  'A closer, more detailed view of this land of the first reference image (the huge fortress walls and gatehouses of the royal capital with green and gold serpent banners, towers, braziers and lanterns, at dusk under a purple sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a guard outpost tower outside the outer wall; then a busy capital market street inside the walls; then the giant main gatehouse of the inner wall with a portcullis; and at the end a royal treasury vault building with golden doors. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land8_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; the huge fortress walls and gatehouses of the royal capital with green and gold serpent banners, towers, braziers and lanterns, at dusk under a purple sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first a guard outpost tower outside the outer wall; then a busy capital market street inside the walls; then the giant main gatehouse of the inner wall with a portcullis; and at the end a royal treasury vault building with golden doors. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// land 9, 왕궁 (2026-12-02)
PROMPTS.land9 =
  'A closer, more detailed view of this land of the first reference image (the royal palace with golden domes on a mountain peak, long winding stairs, gardens, green serpent emblems on banners, a dark and grand mood, at dusk under a purple sky), in exactly the same art style as the references ' +
  '(crisp hand-painted fantasy game art, clean outlines), tall vertical composition, seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first the bottom of a long palace stairway with statues; then a palace garden courtyard with fountains and serpent statues; then a grand hall of pillars with golden serpent carvings; and at the end the throne room at the top of the palace under the largest golden dome. The path starts at the very bottom and climbs to the top, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land9_wide =
  'The same land as the first reference image, redrawn as a WIDE landscape composition in exactly the same art style and colours ' +
  '(crisp hand-painted fantasy game art, clean outlines; the royal palace with golden domes on a mountain peak, long winding stairs, gardens, green serpent emblems on banners, a dark and grand mood, at dusk under a purple sky), seen from high above at a gentle tilt. ' +
  'One clear winding path runs through the whole picture and passes, in order: first the bottom of a long palace stairway with statues; then a palace garden courtyard with fountains and serpent statues; then a grand hall of pillars with golden serpent carvings; and at the end the throne room at the top of the palace under the largest golden dome. The path starts at the bottom-left corner and winds across to the right edge, clearly visible the whole way. ' +
  'No text, no letters, no numbers, no labels, no UI, no people.';
// own layouts and architecture per land (2026-12-02, user: "다 똑같이 생긴 느낌, 다른 건축물, 대칭도 다르게")
PROMPTS.land5 = 'A tall vertical map of a RED DESERT CANYON land with a completely different layout from a simple winding road: a huge sheer red cliff wall fills the LEFT half, and a path climbs it in tight zig-zag switchbacks carved into the cliff face, then crosses a deep chasm to the RIGHT on a long chain bridge over a river of glowing lava. Architecture in the style of ancient desert temples carved into rock like Petra, with sandstone columns, obsidian ziggurat steps and bronze fire bowls. The four places, in order: at the bottom right a sandstone caravan fort with round towers and cloth awnings; on the left cliff a temple facade carved into the rock with columns; across the chain bridge on the right a black obsidian ziggurat with fire pouring down its steps; and at the top LEFT a giant carved stone face of a fire god with a blazing brazier in its mouth. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land5_wide = 'A wide landscape map of the same RED DESERT CANYON land: on the left a sandstone caravan fort with round towers; the path climbs a cliff in zig-zag switchbacks to a temple facade carved into the rock like Petra; then a long chain bridge crosses a glowing lava river to a black obsidian ziggurat in the middle; and on the far right, high up, a giant carved stone face of a fire god with a blazing brazier in its mouth. The path goes left to right but zig-zags up and down, not a simple curve. Sandstone columns, bronze fire bowls, smoke and embers. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land6 = 'A tall vertical map of a FROZEN NORTHERN land with a completely different layout: a big round frozen lake fills the CENTRE of the picture, and the path SPIRALS around the lake shore clockwise from the bottom left, around the right side, across the top and down to a small island in the middle of the lake. Architecture in a Nordic viking style: timber longhouses with carved dragon-head gables and snow-covered turf roofs, a dark wooden stave church, tall runestones, fur tents and bonfires. The four places, in order: at the bottom left a viking village of longhouses; on the right shore a tall wooden stave church; across the top a ring of giant glowing runestones on a frozen hill; and at the very centre, on an island in the frozen lake, a hall made of blue ice with a frost crystal on top. Snowfall, pine trees, glaciers around. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land6_wide = 'A wide landscape map of the same FROZEN NORTHERN land: a big frozen lake in the centre with the path circling its shore; viking longhouses with dragon-head gables on the left, a dark wooden stave church on the far right, a ring of glowing runestones on a hill at the top, and in the middle of the lake a hall of blue ice on an island reached by an ice causeway. Snowfall, pines, glaciers. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land7 = 'A tall vertical map of a STORM PLATEAU land with a completely different layout: floating rock islands hang in the sky above dark clouds, joined by narrow stone bridges and chains, the path hops from island to island going up and DIAGONALLY from the bottom right to the top left. Architecture of ancient copper and bronze machinery: lightning rod towers, giant copper coils, clockwork gears and brass domes glowing with violet electricity. The four places, in order: at the bottom right a copper lightning-rod watchtower; then a floating island with giant copper coils sparking; then a brass observatory dome with a huge telescope; and at the top left a colossal tesla tower on the highest island under the eye of the storm. Purple storm clouds, lightning bolts. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land7_wide = 'A wide landscape map of the same STORM PLATEAU: floating rock islands joined by narrow bridges and chains, the path hopping from island to island from left to right and climbing upward; a copper lightning-rod watchtower, an island with sparking copper coils, a brass observatory dome, and on the far right the tallest island with a colossal tesla tower under the eye of the storm. Purple storm clouds, lightning. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land8 = 'A tall vertical map of a ROYAL CAPITAL seen from above with a completely different layout: the city is a ring of three concentric walls, and the path goes in through gates and around the rings from the bottom towards the CENTRE of the picture. Gothic stone architecture with tall slate roofs, green and gold serpent banners, towers and braziers. The four places, in order: at the bottom an outer guard outpost and drawbridge over a moat; then a crowded market square inside the first wall; then the huge main gatehouse of the inner wall; and in the very centre a round royal treasury vault with golden doors and a golden dome. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land8_wide = 'A wide landscape map of the same ROYAL CAPITAL: concentric rings of walls seen from above, the path enters from the left over a drawbridge, passes a crowded market square, a huge gatehouse, and ends in the centre-right at a round royal treasury with golden doors and a golden dome. Gothic stone, slate roofs, green and gold serpent banners. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land9 = 'A tall vertical map of the ROYAL PALACE with a strictly SYMMETRICAL, formal layout seen from straight above: a long straight grand stairway runs up the centre through formal gardens with mirrored hedges, fountains and rows of serpent statues to a palace of golden domes at the top. Dark marble, gold and green serpent emblems, an ominous grand mood. The four places, in order: at the bottom a monumental gate with two giant serpent statues; then a formal garden with a big round fountain; then a long hall of pillars with golden serpent carvings; and at the top the throne room under the largest golden dome. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land9_wide = 'A wide landscape map of the same ROYAL PALACE with a strictly symmetrical formal layout: a straight grand avenue from left to right through mirrored formal gardens, a monumental gate with two giant serpent statues, a big round fountain, a hall of pillars with golden serpent carvings, and the throne room under the largest golden dome on the right. Dark marble, gold, green serpent banners. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
// lands 2–4 redrawn with their own layouts (2026-12-02, user: "Redraw 2–4")
PROMPTS.land2 = 'A tall vertical map of a HAUNTED BLACK PINE FOREST of the undead with a completely different layout: the path makes a big U-shaped horseshoe — it goes UP the left side of the picture, crosses the TOP from left to right over a misty ravine on a broken stone bridge, and comes back DOWN the right side, ending low on the right. Architecture of overgrown gothic ruins: broken pointed arches, crooked half-timbered houses, iron fences and stone angels, cold green ghost lights and blue fog. The four places, in order: at the bottom left a ruined gothic abbey with a graveyard of crooked tombstones; at the top left a hamlet of crooked half-timbered houses with a gallows; at the top right a giant dead hollow tree with an iron cage hanging from it and pale candles; and low on the right a sunken stone mausoleum with stone angels and green mist pouring out. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land2_wide = 'A wide landscape map of the same HAUNTED BLACK PINE FOREST: the path makes a big U from the bottom left up over a misty ravine on a broken stone bridge and back down to the bottom right; a ruined gothic abbey graveyard on the left, a crooked half-timbered hamlet with a gallows at the top left, a giant dead tree with a hanging iron cage at the top right, and a sunken stone mausoleum with stone angels and green mist at the bottom right. Black pines, cold green ghost lights, blue fog. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land3 = 'A tall vertical map of a MISTY RIVER DELTA with a completely different layout: dozens of small green islands scattered over calm water, and the path is a chain of wooden boardwalks, arched red lacquered bridges and stepping stones hopping from island to island DIAGONALLY from the bottom left to the top right. Architecture in an East Asian water-town style: tiled curved roofs, red pillars, paper lanterns, lotus ponds, moored lantern boats and a tall multi-tier pagoda. The four places, in order: at the bottom left a lotus pond ferry landing with lantern boats; then a water village of tiled-roof houses joined by arched red bridges; then a cave behind a curtain waterfall on a rocky island; and at the top right a tall multi-tier pagoda temple on the biggest island with a glowing blue pearl on its spire. Soft mist, reeds. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land3_wide = 'A wide landscape map of the same MISTY RIVER DELTA: dozens of small islands on calm water, a path of wooden boardwalks, arched red lacquered bridges and stepping stones from left to right; a lotus pond ferry landing with lantern boats on the left, a water village of tiled curved roofs and red bridges, a waterfall cave on a rocky island, and on the far right a tall multi-tier pagoda temple with a glowing blue pearl on its spire. Paper lanterns, lotus, soft mist. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land4 = 'A tall vertical CUTAWAY map of a mountain of MINES with a completely different layout: the top fifth shows the rocky brown hills on the surface at dusk, and below it the mountain is shown in cross-section with tunnels and caverns inside; the path goes DOWN from the surface at the top into the depths, zig-zagging through tunnels, ladders and rail tracks to the bottom of the picture. Architecture of dwarven halls carved into stone: square pillars, giant carved dwarf statues, forges, mine carts, iron gates, warm amber lantern light. The four places, in order: at the top on the surface a mine entrance with a wooden headframe tower; then a big cavern with mine cart rails on wooden trestles; then a cavern full of glowing amber crystals; and at the very bottom a vast dwarven throne hall with a giant stone throne between huge dwarf statues and a lava forge. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land4_wide = 'A wide landscape CUTAWAY map of the same mountain of MINES: the surface of rocky hills along the top edge, and the inside of the mountain shown in cross-section below, the path going from a mine entrance with a headframe at the top left down through tunnels to a cavern of mine cart rails on trestles, a cavern of glowing amber crystals, and at the bottom right a vast dwarven throne hall with a giant stone throne between huge dwarf statues and a lava forge. Square pillars, warm amber light. crisp hand-painted fantasy game background art with clean outlines, rich colour, readable silhouettes, seen from high above at a gentle tilt, purple-pink-gold dusk light, matching the reference style. The path is clearly visible the whole way. No text, no letters, no numbers, no labels, no UI, no people.';
// land 2 after 2-2 (2026-12-02, user: "2-2 깨면 중간에 무너진 다리가 수리되는 방식으로"): the same pictures, the bridge mended
PROMPTS.land2_fixed = 'Reproduce the reference image EXACTLY: the same composition, the same buildings, trees, path, colours, lighting and every detail in the same place. Change only ONE thing: the broken old stone bridge with the big gap in its middle is now fully REPAIRED, the gap closed with fresh new stone blocks and new wooden planks, a few new lanterns on it, so the path crosses it without a break. Nothing else changes. No text, no letters, no numbers, no labels, no UI, no people.';
PROMPTS.land2_wide_fixed = 'Reproduce the reference image EXACTLY: the same composition, the same buildings, trees, path, colours, lighting and every detail in the same place. Change only ONE thing: the broken old stone bridge with the big gap in its middle is now fully REPAIRED, the gap closed with fresh new stone blocks and new wooden planks, a few new lanterns on it, so the path crosses it without a break. Nothing else changes. No text, no letters, no numbers, no labels, no UI, no people.';
const REF: Record<string, string[]> = {
  land2_fixed: ['art-samples/worldmap_land2.png'],
  land2_wide_fixed: ['art-samples/worldmap_land2_wide.png'],
  land4: ['public/assets/world/land1_map.jpg'],
  land4_wide: ['art-samples/worldmap_land4.png'],
  land3: ['public/assets/world/land1_map.jpg'],
  land3_wide: ['art-samples/worldmap_land3.png'],
  land2: ['public/assets/world/land1_map.jpg'],
  land2_wide: ['art-samples/worldmap_land2.png'],
  kingdom9: ['public/assets/world/kingdom_map.jpg', 'public/assets/world/kingdom_dusk.jpg'],
  land1_wide: ['public/assets/world/land1_map.jpg', 'public/assets/world/kingdom_dusk.jpg'],
  land1: ['art-samples/kingdom_land1_crop.png', 'public/assets/world/kingdom_dusk.jpg'],
  kingdom_top: ['art-samples/worldmap_kingdom.png'],
  kingdom_game: ['art-samples/worldmap_kingdom_real.png', 'public/assets/world/kingdom_dusk.jpg'],
  land5: ['public/assets/world/land1_map.jpg'],
  land5_wide: ['art-samples/worldmap_land5.png'],
  land6: ['public/assets/world/land1_map.jpg'],
  land6_wide: ['art-samples/worldmap_land6.png'],
  land7: ['public/assets/world/land1_map.jpg'],
  land7_wide: ['art-samples/worldmap_land7.png'],
  land8: ['public/assets/world/land1_map.jpg'],
  land8_wide: ['art-samples/worldmap_land8.png'],
  land9: ['public/assets/world/land1_map.jpg'],
  land9_wide: ['art-samples/worldmap_land9.png'],
};

const key = process.argv[2] ?? 'world1';
const prompt = PROMPTS[key];
if (!prompt) throw new Error(`unknown map ${key}`);
const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', key === 'kingdom' ? '1:1' : key === 'kingdom_top' || key.endsWith('_wide') || key.endsWith('_wide_fixed') ? '16:9' : '9:16', '--resolution', key.startsWith('kingdom') ? '4k' : '2k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m', ...(REF[key] ?? []).flatMap((r) => ['--image-references', r])];
const url = await new Promise<string>((resolve, reject) => {
  const p = spawn(CLI, args, { shell: true });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => {
    const u = out.match(/https:\/\/\S+?\.(png|jpg|jpeg|webp)/)?.[0];
    if (code === 0 && u) resolve(u);
    else reject(new Error(`exit ${code}\n${out.slice(-600)}`));
  });
});
const res = await fetch(url);
writeFileSync(`art-samples/worldmap_${key}.png`, Buffer.from(await res.arrayBuffer()));
console.log(`done art-samples/worldmap_${key}.png`);
