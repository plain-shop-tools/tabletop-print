# Tabletop Print

Print battle maps from your vault at true scale, one inch to a square, and turn token art into paper minis. Tabletop Print saves a PDF next to your picture. Everything happens on your device.

New here? Run the command **Try it with a sample map**. It saves one sample map in your vault and opens it.

No Obsidian? [Use Tabletop Print in your browser](https://plain-shop-tools.itch.io/tabletop-print).

![Choosing which pages of a map to print](docs/map.png)

## Print a map

1. Right-click a map picture and choose **Print as battle map**, or run the command **Print a battle map**.
2. Check **Squares across and down**. The plugin reads them from a file name like `crypt 30x20.jpg`, or looks for grid lines in the picture. If it finds neither, count the squares along the top or down the side and type either number. The plugin works out the other one.
3. Keep **1 inch** to a square for most minis, or choose another size.
4. Look at the pages. They appear the way they will print. Click any page you don't need.
5. Press **Save PDF** and print it at 100%, with "Fit to page" off.

The first page shows how the pages fit together, with a box and a line to measure. Every page has its number, the numbers of the pages beside it, and a line that is 100 mm (4 inches on US paper) when the scale is right. Each page repeats a narrow strip of the next one, so you can glue them without gaps. You can also draw a grid on a map that has none.

Works with PNG, JPG, WebP, GIF, BMP and AVIF, on A4, A3, US Letter, Legal and Tabloid paper.

## Print paper minis

Select pictures in the file list, or right-click a folder, and choose **Print as paper minis**. Pick a size from Tiny to Gargantuan and how many copies you need. You can print standing minis that fold in half, or flat round tokens. The sheets appear as you change the list.

![Choosing pictures, sizes and copies for paper minis](docs/minis.png)

## What costs money

Map printing is free, for as many maps and PDFs as you like. One PDF holds up to 400 pages of a map, with or without Pro; that is a technical limit, so cut a bigger map into parts. Paper minis are free for up to 8 in one PDF, and you can save as many PDFs as you like.

**Pro** is a one-time purchase of US$6, for paper minis only. It adds:

- up to 500 minis in one PDF
- a number on every mini, with a label such as `Orc` in front, and any first number, so you can print Orc 7 again on its own
- a base color for each group
- saved sets: keep a party or an encounter and open it again later

[Get Pro](https://www.getly.store/product/tabletop-print-pro-numbered-paper-minis-from-your-own-token-art-obsidian-plugin-), then paste the key into **Settings → Tabletop Print**. The same key works in the browser version. The key is checked on your device by open code, so it relies on honest use.

## Need your own plugin or tool?

I also take small paid jobs: [a custom Obsidian plugin](https://www.getly.store/services/custom-obsidian-plugin-built-changed-or-fixed), from US$25, or [an offline tool that runs in your browser](https://www.getly.store/services/custom-offline-tool-that-runs-in-your-browser), from US$20. Getly holds your payment until you accept the work. I write the code with an AI assistant and test it before I send it.

## Privacy

The plugin makes no network requests, collects nothing and needs no account. The Pro key is checked on your device. The **Get Pro** link opens your browser only when you click it.

## Good to know

- Animated maps and videos are not supported.
- The size was checked in the PDF file, not on every printer. Print one page and measure its line first.
- Labels on minis can use Latin letters, digits and punctuation.
- Tested in Obsidian 1.16.2 on Windows, macOS and Linux, and in the Android app in an emulator. Not tested yet on an iPhone, an iPad or a real Android phone. If something looks wrong on your device, please open an issue.

## How it was made

The code was written with an AI assistant and tested in a real copy of Obsidian. It uses [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT).

## License

MIT
