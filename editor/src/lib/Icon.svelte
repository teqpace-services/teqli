<script lang="ts">
  const PATHS = {
    select: "M6 4l12 7-5 1.6L10.6 18z",
    rect: "M5 7h14v10H5z",
    ellipse: "M12 5a7 7 0 100 14 7 7 0 000-14z",
    text: "M6 7V5h12v2M12 5v14M9.5 19h5",
    undo: "M9 7L5 11l4 4M5 11h9a5 5 0 010 10h-2",
    redo: "M15 7l4 4-4 4M19 11h-9a5 5 0 000 10h2",
    up: "M12 19V6M7 11l5-5 5 5",
    down: "M12 5v13M7 13l5 5 5-5",
    copy: "M9 9h10v10H9zM5 15V5h10",
    trash: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12",
    left: "M5 4v16M9 8h10v3H9zM9 14h6v3H9z",
    center: "M12 4v16M7 8h10v3H7zM9 14h6v3H9z",
    right: "M19 4v16M5 8h10v3H5zM9 14h6v3H9z",
    top: "M4 5h16M8 9h3v10H8zM14 9h3v6h-3z",
    middle: "M4 12h16M8 7h3v10H8zM14 9h3v6h-3z",
    bottom: "M4 19h16M8 5h3v10H8zM14 9h3v6h-3z",
  };
  let { name }: { name: keyof typeof PATHS } = $props();
</script>

<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
