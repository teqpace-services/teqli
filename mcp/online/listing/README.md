# Teqli in Claude's directory

The answers for the form at [claude.ai/directory/manage](https://claude.ai/directory/manage): **Submit new**, then
**MCP connector**. It needs a paid Claude plan. In a Team or Enterprise plan, an Owner sends it. The pictures are made
by `node tests/listing.mjs ../mcp/online/listing` in `editor/`.

## Connection

`https://mcp.teqli.teqpace.com/mcp`. Everyone uses the same address.

## Listing

| Field | Answer |
|---|---|
| Name | Teqli |
| One line | Make flyers, invitations, app screens and designs that move, then change them by hand right beside the chat. |
| Documentation | https://teqli.teqpace.com/docs/claude.html |
| Privacy policy | https://teqli.teqpace.com/privacy/ |
| Support | hello@teqpace.com |
| Address of the page | `teqli` (it can't be changed once published) |
| Icon | [icon.png](icon.png) |
| Categories | Creative, Sales and marketing (there is no Design) |

Description:

> Teqli is a free, open design tool whose designs can move and react. Ask Claude for a flyer, a social post, an
> invitation, a price list, a business card or an app screen. Claude starts from a template or a blank board, writes your
> words into it, looks at the result and fixes what is off.
>
> Then open the design beside the chat. It is the whole Teqli editor, not a preview: drag, type, pick colours, bring a
> layer to life and press Play. You and Claude work on the same design, and what one of you changes appears for the
> other. Pick a layer and say "make this bigger", and Claude knows which one you mean.
>
> Export as PNG, JPG, SVG, PDF, a print-shop PDF or Lottie. Your designs are kept in your own Google Drive, and open in
> the browser at teqli.teqpace.com too. Teqli reaches only the files it makes, and keeps no copy of your designs.

## Use cases

The form takes three: 1, 2 and 4 went in.

1. "Make a wedding invitation for Zuri and Kofi, Saturday 13 March at 1 pm, and open it so I can edit it."
2. "Make a yellow flyer for our harvest thanksgiving and give me a PDF for the print shop."
3. "Make a price list for my salon: wash and set $20, braids $45, colour $60, nails $18."
4. "Find my conference banner in Teqli and make the title bigger."

- **Needed first:** a Google account with Drive. Teqli itself is free and has no accounts.
- **Reads or writes:** both.

## Company

Teqpace Services Ltd, https://teqpace.com. The main contact is for the person who sends the form to fill in.

## Signing in

OAuth, always needed. Claude registers itself (dynamic client registration), so the client ID and secret stay empty.

## Data

- **Whose service it is:** the person who sends the form says. The tools and editor are our own. It keeps designs in the person's Google Drive through Google's public API, with
  their permission (`drive.file`).
- **Health data:** no. **Sponsored content:** no.
- **Links it opens:** `https://teqli.teqpace.com`

## Pictures

| File | What was asked |
|---|---|
| [1-invitation.png](1-invitation.png) | Make a wedding invitation for Zuri and Kofi, with their names bouncing in. |
| [2-harvest-flyer.png](2-harvest-flyer.png) | Make a flyer for our harvest thanksgiving on Sunday 14 March. |
| [3-price-list.png](3-price-list.png) | Make a price list for my salon. |
| [4-conference.png](4-conference.png) | Make a wide banner for the Makers conference. |

## Facts for the last page

The person who sends the form reads each statement and agrees to it themselves. What is true of Teqli:

- It moves no money, and makes no pictures, video or sound with AI models: designs are drawn from templates and layers.
- It doesn't ask for or keep the conversation. Tools get only what Claude sends them for the design.
- No tool's description talks about other tools or tells Claude how to behave (a test checks the first part). How to use them
  together is in the connector's instructions.
- Every tool has a title and says whether it only reads or can change things.
- The guide and the privacy page are public.
