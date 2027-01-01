# Notes

## Decisions

- **Heuristic instead of an exact solver.** Cutting with full cuts is NP-hard and the app runs on phones. The search tries 6
  orders × 3 choices of free rectangle × 5 cut rules × 2 ways of picking the sheet (180 plans) and then improves the best with
  two searches that take turns: a small change in the order of everything (good for few pieces), and emptying one to three
  sheets to fill them again (good for many).
- **Effort limited by counted work** (3 million rectangles examined), so that every device reaches the same plan.
- **One material per project.** Mixing thicknesses in one list is a classic mistake.
- **Percentage for the slack of the tape**, simple to explain. The loss is really per strip; the guide says so.
- **Measures without a thousands separator** (`ui/mm-field.js`): the shared number field writes "2.750", and a workshop writes
  2750.
- **No price suggested for sheets**: it changes by store, color and week. The sample project has made-up prices.

## Quality of the optimizer (measured on 2027-01-01, Node 22, Apple M5)

Sheets of 2750 × 1850, trim 10, blade 3; 5 to 24 kinds of piece from 150×80 to 1149×599; 20, 40, 80 or 200 pieces; half of the
jobs with grain.

| Test | Result |
| --- | --- |
| 800 random jobs against the minimum **by area** | 3,663 sheets for a minimum of 3,403 (7.6% above); equal to the minimum in 546 (68%); at most one sheet above in 794 (99%) |
| Time in Node | 42 ms on average, 217 ms at worst |
| 30 jobs made by cutting whole sheets with no waste at all (the optimum is known) | 117 sheets for 90; exact in 3 |
| The same with one piece removed from each sheet | 109 sheets for 90; exact in 11 |

The minimum by area ignores geometry, so the real distance to the best plan is smaller than 7.6%, by an unknown amount. The last
two rows are the honest bad news: when the pieces are a perfect puzzle the search rarely finds it. Furniture lists are not
like that, but the texts never promise the best plan.

In Chrome on the same computer the whole plan screen with 200 pieces takes 41 ms, and 270 to 400 ms with the processor slowed
down 6 times. Ten million rectangles instead of three saved no sheet in 120 random jobs. Beware when measuring: a Node built for
Intel starts Chrome translated by Rosetta, and the same search looks 20 to 100 times slower (`file $(which node)`).
**Not measured on a real phone.**

## Sources

Read on 2027-01-01.

| Fact | Source |
| --- | --- |
| Standard MDF sheet of 1.85 × 2.75 m; sketch first, start with the most repeated measure, count the blade; tape on hidden surfaces in damp places | Arauco, guide for woodworkers, chapter 4: <https://arauco.com/brasil/wp-content/uploads/sites/17/2018/06/miolo_guia_marceneiros-2.pdf> |
| Storage of panels (horizontal, firm base, off the floor, dry); cut pieces should not wait long; protect every part from damp | Manual of use and maintenance of MDP and MDF panels, on the PBQP-H site (federal program): <https://pbqp-h.cidades.gov.br/wp-content/uploads/2021/12/Manual-de-Uso-e-Manutencao-de-Paineis-de-Madeira-MDP-e-MDF-.pdf> |
| Cutting width of 3.2 mm as the standard of a line of blades | Leitz, WhisperCut: <https://www.leitz.org/fileadmin/Downloads/Brochures/PT/Serra_circular_WhisperCut.pdf> |
| Plywood of 2200 × 1600, 2440 × 1220 and 2500 × 1600 | Sheet of a furniture plywood on AECweb: <https://www.aecweb.com.br/produto/compensado-moveleiro-ab/126956> |

**Weaker evidence:** 2750 × 1840 came from the extract of a Duratex brochure in a search result
(`cartilha_mdf_eucalipto_duratex`, line MADEFIBRA BP). The page itself was not opened: the site refused the automatic reading.
The guide only says that both widths circulate and tells the person to ask the store.

Trim of 10 mm, blade of 3 mm and slack of 10% are editable starting points, not facts from a source.

## Open

- Time on a modest phone.
- A woodworker should try the app: order of the fields, names (refilo, disco, fita) and the drawing in print.
- Sequence of cuts and continuous grain between pieces are not done. The site says so for the grain.
- `contactEmail`, seller and payment data are empty: sales are off.
