# Changelog

## 0.2.2

Fixed
- Windows and macOS: a map could not be saved when its folder already had a PDF with the same name in other letters, such as "CELLAR - PRINT.pdf" next to "Cellar.png". The plugin now adds a number, as it does for every other name that is taken.
- A map less than one square wide is refused. Before, a number such as 0.00001 gave an empty page.

For developers
- New tests: updates from 0.1.0 and 0.2.0, 399 to 501 pages and minis, disk errors, and a window closed or reloaded during a large save.
- Every release is built again from its tag and compared with the files people download. A signed proof of the build is added.

## 0.2.1

Fixed
- The number of pages is checked before the pages are planned. A wrong number of squares could make the plugin or the browser version plan up to a million pages before it refused them. Now it refuses at once.
- The same check for minis: a list of more than 500 is refused before it is laid out.

Clearer
- The message about too many pages names the limit, 400 pages of a map in one PDF, and says what to do. The README names it too.

For developers
- The tests run on any computer: no fixed paths, test pictures in `tests/images`, and a test key instead of the real one.
- New checks: page size, scale and measuring line on all five papers, damaged pictures, and the phone layout. They run in Obsidian on Windows, macOS and Linux, and in the Android app in an emulator.

## 0.2.0

New for everyone
- The preview shows the pages the way they will print, with the glue strips marked. Paper minis have a preview too.
- Type the squares across or down. The other number fills in by itself, and the window says when a count looks wrong or no grid was found.
- Choose 1 inch or another size for a square right in the print window.
- Every page has a line to measure, its sheet number and the numbers of the pages beside it. The first page explains the gluing step by step.
- "Try it with a sample map" and "Try it with sample minis".
- Minis of mixed sizes use less paper.
- The settings appear in Obsidian's settings search.

New in Pro
- A label, a first number and a base color for each picture, instead of one color for all.
- Saved sets. They follow pictures that you rename or move.

Fixed
- "Get Pro" opens the product page instead of the whole store.
- One damaged picture in a list of minis is named in the list, instead of stopping the PDF at the end.
- Large PNG maps are made smaller on iPhones and iPads, where the system can't draw them at full size.

## 0.1.0

First release.
