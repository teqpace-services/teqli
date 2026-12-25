# Sharing, importing and saving

## A link

Sign in with Google and each project is saved to your own Google Drive, in a folder called Teqli, with a short link of its
own. **Share → Share a link…** shows the link and who can open it:

| Who can open it | |
| --- | --- |
| Only people you invite | How every project starts. The link opens nothing for anyone else |
| Anyone with the link can look | They can look around, press Play and make their own copy, without signing in. They can't change yours |

The link always shows your latest saved change, so there is nothing to send again. You can make it private again at any time,
but copies people made stay with them.

## Inviting people

In the same window, type someone's Google email, choose what they can do, and press **Invite**:

| Choice | They can |
| --- | --- |
| Can look | See it, play it and make a copy |
| Can comment | The same, and leave comments |
| Can edit | Work on the design with you |

Google sends them an email with the link. The first time, Google may ask them to choose the file once in its own window. To stop,
press the cross beside their name: **Take out**.

## Working on it together

When someone else has the design open, their face is at the top and their pointer moves on the canvas. What they change shows up on
your screen as they do it. If you both change different things, both stay. If you both change the same thing, the last one stays.
**Undo** only takes back what you did yourself.

Press someone's face to **follow** them: your screen goes where theirs goes, with a coloured edge around it. Move or press anything
to stop.

What passes between you is locked in your browser before it leaves, so nobody in between can read it, Teqli included. If you can't be
joined directly, changes go through Google Drive instead and take a few seconds longer.

## Comments

Press the speech bubble at the top and then a place on the design. Others can answer, and mark it as done.

Without Google Drive, **Copy long link** gives you a link with the whole design inside it. Nothing is uploaded. A design with
pictures makes a very long link, which some chat apps cut short: send the .teq file instead. If you change the design, share a
new link.

## Saving to Google Drive

Teqli saves a moment after you stop changing things, and only sees the files it made. Google asks you to connect again after
about an hour. If you see **Reconnect Drive** under the design's name, press it. Until then your work is safe on this device.

Without internet, carry on. When you're back, Teqli joins your work with what you did on other devices. If the same thing was
changed in both places, it shows both and asks which to keep.

The desktop app keeps designs on your computer and doesn't use Google Drive.

## Saving pictures of any part

Select a layer, a group or a few of them, and open **Export** at the bottom of the **Look** panel. Press **+** for each size you need:
0.5× to 4×, or a width or height in pixels, as PNG, JPG, WebP, SVG or PDF. The sizes stay with the layer, so next time it's one press.
With nothing selected, the same section saves the screen, with its background or without.

- **⇧⌘C** copies what is selected as a picture, to paste into a chat, a document or an email. **Copy as SVG** is in the right-click menu.
- **Share → Export many at once…** saves any screens and layers you tick, as one .zip. A `/` in a layer's name makes a folder.
  All the screens can also go in one PDF.

## Handing over to a developer

Select a layer and open **Code**, or right-click it and choose **Values and code**. It lists the layer's size, colours and letters, with
the shared names they follow. Press one to copy it. Under them is the code for that layer, in CSS, SwiftUI, Compose or Flutter. Hold
**Alt** and point at another layer to see the gap between them.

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
| Figma, a whole frame | The [plugin](https://github.com/teqpace-services/teqli/tree/main/plugins/figma) keeps text and its styles, auto-layout, pictures, and every fill and shadow. Import it in Figma's desktop app under **Plugins → Development** |
| A design system | A design tokens file, or Figma's variables through the plugin: **Style → More → Bring in tokens…** ([more](style.html#a-design-system-you-already-have)) |

From Lottie, these don't come across: outlines that change shape, trimmed lines, repeaters and formulas. Teqli lists what it skipped.
