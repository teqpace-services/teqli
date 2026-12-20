# States and timelines

Personality is for how something feels. States and timelines are for when you want to decide exactly what happens.
They add to each other, so a button can slide in on a timeline and still squash when pressed.

## Other looks

Every layer starts in the state **idle**. In **Life**, **Other looks → Add a look** gives it another: moved, turned, scaled,
faded or recoloured. A sentence decides when it changes, and **Motion** decides how it gets there.

A switch is two sentences for the same press:

| When | Only when | It |
| --- | --- | --- |
| Pressed | it's in `idle` | changes to `on` |
| Pressed | it's in `on` | changes to `idle` |

## Timelines

Press **Timeline**, beside the zoom buttons, to open it.

1. Choose **New movement** and give it a length.
2. Select a layer and move the playhead.
3. Drag, turn or recolour the layer. Each change is remembered as a key at that moment.
4. Click a key to choose how it gets there: **Even**, **Soft**, **Springy** or **Jump**.

A timeline can play at the start and repeat. Otherwise it waits for a reaction or for your app, and one press can
move several layers because they share it.

## Good to know

- Moves and turns are **added** to where the layer is. Scale and opacity **multiply**. Colours replace.
- A timeline holds its last frame when it ends. **Stop** takes its effect away.
- The [toggle switch](../examples/#toggle-switch) and [like button](../examples/#like-button) use both together.
