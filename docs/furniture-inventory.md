# Furniture ownership

Original uses 46 independent instances from 40 catalog variants. Each row below describes ownership on the authored floor. Every variant can be placed on either floor. Width, depth and the floor footprint describe the primary body. Table and cabinet dimensions exclude objects on top. Floor plants use the pot footprint, and the lamp uses its base. Upholstery, finish and frame options tint the designated surfaces while keeping accent materials.

| Area | Movable roots and attached parts | Fixed parts |
| --- | --- | --- |
| Living room | Sofa (cushions, arms, feet and local grounding shadows), two rust chairs (each with pillow, legs and its own shadow), coffee table and shadow, patterned rug, media console and shadow, bench, standing lamp and three individual floor plants | Wall-mounted TV and screen, painting, AC, sconces, walls and glazing |
| Dining and kitchen | Round table with vase and flowers, four individual dining chairs, two individual stools, hutch with shelves, contents, potted plant and trailing foliage, patterned kitchen runner | Pendant, shelves and shelf jars, countertop appliance and flowers, sink, range, peninsula, fridge and other joinery |
| Stair and balcony | Digital piano with keys, office desk with accessories, rolling chair, two individual outdoor benches, outdoor table, stand with six pots | Open stair and stair shadows, office glazing, railings, curtains and exterior gallery with planter boxes and plants |
| Primary suite | Bed with bedding and pillows, and two separate bedside tables | Headboard wall joinery, picture frames on wall ledge, small wall panel, lights, wardrobe, mirror, bath fixtures and tiles |
| Upper hall and shared bathroom | Hall desk and its worktop accessories, separate chair, three tall storage sections and one low cabinet with their contents, hall floor plant and bath mat | Desk wall shelf and books, wall painting, stair wall shelf and its pot, bath wall cabinet and bottles, tile, bath, vanity and toilet |
| Room 1 (pink) | Storage bed with drawers and bedding, foot bench, dressing table with accessories and pouf | Wardrobe, wall shelf and books, switches, AC, accent walls, door and window |
| Room 2 (green) | Double bed with bedding, bedside table, round rug and low cabinet | Mounted TV and screen, wardrobe, fan, AC, accent wall, doors and windows |

The cutaway reduces only the visual height of the hutch and freestanding hall storage. The shadows and bounds stay local to their owning roots. The soft dining shadow belongs to the tabletop area and each chair has its own grounding shadow. Camera-dependent reductions of fixed cabinetry and walls still happen in the shell.

The plan omits overlap, access and clearance checks. This lets furniture sit partly under other pieces, including rugs under seats and the piano under the stair. Upper floor furniture must stay outside the stair opening.

## Adding a custom piece

1. Add a stable key to `measuredPieces` in `src/model/catalog.ts`. Use `measured` with width, depth and height in centimetres, an editable color and its label. Use the circular footprint only for round pieces with equal width and depth. Keep IDs distinct from Original and preserve them across releases because saved designs reference them.
2. Register the same key in `builders` in `src/scene/pieces.ts`. Build a local Three.js group in centimetres with Y up and the front facing −Z. Use the provided material for the editable finish and distinct colors for fixed accents. Include legs and handles in the model. The template centers the full bounds on the floor and fits them to the specified measurements.
3. Run the checks in the README and inspect the preview and placement on both floors. Previews render from the same model. The shell creates templates on demand, so adding a piece requires no changes to Original or the storage format.
