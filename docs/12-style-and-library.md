# Style, history and the asset library: the plan

Status: **planning**. Nothing here is built. We agree on part 1 first, then draw it, then build it.

- [Part 1: Style](#part-1-style) (being planned now)
- [Part 2: Asset library](#part-2-asset-library) (outline)
- [Part 3: History](#part-3-history) (version control, new)
- [Part 4: What it all stands on](#part-4-what-it-all-stands-on) (projects, real fields, accessibility, tests)
- [The first version](#the-first-version)
- [Order of work](#order-of-work)
- [Choices](#choices)

---

# Part 1: Style

**Style** replaces the Brand page and the "Shared values" list. It holds everything that makes designs look like one family.

## 1.1 Never empty

Every new project starts with a complete, good-looking style. People change what they want and leave the rest.
There are two ways to work on it:

| | Simple | Advanced |
|---|---|---|
| For | Anyone who wants it to look right quickly | Designers and teams |
| Shows | About 10 choices | The whole tree of names |
| You change | Colours, fonts, button style, header style, icons, logo | Any single value, and you can add your own |
| The rest | Worked out by Teqli from your choices | Filled in, and every value can be changed |

**Suggestion: they are one style at two depths, not two separate styles.** Simple shows the few choices that steer
everything else.

- Simple to Advanced: nothing changes on the board. You see more of what was already there.
- Advanced to Simple: values changed by hand are kept, and marked "changed by hand". Changing the main colour in
  Simple asks before replacing them.
- The choice is made on the Style page. It starts as Simple in the editor's Simple mode and Advanced in Pro, and can be
  changed separately.

## 1.2 When a new project opens

1. The project starts with your last saved style, or Teqli's own if you have none. Nobody has to fill in a form before
   drawing.
2. Opening **Style** shows Simple or Advanced, already filled in.
3. A **live sample** beside it (a heading, text, button, field, card and icons) changes as you choose.
4. **Use in this design** and **Save for my other designs** are separate, so trying something never changes other work.

Other ways to begin: from a logo or picture, from an existing design, or from a ready-made style.

## 1.3 Simple: what is filled in

| Choice | Filled in with | How you change it |
|---|---|---|
| Primary colour | One strong colour | Colour picker. Teqli makes 50 to 900 from it |
| Secondary colour | A colour that suits the primary | Picker, or "choose one for me" |
| Background and text | Near-white and near-black, with dark versions | Picker. Warns when text is hard to read |
| Fonts | Bricolage for headings, Public Sans for text | Choose a pair, or add your own |
| Headings | Normal size, heavy | Small, normal or large; light or heavy |
| Button style | Soft, medium corners | Pictures of the ten looks, drawn in your colours |
| Page header | Logo left, menu right | Pictures of a few arrangements |
| Corners and space | Medium, normal | Two sliders: sharp to round, tight to roomy |
| Icons | Teqons, line, regular, round | Pictures of the same icons in each style |
| Logo | A placeholder with the project's first letter | Drop in a file. Asks for a version for dark backgrounds |
| Movement | Buttons squash when pressed, things slide up | Try each one on the sample |

## 1.4 Advanced: what is filled in

The same style, with every name open. Names can be nested as deep as needed.

### Colours

- **Palette:** Primary, Secondary, Accent, Neutral, Success, Warning, Error, Info. Each has 50, 100, 200 to 900
  (8 colours with 10 steps, so 80 values).
- **Jobs**, which point to the palette:
  - `Background`: Page, Card, Raised, Overlay
  - `Text`: Strong, Normal, Quiet, Link, Disabled, On primary
  - `Border`: Normal, Strong, Focus
  - `Action`: Normal, Hover, Pressed, Disabled
  - `Status`: Success, Warning, Error and Info, each with Fill and Text

### Words

| Name | Size / line height | Name | Size / line height |
|---|---|---|---|
| Display | 56 / 60 | Body, Large | 18 / 28 |
| Heading 1 | 40 / 46 | Body, Normal | 16 / 24 |
| Heading 2 | 32 / 38 | Body, Small | 14 / 20 |
| Heading 3 | 26 / 32 | Label | 14 / 18 |
| Heading 4 | 22 / 28 | Button | 16 / 20 |
| Heading 5 | 18 / 24 | Caption | 12 / 16 |
| Heading 6 | 16 / 22 | Code | 14 / 22 |

Each keeps its font, size, weight, line height and letter spacing together.

### Space, corners, lines, shadows

- `Space`: 2, 4, 8, 12, 16, 24, 32, 48, 64
- `Corners`: None 0, Small 6, Medium 12, Large 20, Round
- `Line`: Thin 1, Normal 2, Thick 4
- `Shadow`: Low, Middle, High, Focus ring

### Movement

- `Time`: Quick 150 ms, Normal 250 ms, Slow 400 ms
- `Arrive`, `Leave`, `Press`, `At rest`, `Error`
- `Personality`: the five sliders, shared by everything that lives

### Icons and logos

- `Icon`: style, weight, corners, main colour, accent colour, and sizes 16, 20, 24 and 32
- `Logo`: Full, Mark only, On light, On dark, and the clear space around it

### Elements

Values for each element, which point to everything above. The first set:

- `Button`: Primary, Secondary, Outline, Quiet and Danger, in Small, Medium and Large
- `Icon button`, `Text field`, `Search`, `Checkbox`, `Switch`, `Card`, `List row`, `Page header`, `Bottom tabs`,
  `Message`, `Dialog`, `Progress`

Each has its states: normal, hover, pressed, focused, off, loading and error, where they apply.

## 1.5 How names work

Each level points to the one before:

```
Colours / Primary / 500      = #......          the real value
Text / Link                  -> Colours / Primary / 500
Button / Primary / Fill      -> Action / Normal -> Colours / Primary / 500
```

- **Use one anywhere:** type `/` in any field that can follow a value, then search. The field shows the name.
- **Only what fits is offered:** a corner field doesn't list colours.
- **Rename and move safely:** designs remember the value itself, not its name.
- **Delete safely:** Teqli shows where it is used and asks what should replace it.
- **No circles:** a value can't point back to itself.
- **Let go of one:** any layer can stop following a value and keep how it looks now.

## 1.6 Modes of a style

("Version" is kept for part 3, where it means a saved point in time.) One name can hold several values. Light and Dark are always there. In Advanced you can add more, such as Comfortable and
Compact, or Client A and Client B. The ten looks in part 2 work the same way.

## 1.7 Where a style lives

A style is saved once and can be used by many designs. Each design keeps its own copy, so the file works anywhere. When
the saved style changes, a design says so and asks before updating. Each published style has a version: see 3.5.

## 1.8 The page

- **Left:** sections (Colours, Words, Space, Corners, Shadows, Movement, Icons, Logo, Elements) with search
- **Middle:** the values. Simple shows pictures to choose from; Advanced shows the tree
- **Right:** the live sample, with Light and Dark
- **Phone:** one section at a time, with the sample above
- **Share:** a style guide page as a link or PDF, and the names as code for web, Flutter, Android and iOS

## 1.9 What happens to existing work

- A saved brand becomes a style: main to Primary, accent to Secondary, paper to Background, ink to Text. Font, logos and
  movement come along.
- Shared values keep their links and go in a group called "From before".
- No existing design may change how it looks. A check compares pictures from before and after.
- Newer files must still open in older players, as promised, so players get the final colours and sizes too.

---

# Part 2: Asset library

**First release: 12 elements in three looks** (Clean, Soft, Playful). The lists below are where it grows to. *Since 20 Dec
2026 all ten looks are built, each on one of the first three, and every element is checked in each of them, light and dark.*

## 2.1 Ten looks

Clean, Soft, Outline, Bold, Round, Raised, Glass, Paper, Glow, Playful. Each look is a set of values for the Elements
level in part 1, with corrections by hand. Any brand works with any look, and one switch changes a whole design.

## 2.2 UI elements: 88

| Group | Elements |
|---|---|
| Actions (10) | button, icon button, button group, split button, floating button, link, chip, share, like, copy |
| Forms (16) | text field, password, search, text area, dropdown, checkbox, radio, switch, slider, stepper, date, time, code boxes, file upload, star rating, colour picker |
| Navigation (11) | top bar, bottom tabs, tabs, segmented control, side menu, drawer, breadcrumbs, page numbers, step tracker, menu, command finder |
| Feedback (12) | toast, banner, dialog, bottom sheet, tooltip, popover, badge, progress bar, progress ring, spinner, skeleton, empty state |
| Content (14) | card, list row, avatar, avatar group, table, accordion, carousel, gallery, quote, tag, timeline, big number, price card, calendar |
| Charts (7) | line, bar, ring, gauge, sparkline, activity rings, countdown |
| Chat and media (9) | chat bubble, typing dots, comment, notification, audio player, video player, voice note, story ring, call controls |
| Money and shopping (9) | bank card, balance, transaction row, payment method, amount keypad, receipt, product card, cart row, coupon |

## 2.3 Screens and flows

Getting in, everyday screens, money, difficult moments (no internet, empty, error, confirm delete, permission), and
website sections.

## 2.4 Animation

### Loading: simple shapes (12)

Dots, ring, bar, pulse, wave, bouncing ball, orbit, blocks, blob that changes shape, line that draws itself, skeleton,
counting number.

### Loading: with a feeling (12)

The same wait can feel different. Each feeling can be worn by dots, a blob or a mascot.

| Feeling | What it does | Good for |
|---|---|---|
| Excited | Bounces, can't keep still, looks at where the result will appear | Orders, rewards, new content |
| Fear of the unknown | Huddles, peeks out, jumps back, then comes a little closer | First-time setup, results, a big reveal |
| Curious | Leans in and looks around | Search, discovery |
| Nervous | Trembles, glances left and right | Payments being checked, exam results |
| Hopeful | Looks up, rises a little, settles | Applications, approvals |
| Patient | Breathes slowly | Long jobs |
| Bored | Sighs, taps, rolls over | When a wait goes on too long |
| Sleepy | Nods off, wakes with a start | Night mode, work in the background |
| Focused | Frowns, works steadily | Saving, exporting |
| Determined | Pushes something heavy along | Uploads, big files |
| Confused | Tilts its head, scratches it | Trying again, weak connection |
| Proud | Stands tall as it nears the end | The last moments of a long job |

### A wait is a story

A loader isn't one loop. It can move through these parts, and the app only says which one it is in:

1. **Starts** quietly. Waits under about half a second show nothing, so the screen doesn't flash
2. **Waits** with its feeling
3. **Takes long:** the feeling changes by itself, for example from excited to bored, with words such as "Still working"
4. **Nearly there,** when the app knows how far it is
5. **Ends** as done (relief, joy) or failed (sorry, with a way to try again)

### Everything else

- **Arriving and leaving:** we have 5 ways in and none out
- **Between screens:** push, rise, fade, a card that grows into a page
- **Small reactions:** press, like, save, add to cart, copy, pull to refresh
- **Success and failure:** ticks, confetti, relief, shakes, sorry
- **Words and lists:** letter by letter, counting numbers, rows arriving in turn

### Rules for all of them

- Colours, speed and personality come from Style
- Each has a calm version for people who ask their device for less motion
- Screen readers hear "Loading", "Done" or "Failed"
- Serious moments, such as payments or health results, suggest calm feelings first, never jokes

## 2.5 Living things and decoration

Mascots, pets, faces with moods, reacting emoji. Backgrounds, patterns, dividers, frames, stickers, device mockups and
illustrations for empty screens.

## 2.6 What Teqli must learn first

Dragging and typing, values that fill bars and charts, scrolling, and blur behind a layer.

---

# Part 3: History

Version control for designs and styles, in plain words. People see **History**, **Versions** and **Copies to try**, not
commits and branches. **Git does the work underneath** (suggested).

| People see | Git underneath |
|---|---|
| Project | Repository: its designs, style, pictures and fonts |
| Named version | Commit |
| Copy to try | Branch |
| Bring it in | Merge, done by Teqli layer by layer, never line by line |
| Published style version | Tag |
| Automatic version | Not in Git: a separate list on this device, thinned out over time |

## 3.1 What we have now

Undo keeps 200 steps, but they are gone when the page is reloaded or another design is opened. There is no history.
Files are plain text with a fixed ID on every layer, which is what comparing and merging need.

## 3.2 History, for everyone

- **Kept without asking:** Teqli keeps a version when you pause after real changes, and always before something big, such
  as a new style, a resize or an update from a library.
- **Named versions:** "Sent to client", "Approved". Named ones are never cleared away.
- **A timeline of small pictures** with the time and what changed: "Moved the title", "Primary colour changed".
- **Look back safely:** opening an old version doesn't change the current one.
- **Bring back** the whole design, or only one layer, one colour or one style value. Bringing back adds a new version,
  so nothing is lost.
- Works without an account or internet. Older automatic versions are thinned out to save space: all from today, then one
  per day, then one per week.

## 3.3 Comparing

- Two versions **side by side**, or one over the other with a slider
- Changed layers are outlined, with a list of what was added, removed and changed
- Movement too: both versions **play together**, since motion and personality can also change

## 3.4 Copies to try

- **Try something** makes a copy of the design to experiment in. The original stays safe.
- **Bring it in** shows every change, and you choose which to take.
- Changes to different things join by themselves. When both sides changed the same thing, you see a picture of each and
  choose one.

## 3.5 Versions of a style and a library

This is where version control matters most, because one change reaches many designs.

- Changes stay a draft until you **publish** them, with a short note
- Versions are numbered. Small ones (a shade changed) and big ones (a name removed) are marked differently
- A design shows "Style 3 is ready", with before and after pictures of **that design**, then: update, or stay on 2
- A removed name says what replaces it, so designs don't break

## 3.6 Where Git runs

- **Files made for Git:** layers always in the same order, pictures and fonts as separate files stored once. A small
  change is then a small change in Git too
- **Desktop app:** a normal folder with real Git, which any Git tool can open
- **Web editor:** Git inside the browser, with history kept on that device. A single .teq file can still be saved and sent
- **GitHub, later:** send and receive a project. The person signs in themselves. From a web page this probably needs a
  small server of ours, so we test it before promising it
- **Command line:** `teqli diff` and `teqli merge`, so Git can join two people's work in one file
- **Pull requests with pictures:** a GitHub check adds before and after pictures and the list of changes

**Try first, before building on it:** a small test of Git in the browser, for speed and space with a design full of photos.
If it fails, the web editor keeps the same screens with simpler storage, and Git stays in the desktop app.

**Tried on 20 Dec 2026, and it works.** With 16 MB of photos the first version takes about 0.2 seconds and later ones under
0.01. Fifty versions take 16.1 MB, because each photo is stored once. Teqli writes Git's own format itself (1.3 KB) instead of
adding a 72 KB library, and real Git reads the result.

**Done on 20 Dec 2026:** the desktop app keeps a real Git folder (**Keep in a Git folder…**, then every named version goes
there), `teqli diff` and `teqli merge` work as Git's own diff and merge for `.teq` files, and a style has numbered editions
with a note, a mark when names were taken out, and before and after pictures of each design.
**Done on 21 Dec 2026:** pull requests with pictures. A GitHub check (`.github/workflows/designs.yml`) adds before and after
pictures of each changed design and the list of changes.
**Not built yet:** sending and receiving a project with GitHub. Copies to try are separate projects, not branches in the
saved Git folder.

## 3.7 What waits

Seeing who changed what across a team, review and approval, and working together live need accounts or a shared place to
keep files. They belong with hosted sync and comments on the [roadmap](07-roadmap.md). History is built so they can be
added without starting again.

---

# Part 4: What it all stands on

1. **Projects with pages and screens.** Today a design is one board. A project holds **pages** ("Sign up", "Home",
   "Ideas"), and a page is one big canvas with many **screens** on it. The whole project shares one style, its pictures
   and its fonts. Screens can be linked, across pages too ("pressing this opens that"), and played as a flow. Teqli
   points out buttons that lead nowhere and screens that can't be reached. A project is what Git keeps. Existing designs
   open as a project with one page and one screen.
2. **Real form fields.** Teqli draws the look and the life; a real web, Android or iPhone field does the typing. Autofill,
   the right phone keyboard, pasting and screen readers then work. The same goes for choosing a date or a file.
3. **Accessibility in every element.** A label, keyboard use, visible focus, a touch area of at least 44 by 44, readable
   contrast and a calm version. An element without them doesn't enter the library.
4. **Real content tests.** One button shows an element with long words, Yoruba accents, ₦ amounts, right-to-left text,
   very large text, and nothing at all. The same checks run by themselves on every piece in the library.
5. **Bring in a design system** from Figma variables or design token files, and send ours out the same way. *Done:
   Style → More, and the Figma plugin's "Save variables as tokens".*
6. **A speed limit for living things.** Each piece has a budget. What is off screen sleeps. Tested with twenty living
   elements on a modest Android phone.
7. **Vibration and small sounds.** Optional, off by default, and part of Style. *Done: Style, Movement, and the `feel` reaction.*
8. **Community pieces.** Anyone can offer one. It must pass the same automatic checks, name its maker and have an open
   licence. A person looks at it before it is listed. *Done: [community/](../community/README.md), checked on every pull request, and listed under
   Insert → Yours → From the community.*

---

# The first version

What designers get to test. Complete in what it does, small in how much there is of it.

| In it | Comes later |
|---|---|
| Projects with pages and many linked screens | Live editing together, comments |
| Style, Simple and Advanced, filled in, Light and Dark | More modes, community styles |
| `/` to use a value in any field that can follow one | |
| History: named versions, going back, copies to try | GitHub send and receive. *Built 21 Dec 2026:* pull request pictures |
| 12 elements in three looks, with all their states | *Built 20 Dec 2026:* the other 76 elements, seven looks, living things and decoration |
| Real typing, dragging, and values that fill bars | *Built 21 Dec 2026:* scrolling, swipes, 7 charts, background blur and the Glass look |
| 6 loaders: dots, ring, bar, excited, fear of the unknown, patient | *Built 20 Dec 2026:* the other 18 loaders |
| 5 ways to arrive, 5 to leave, success and failure | *Built 20 and 21 Dec 2026:* screen-to-screen movement (slide, rise, fade, grow), words that write themselves in a letter or a word at a time, and lists whose rows come in one by one |
| One flow made from it all: sign up, code check, welcome | *Built 21 Dec 2026:* sending money, when things go wrong, and a website home page made of sections |
| Accessibility, real content tests and the speed limit | *Built:* vibration and sounds, bringing in from Figma, community pieces |

The 12: button, icon button, text field, search, checkbox, switch, card, list row, bottom tabs, toast, dialog, progress bar.

**Ready when:** a designer who has never seen it opens a new project, sets their colours and logo, and makes the sign-up
flow in their own style without help.

---

# The website

Asked for on 20 Dec 2026. The look of teqli.teqpace.com was right and stays. Its structure, sections and contents were
written again. The pages are in `site/pages`, the living pieces on them in `site/live`, and `site/build.mjs` puts them together.

| Section | What it must do |
|---|---|
| Top | Say what Teqli is and who it is for in one line, with one main button and something alive to touch |
| What you can make | Buttons and icons, whole apps, websites, print. Each one real and working on the page |
| How it works | Draw, bring it to life, play, ship, shown with the real editor |
| What makes it different | Layers that answer people instead of replaying a recording, felt side by side |
| Style, library and History | One part each, added as each is finished |
| For developers | Web, Flutter, Android, iPhone and React Native, with the real code for each |
| Examples | Opened in the editor with one press |
| Open source | The licence, what is free, GitHub and how to take part |
| Questions | Price, privacy, where work is kept, bringing in from Figma, who owns the designs |
| Foot | Guide, examples, file format, changes, licence, contact |

- **Pages of their own:** Features, Examples, Developers, Guide, What's new.
- **Only what is true:** nothing is shown that isn't built, and no made-up numbers, logos or quotes. Designers' own words
  go in only with their permission.
- **Also checked:** phones, dark look, keyboard and screen readers, reduced motion, speed, and how links look when shared.

# Order of work

1. Draw the first version on the canvas, with its phone screens (**done**, 20 Dec 2026)
2. The living q everywhere, and dark icon tiles in Insert (**done**, 20 Dec 2026)
3. Projects with pages and many screens (**done**, 20 Dec 2026)
4. Test Git in the browser, then build History on it, so every later change to a design can be undone
   (**built**, 20 Dec 2026)
5. Style, and moving existing brands and shared values across (**built**, 20 Dec 2026)
6. Real fields, dragging, and values that fill bars (**built**, 20 Dec 2026)
7. The 12 elements in three looks, the Library panel, real content tests and accessibility checks (**built**, 20 Dec 2026)
8. Loaders, arriving and leaving, and the sign-up flow (**built**, 20 Dec 2026)
9. **The website**, structured and written again ([plan](#the-website)). Drawn on the canvas first (**drawn and built**, 20 Dec 2026)
10. **The first version goes to the designers** ([what to send them](13-designers-test.md))
11. What they say comes first. Then: bringing in from Figma, GitHub, scrolling and background blur, the other looks and
    elements group by group, vibration and sounds, community pieces, living things and decoration

# Choices

| Choice | Answer |
|---|---|
| Name of the page | **Style** (agreed) |
| Logo | **The living q** (agreed 20 Dec 2026) |
| New projects start filled in, with Simple and Advanced | **Yes** (agreed) |
| Simple and Advanced are one style at two depths | Suggested |
| A style is saved once and shared; designs ask before updating | Suggested |
| Colour steps are called 50 to 900; Simple says lighter and darker | Suggested |
| Version control is part of the plan | **Yes** (agreed) |
| Git is the base, shown to people as History | Suggested |
| History is built before Style | Suggested |
| The eight additions in part 4 | **Yes** (agreed) |
| First release: 12 elements in three looks | **Yes** (agreed) |
| What the first version holds | Suggested |
| Teqli's own starting colours | To choose on the canvas |
