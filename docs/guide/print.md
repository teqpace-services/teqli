# Print

Teqli makes PDFs a print shop can use: CMYK inks, spot colours, bleed and crop marks.

## Start with the right size

In **Design → Board → Preset**, choose a paper size, or start from a print template. The board then knows how wide it is in
millimetres, and shows two lines: the outer one is the **bleed**, the inner one the **safe area**.

- Run backgrounds and pictures out to the bleed line. Paper is never cut exactly on the edge.
- Keep words inside the safe area.

## Save it

**Export → PDF for a print shop…**

| Choice | When |
| --- | --- |
| PDF/X-4 | Most shops today. Keeps see-through colours as they are |
| PDF/X-1a | Older shops that ask for it. See-through parts are flattened into a picture |
| Crop marks | On, unless the shop says they add their own |

The window lists anything worth fixing first: pictures too coarse to print sharply, words that are too small, or too close to the cut.

## Inks

Screen colours become the nearest CMYK mix. If you were given exact inks, type them in the same window, or name a **spot
ink** such as `PANTONE 186 C`. The PDF then asks for that ink by name. A shop can also send you its colour profile, an `.icc` file.

Some bright screen colours can't be printed with CMYK. The window shows what each will look like.

## Before a big order

Ask the shop for a printed proof. Colours depend on their paper and press, and Teqli's files are new: send one small job first.

On the [command line](cli.html): `teqli render card.teq.json -o card.pdf --print`.
