# Style

A style is one page that holds how everything looks: colours, letters, buttons, corners, space and movement. Change it once and
every design that uses it follows.

Open **Style** on the left. Every new project has one, already filled in, so you only change what you want to.

## Simple

Pick a **main colour**. Teqli makes ten shades of it, the greys that suit it, and colours for good, careful and wrong. Then
choose:

- **Second colour**, for the odd thing that should stand apart
- **Buttons**: one of ten looks. Clean, Soft and Playful, then Outline, Bold, Round, Raised, Glass, Paper and Glow.
  Every other element takes the same look
- **Letters** and how large headings are
- **Background and text**, **page header**, **icons**, **corners**, **space** and **movement**
- **Logo**. Until you add one, the first letter of the name stands in

The **live sample** shows your choices on a real screen, in light and dark. Under it, Teqli says how easy the words are to read,
and offers a fix when they aren't.

**Use in this design** puts the style on. **Save for other designs** keeps it for the next project.

Saving a style again makes its next edition: 2, then 3. Teqli asks what changed in a few words. A design that uses the
style then shows "“Your style” 3 is ready", with those words, a picture of that design now and with the update, and two
choices: **Update this project** or **Stay on this one**. When an edition takes names out, it is marked, and designs keep
their own copies of those names so nothing in them breaks.

## Advanced

Advanced shows every name in the style, such as **Text / Strong** or **Button / Background**. A name can have a value of its own or
follow another name, so a change travels to everything that follows it. Each name can also have its own value for the dark look.

## Buzzes and small sounds

In **Movement**, **Buzz when pressed** and **Small sounds** are off until you turn them on. Then whatever does something when
pressed gives a light tap, and switches and check boxes a lighter tick. A reaction in **Life** can choose another one:
*it went well*, *something went wrong* or *a thud*. Each phone makes them its own way and follows the person's own settings, so a
phone set to silent stays silent. Flutter apps play the phone's own click for every sound.

## A design system you already have

Under **More** (the arrow beside the style's name):

- **Bring in tokens…** reads a design tokens file: the W3C format that Figma, Tokens Studio and Style Dictionary use. Colours,
  sizes, times, text styles and shadows come in. A name the style already has takes the new value; the rest are added, in
  their groups. A file with a **Light** and a **Dark** side fills in both looks. One Undo takes it all back.
- **Save as a tokens file** writes the whole style the same way, so other tools and your code can use it. Names that follow
  another stay linked, as `{Palette.Primary.500}`.
- In Figma, the [plugin](https://github.com/teqpace-services/teqli/tree/main/plugins/figma)'s **Save variables as tokens**
  writes your file's colour and number variables, with a mode called Dark as the dark look.

## Using it while you draw

In **Look**, a colour, corner or text size can follow the style. Press the name beside it to choose another one, or the broken link to let
it go its own way.

## Designs from before

Brands you saved, and colours you shared between layers, are brought into Style by themselves. Nothing needs to be made again.
