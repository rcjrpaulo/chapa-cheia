# Domain rules

Measures are in millimetres with one decimal. Sources and dates are in `NOTES.md`.

| Rule | Where | Why |
| --- | --- | --- |
| `length` runs along the length of the sheet, which is the grain | `project.js`, `packer.js` | Trade convention: first measure along the grain. It is the horizontal of every drawing |
| Every cut crosses the remaining panel from edge to edge | `packer.js` | It is how a sliding table saw or a panel saw works |
| The blade width is taken from the gap between whatever a cut separates, never from the piece | `packer.js` | The teeth turn that strip into dust. A leftover thinner than the blade does not exist |
| The trim leaves the four edges of a **new** sheet; offcuts have none | `optimizer.js` `prepare()` | The person measures the good part of an offcut; taking the trim again would waste it |
| `turn`: `auto` follows the project (grain = never turns), `yes` and `no` win over it | `project.js` `canTurn()` | Hidden pieces may turn in a grained material, and one piece may be fixed in a plain one |
| Offcuts are tried before new sheets, always | `packer.js` | It is what the person owns already |
| Pieces that fit only in an offcut go first | `optimizer.js` | Otherwise a smaller piece takes the place and the large one is left out |
| Better plan = fewer pieces left out, then fewer new sheets, then the largest single leftover | `optimizer.js` `compare()` | A large leftover is reusable, strips are not |
| A leftover counts as useful from 100 mm on the smaller side | `optimizer.js` `USEFUL_SIDE` | Arbitrary, and the guide about offcuts says so |
| Minimum of sheets = area of pieces (each plus one blade on both axes) ÷ area of the usable sheet (plus one blade) | `optimizer.js` `minimumBoards()` | Inflated by the blade, pieces still cannot overlap, so the areas add up. It is a proven lower bound, not an estimate |
| Use of the sheets = area of the pieces ÷ total area of the sheets and offcuts used, trim included | `plan.js` | The person paid for the trim too |
| Tape = (C1 + C2) × length + (L1 + L2) × width, × quantity, plus the slack in % | `plan.js` | C follows the length, L the width. Counts pieces that did not fit too: they still have to be made |
| The tape thickness is **not** taken from the piece | everywhere | Stores disagree on who does it; doing it in silence would be worse. Said in the FAQ, About and a guide |
| Cost = new sheets × price + tape with slack × price per metre | `plan.js` | Offcuts cost nothing now |
| Three measures in a row in a pasted line are refused | `paste.js` | `700x400x15` may be a thickness or a quantity. Guessing wrong costs a sheet |
| Up to 500 pieces per project and 50 kinds of offcut | `project.js` | Time on a phone |

## Limits of the free version

`LIMITS = { projects: 2 }`. Everything else is open. With sales off there is no limit at all.

## Stored data

`{ boards: [{ id, name, length, width, price }], projects: [{ id, name, length, width, price, kerf, trim, grain, tapePrice,
tapeSlack, pieces: [{ id, name, length, width, quantity, turn, edges }], offcuts: [{ id, length, width, quantity }] }] }`

A project copies the size and price of the sheet: editing a sheet in the list does not change old projects.
