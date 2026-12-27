# Teqli in Claude

Ask Claude for a design and change it by hand right beside the chat. You and Claude work on the same design, and what
either of you does shows up for the other.

## Add it

[Add Teqli to Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Teqli&connectorUrl=https%3A%2F%2Fmcp.teqli.teqpace.com%2Fmcp),
or do it by hand:

1. In Claude, open **Settings**, then **Connectors**, and choose **Add custom connector**.
2. Give it the name `Teqli` and this address: `https://mcp.teqli.teqpace.com/mcp`
3. Press **Connect**, then **Continue with Google**, and leave the box about Google Drive ticked.

In a Team or Enterprise plan, an owner adds it first. In Claude Code, run:

```bash
claude mcp add --transport http teqli https://mcp.teqli.teqpace.com/mcp
```

## Ask for something

- "Make a flyer for our Sunday harvest service, with the title bouncing in."
- "Open my wedding invitation in Teqli and make the date bigger."
- "Export it as a PDF for the print shop."

Claude picks a template, writes your words into it and looks at the result. When it opens the design, press **Edit** if
it is shown in the chat. Then click, drag and type on the design itself. Say "make this bigger" and Claude knows which
layer you have picked.

To have something fixed, press **C** or the speech bubble below the design, press the thing, say what should change, and
press **Send to Claude**. It goes into the chat with exactly what you pressed, and Claude's changes show up on the design.
Choose **Add another** to comment on several things and send them together.

To use a photo from your computer, add it in the editor beside the chat.

## Where designs are kept

In a folder called Teqli in your own Google Drive. The same designs open at
[teqli.teqpace.com](https://teqli.teqpace.com/editor/), each with a short link. A design is private until you open its link
and choose who can see it. Teqli keeps no copy, and can't see your other files. [More about privacy](../privacy/)

## What it can't do yet

- Make videos from the chat. Use **Share**, then **Video, GIF or Lottie…**, in the editor.
- Open a design somebody shared with you, until you have opened its link in your browser once.

## When something is wrong

- **It asks you to connect again:** Google's permission ended. Connect once more, and nothing is lost.
- **It says a box needs ticking:** connect again and leave the Google Drive box ticked. Without it there is nowhere to
  save.
- **To take it away:** remove Teqli in Claude's connectors, and in your
  [Google Account](https://myaccount.google.com/connections). Your designs stay in your Drive.

Something else? Write to [hello@teqpace.com](mailto:hello@teqpace.com).
