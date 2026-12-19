# Plugins

A plugin is one `.html` file that adds a small tool to the editor. Open them with **teqli → Plugins…** in the
browser editor, in Pro mode. The desktop app doesn't have them yet.

It runs in a box of its own. It can read and change the design that's open, and nothing else: not your other designs, your files,
or the internet. It could still pass on what it reads by opening another page in its box, so only add plugins from people you trust.

## Make one

```html
<meta name="teqli-plugin" content="Add a star">
<button class="main" id="go">Add it</button>
<script>
  document.getElementById("go").onclick = async () => {
    const { board } = await teqli.design();
    await teqli.add({
      type: "text",
      look: { x: board.width / 2, y: board.height / 2, width: 60, height: 60, text: "★", fontSize: 48, textColor: "#F4B23E" },
    });
  };
</script>
```

Save it as `star.html`, choose **Add a plugin file…**, then **Run**. Add it again after a change to replace it.

## What a plugin can ask for

Each of these returns a promise. One that can't be done is refused with a reason.

| Call | What it does |
| --- | --- |
| `teqli.design()` | The open design, without its pictures and fonts |
| `teqli.selection()` | The selected layers and everything in them |
| `teqli.add(layers)` | Adds one layer or a list, and selects them. Gives their ids |
| `teqli.change(id, look)` | Changes part of a layer's look |
| `teqli.remove(ids)` | Removes layers |
| `teqli.select(ids)` | Selects layers |
| `teqli.say(text)` | Shows a short message |
| `teqli.close()` | Closes the plugin |
| `teqli.on("select", f)` | Runs `f` with the ids whenever the selection changes |

Layers are the ones in the [file format](format.html). `x` and `y` are a layer's middle. To put one layer in another you add at
the same time, give the group an `id` and the other a `parent` with that id. Undo takes back what a plugin did.

The ones that come with Teqli are in [plugins/](https://github.com/teqpace-services/teqli/tree/main/plugins).
