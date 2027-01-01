# Tabletop Print

Print battle maps from your vault at true scale, one inch to a square, and turn token art into paper minis. Tabletop Print saves a PDF next to your picture. Everything happens on your device.

No Obsidian? [Use Tabletop Print in your browser](https://plain-shop-tools.itch.io/tabletop-print).

![Choosing which pages of a map to print](docs/map.png)

## Print a map

1. Right-click a map picture and choose **Print as battle map**, or run the command **Print a battle map**.
2. Check **Squares across**. The plugin reads it from a file name like `crypt 30x20.jpg`, or looks for grid lines in the picture. If it finds neither, count the squares along the top edge and type the number.
3. Click any page you don't need.
4. Press **Save PDF** and print it at 100%, with "Fit to page" off.

The first page shows how the pages fit together, with a one-inch box to measure. Each page repeats a narrow strip of the next one, so you can glue them without gaps. You can also draw a grid on a map that has none.

Works with PNG, JPG, WebP, GIF, BMP and AVIF, on A4, A3, US Letter, Legal and Tabloid paper.

## Print paper minis

Select pictures in the file list, or right-click a folder, and choose **Print as paper minis**. Pick a size from Tiny to Gargantuan and how many copies you need. You can print standing minis that fold in half, or flat round tokens.

![Choosing pictures, sizes and copies for paper minis](docs/minis.png)

## What costs money

Map printing is free, with no limit on pages. Paper minis are free for up to 8 in one PDF.

**Pro** is a one-time purchase of US$6. It prints up to 500 minis in one PDF, numbers them, and colors their bases. [Get Pro](https://www.getly.store/product/tabletop-print-pro-numbered-paper-minis-from-your-own-token-art-obsidian-plugin-), then paste the key into **Settings → Tabletop Print**.

## Need your own plugin or tool?

I also take small paid jobs: [a custom Obsidian plugin](https://www.getly.store/services/custom-obsidian-plugin-built-changed-or-fixed), from US$25, or [an offline tool that runs in your browser](https://www.getly.store/services/custom-offline-tool-that-runs-in-your-browser), from US$20. Getly holds your payment until you accept the work. I write the code with an AI assistant and test it before I send it.

## Privacy

The plugin makes no network requests, collects nothing and needs no account. The Pro key is checked on your device. The **Get Pro** link opens your browser only when you click it.

## Good to know

- Printers differ by a fraction of a percent. Measure the box on the first page before printing a large map.
- Animated maps and videos are not supported.
- Tested in Obsidian 1.16.2 on Linux. If something looks wrong on your device, please open an issue.

## How it was made

The code was written with an AI assistant and tested in a real copy of Obsidian. It uses [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT).

## License

MIT
