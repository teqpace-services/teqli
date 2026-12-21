<script lang="ts">
  /** A small shape that does what the preset does, so people can see it before they pick it. */
  const { id }: { id: string } = $props();
</script>

<span class="demo" aria-hidden="true"><i class={id}></i>{#if ["playful", "shy", "curious", "character"].includes(id)}<u class={id}></u>{/if}</span>

<style>
  .demo { position: relative; flex: none; width: 2.75rem; height: 2.75rem; border-radius: 0.8125rem; background: var(--field); display: grid; place-items: center; overflow: hidden; }
  i { width: 1.125rem; height: 1.125rem; border-radius: 0.375rem; background: var(--accent); animation: breathing 3s ease-in-out infinite; }
  .none { animation: none; }
  .bounce-in, .slide-up, .slide-in, .fade-in, .drop { animation-delay: -1.4s !important; }
  u { position: absolute; width: 0.375rem; height: 0.375rem; border-radius: 50%; background: var(--bright); left: 1.1875rem; top: 1.1875rem; animation: pointer 4s ease-in-out infinite; }
  .bounce-in { animation: bounce-in 2.8s infinite; }
  .slide-up { animation: slide-up 2.8s infinite; }
  .slide-in { animation: slide-in 2.8s infinite; }
  .fade-in { animation: fade-in 2.8s infinite; }
  .drop { animation: drop 2.8s infinite; }
  .write-in, .word-by-word { width: 1.75rem; height: 0.375rem; border-radius: 0.1875rem; animation-delay: -1.4s !important; }
  .write-in { animation: write 2.8s steps(7, end) infinite; }
  .one-by-one { width: 1.5rem; height: 0.3125rem; border-radius: 0.1875rem; background: none; box-shadow: 0 -0.5rem 0 var(--accent), 0 0 0 var(--accent), 0 0.5rem 0 var(--accent); animation: rows 2.8s infinite; animation-delay: -1.4s !important; }
  .word-by-word { animation: write 2.8s steps(3, end) infinite; }
  .pop-out { animation: pop-out 2.8s infinite; }
  .sink { animation: sink 2.8s infinite; }
  .slide-out { animation: slide-out 2.8s infinite; }
  .fade-out { animation: fade-out 2.8s infinite; }
  .fly-off { animation: fly-off 2.8s infinite; }
  .floating { animation: floating 2.6s ease-in-out infinite; }
  .swaying { animation: swaying 2.2s ease-in-out infinite alternate; }
  .pulsing { animation: pulsing 1.6s infinite; }
  .turning { animation: turning 5s linear infinite; }
  .bouncy, .button { animation: press 2.4s infinite; border-radius: 0.5625rem; width: 1.625rem; }
  i.playful, i.character { animation: follow 4s ease-in-out infinite; }
  i.curious { animation: lean 4s ease-in-out infinite; }
  i.shy { animation: shy 4s ease-in-out infinite; }
  u.shy { animation: chase 4s ease-in-out infinite; }
  @keyframes breathing { 50% { transform: scale(1.1, 1.14); } }
  @keyframes bounce-in { 0%, 8% { transform: scale(0); } 22% { transform: scale(1.22); } 32%, 100% { transform: none; } }
  @keyframes slide-up { 0%, 8% { transform: translateY(2.125rem); } 30%, 100% { transform: none; } }
  @keyframes slide-in { 0%, 8% { transform: translateX(-2.25rem); } 30%, 100% { transform: none; } }
  @keyframes fade-in { 0%, 8% { opacity: 0; } 42%, 100% { opacity: 1; } }
  @keyframes rows { 0%, 8% { box-shadow: 0 -0.5rem 0 transparent, 0 0 0 transparent, 0 0.5rem 0 transparent; } 18% { box-shadow: 0 -0.5rem 0 var(--accent), 0 0 0 transparent, 0 0.5rem 0 transparent; } 28% { box-shadow: 0 -0.5rem 0 var(--accent), 0 0 0 var(--accent), 0 0.5rem 0 transparent; } 38%, 100% { box-shadow: 0 -0.5rem 0 var(--accent), 0 0 0 var(--accent), 0 0.5rem 0 var(--accent); } }
  @keyframes write { 0%, 8% { clip-path: inset(0 100% 0 0); } 60%, 100% { clip-path: inset(0); } }
  @keyframes drop { 0%, 8% { transform: translateY(-2.25rem); animation-timing-function: ease-in; } 22% { transform: none; animation-timing-function: ease-out; } 29% { transform: translateY(-0.5rem); animation-timing-function: ease-in; } 36%, 100% { transform: none; } }
  @keyframes pop-out { 0%, 40% { transform: none; } 48% { transform: scale(1.22); } 60%, 92% { transform: scale(0); } 93% { transform: none; opacity: 0; } }
  @keyframes sink { 0%, 40% { transform: none; opacity: 1; } 62%, 92% { transform: translateY(1.25rem); opacity: 0; } 93% { transform: none; opacity: 0; } }
  @keyframes slide-out { 0%, 40% { transform: none; opacity: 1; } 62%, 92% { transform: translateX(2.125rem); opacity: 0; } 93% { transform: none; opacity: 0; } }
  @keyframes fade-out { 0%, 40% { opacity: 1; } 66%, 92% { opacity: 0; } }
  @keyframes fly-off { 0%, 38% { transform: none; } 47% { transform: translateY(0.3125rem) scaleY(0.8); } 64%, 92% { transform: translateY(-2.375rem) scaleY(1.15); } 93% { transform: none; opacity: 0; } }
  @keyframes floating { 50% { transform: translateY(-0.4375rem) rotate(3deg); } }
  @keyframes swaying { from { transform: rotate(-14deg); } to { transform: rotate(14deg); } }
  @keyframes pulsing { 18% { transform: scale(1.22); } 40%, 100% { transform: none; } }
  @keyframes turning { to { transform: rotate(360deg); } }
  @keyframes press { 0%, 30% { transform: none; } 38% { transform: scale(1.2, 0.68); } 48% { transform: scale(0.9, 1.14); } 58%, 100% { transform: none; } }
  @keyframes pointer { 0%, 100% { transform: translate(-0.8125rem, -0.6875rem); } 33% { transform: translate(0.8125rem, -0.5625rem); } 66% { transform: translate(0.3125rem, 0.8125rem); } }
  @keyframes follow { 0%, 100% { transform: translate(-0.375rem, -0.25rem); } 38% { transform: translate(0.375rem, -0.1875rem); } 71% { transform: translate(2px, 0.375rem); } }
  @keyframes lean { 0%, 100% { transform: skewX(7deg); } 38% { transform: skewX(-9deg); } 71% { transform: scaleY(1.14); } }
  @keyframes shy { 0%, 25%, 100% { transform: translateX(-0.3125rem); } 45%, 80% { transform: translateX(0.5625rem) scale(0.86); } }
  @keyframes chase { 0%, 100% { transform: translate(-1.75rem, 2px); } 45%, 80% { transform: translate(-0.5625rem, 0); } }
</style>
