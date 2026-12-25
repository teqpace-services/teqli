# History

Teqli keeps versions of your design as you work, so you can always go back, even after closing the page. Open **History**
with the clock button beside undo, or press **⌘⌥H** (**Ctrl Alt H**). On a phone, it is in the menu at the top left.

## Versions

A version is kept when you stop changing things for a moment, and before anything big. Each one says what changed, such as
"Moved Pip". To keep one for good, press **Name this** and call it something like "Sent to client".

Named versions are never cleared away. The others thin out with time: all of today's stay, then one a day for a month, then
one a week.

## Look back

Press a version to see it. Your design now stays safe while you look.

- **Bring it back** returns the whole design to that version. What you had is kept first.
- Press one layer, then **Bring back only this**. Everything else stays as it is now.
- **How it has changed** lists only the versions where that layer changed.

## Compare

Press **Compare** to see two versions **side by side** or **one over the other**, with a line you drag. Each change has a
number in the list and on the design. Press the arrow beside one to bring only that back. **Play both together** shows how
they move.

## Try something

**Try something** makes a copy to change as you like, while the real one stays as it was. When you like it, open History and
press **Bring it in**. Choose which changes to take. If you changed the same thing in both, you pick which one wins.

## Where it is kept

Versions stay in this browser, on this device. A project in Google Drive also keeps versions there, for about a month, and everyone who
can change the design sees the same ones, with who made them. Named ones are kept for good. Clearing the browser's data for this site
removes those on this device, and a `.teq` file holds the design without its history. To keep the named versions elsewhere, open the **More** menu in History and choose
**Save as a Git folder**. Any Git tool can open it.

In the desktop app the choice is **Keep in a Git folder…**. Pick an empty folder: the design goes in it as files, with
each named version as a commit. From then on, every version you name is added there too, so the folder is always up to
date for Git, GitHub Desktop or any other tool. Teqli only writes into folders it made, and stops if someone added
versions to the folder outside Teqli.

## Two people, one design, in Git

When a design is kept in Git, the `teqli` command lets Git show and join changes the way a person would say them,
instead of lines of text. Run this once in the repository:

```bash
git config diff.teqli.command "teqli diff"
```

```bash
git config merge.teqli.driver "teqli merge %O %A %B %P"
```

and add this line to its `.gitattributes`:

```
*.teq.json diff=teqli merge=teqli
```

`git diff` then says things like "~ New colour for Title: red → orange" and "+ Added Dot". When two people's work is
joined, what only one of them changed is taken. Where both changed the same thing, yours stays, Git calls it a
conflict, and the list says what the other person did, so you can bring it in from History.
