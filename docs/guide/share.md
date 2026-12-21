# Sharing, importing and saving

## A link

**Share → Share a link…** makes a link to the live design. Whoever opens it can watch it move, press it, and open a copy to
change, without an account.

The whole design is inside the link. Nothing is uploaded, and the part that holds it is never sent to a server. A design with
pictures makes a long link, which some chat apps cut short: send the .teq file instead. If you change the design, share a new link.

## One for each person on a list

**Share → One for each row of a list…** makes name badges, certificates or invitations from one design.

1. Paste cells from a spreadsheet, headings included, or use a .csv file.
2. Choose which text each column fills. To fill part of a text, type the column's name in it: `Dear {{Name}}`.
3. Look through the results, pick a kind of file, and save them all as a .zip.

A long name is made smaller to fit its space.

## Video, GIF and Lottie

**Share → Video, GIF or Lottie…** records the design, with someone visiting it or a timeline playing.

Lottie plays in apps that already use it, but only as a recording: it can't answer people. Shadows, blurs and picture colours
don't exist in Lottie, and the window tells you what was left out.

## Bringing work in

| From | How |
| --- | --- |
| Lottie | **teqli → Open a Lottie file…**, .json or .lottie. Every movement arrives as keyframes you can change |
| SVG | Drop the file on the canvas, or paste it |
| Figma, one drawing | In Figma, **Copy as SVG**, then paste in Teqli |
| Figma, a whole frame | The [plugin](https://github.com/teqpace-services/teqli/tree/main/plugins/figma) keeps text, auto-layout and pictures. Import it in Figma's desktop app under **Plugins → Development** |
| A design system | A design tokens file, or Figma's variables through the plugin: **Style → More → Bring in tokens…** ([more](style.md#a-design-system-you-already-have)) |

From Lottie, these don't come across: outlines that change shape, trimmed lines, repeaters and formulas. Teqli lists what it skipped.
