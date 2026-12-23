# Sharing, importing and saving

## A link

Sign in with Google and each project is saved to your own Google Drive, in a folder called Teqli, with a short link of its
own. **Share → Share a link…** shows the link and who can open it:

| Who can open it | |
| --- | --- |
| Only you | How every project starts. The link opens nothing for anyone else |
| Anyone with the link can look | They can look around, press Play and make their own copy, without signing in. They can't change yours |

The link always shows your latest saved change, so there is nothing to send again. You can make it private again at any time,
but copies people made stay with them.

Without Google Drive, **Copy long link** gives you a link with the whole design inside it. Nothing is uploaded. A design with
pictures makes a very long link, which some chat apps cut short: send the .teq file instead. If you change the design, share a
new link.

## Saving to Google Drive

Teqli saves a moment after you stop changing things, and only sees the files it made. Google asks you to connect again after
about an hour. If you see **Reconnect Drive** under the design's name, press it. Until then your work is safe on this device.

Without internet, carry on. When you're back, Teqli joins your work with what you did on other devices. If the same thing was
changed in both places, it shows both and asks which to keep.

The desktop app keeps designs on your computer and doesn't use Google Drive.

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
| A design system | A design tokens file, or Figma's variables through the plugin: **Style → More → Bring in tokens…** ([more](style.html#a-design-system-you-already-have)) |

From Lottie, these don't come across: outlines that change shape, trimmed lines, repeaters and formulas. Teqli lists what it skipped.
