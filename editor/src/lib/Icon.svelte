<script lang="ts">
  const PATHS = {
    select: "M6 4l12 7-5 1.6L10.6 18z",
    rect: "M5 7h14v10H5z",
    ellipse: "M12 5a7 7 0 100 14 7 7 0 000-14z",
    text: "M6 7V5h12v2M12 5v14M9.5 19h5",
    frame: "M8 3v18M16 3v18M3 8h18M3 16h18",
    group: "M5 5h8v8H5zM11 11h8v8h-8z",
    path: "M4 17C7 5 17 19 20 7",
    pen: "M12 3l5 9-3 7h-4l-3-7zM12 3v9M9 21h6",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01",
    teqon: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.7 9.6 9z",
    polygon: "M12 4l7 5-2.7 9H7.700L5 9z",
    star: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.700 9.600 9z",
    line: "M5 19L19 5",
    arrow: "M5 19L19 5M10 5h9v9",
    component: "M12 3l4 4-4 4-4-4zM12 13l4 4-4 4-4-4zM6 8l4 4-4 4-4-4zM18 8l4 4-4 4-4-4z",
    instance: "M12 4l8 8-8 8-8-8z",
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
