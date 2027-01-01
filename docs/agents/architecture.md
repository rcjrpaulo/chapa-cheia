# Architecture

One code base, two outputs: the site with the app in `/app/` (`dist/`) and the same app inside an Android package
(`dist-android/`). The business rules are pure functions, tested without a screen.

## Layers and direction of the dependencies

```
src/core  ◄── src/domain ◄── src/ui/screens ◄── src/ui/main.js
   ▲                              │
   └──────── src/ui/kit ◄─────────┘
src/core  ◄── src/site ◄── scripts/build.js ◄── content/
```

The arrow points to what is imported. ESLint blocks the opposite (`no-restricted-imports`).

- **`src/core/`** knows nothing about the product. `pdf.js` writes PDF files without a library and `report.js` breaks pages
  and tables on top of it; `qr.js` and `pix.js` build the Pix code; `license.js` checks a signed key without a server.
- **`src/domain/`** has the rules and `parseState()`, the only entry for stored data.
- **`src/ui/kit/`** is the frame: `app.js` (routes in the hash, license, navigation), `store.js` (one localStorage key per app),
  `widgets.js` (fields and dialogs), `files.js` (download and share, in the browser and in Android).
- **`src/ui/screens/`**: each screen is a function that receives the context and returns an element. To change something:
  `context.store.update(state => …)` and then `context.render()` or `context.go('route')`.
- **`src/site/`** turns `content/` into pages. `scripts/` touches disk, network and Chrome.

## Layers of this product

```
project.js ─► toJob() ─► optimizer.js ─► packer.js
     ▲                        │ plan { sheets, missing }
 paste.js                     ▼
                plan.js (numbers, CSV, texts) ─► drawing.js (shapes) ─► ui/sheet-svg.js (screen)
                                                                    └─► plan-pdf.js (PDF)
```

- **`packer.js`** makes one attempt: an order of pieces plus one set of rules. It is the hot path: no function or object created
  per candidate. Integers in tenths of a millimetre.
- **`optimizer.js`** runs the attempts and keeps the best. `searchPlan()` is a generator, so `ui/plan-runner.js` can run it in
  slices of 14 ms and stop it when the person leaves the screen.
- **`drawing.js`** returns rectangles, lines and texts with a `role`. The screen and the PDF paint the same shapes: a change in
  the drawing is made once.
- **`ui/plan-runner.js`** remembers the last 20 plans of the visit. Plans are never stored: they are recalculated from the
  project, so a new version of the optimizer may draw another plan. That is why the screen tells the person to keep the PDF.

## Where to put new code

| Change | Place |
| --- | --- |
| Rule or calculation | `src/domain/` |
| Screen | `src/ui/screens/`, registered in `src/ui/main.js` |
| PDF of the product | `src/domain/`, with `createReport()` |
| Guide or page | a file in `content/guides/` or `content/pages/` |
| Color, font | `src/css/theme.css` |
| Something every sibling project would use | `src/core/` or `src/ui/kit/`, in all of them |

## Decisions

- **No framework and no bundler**: the browser loads ES modules directly and the service worker keeps them on the device.
- **localStorage instead of a server**: nothing to pay, nothing to invade, works without signal. The price is that backup is up
  to the person, so the app reminds them.
- **PDF made by hand**: it is the same in the browser and in Android, where `window.print()` does not exist.
- **CSP through `<meta>`**: it is what GitHub Pages allows; `deploy/nginx.conf` brings the headers for a VPS.

## References

- [Node.js 22: test runner](https://nodejs.org/docs/latest-v22.x/api/test.html)
- [MDN: JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)
- [web.dev: strict CSP](https://web.dev/articles/strict-csp)
- [GitHub: secure use of Actions](https://docs.github.com/en/actions/reference/security/secure-use)
