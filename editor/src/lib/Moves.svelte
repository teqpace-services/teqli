<script lang="ts">
  /** A small shape that does what the preset does, so people can see it before they pick it. */
  const { id }: { id: string } = $props();
</script>

<span class="demo" aria-hidden="true"><i class={id}></i>{#if ["playful", "shy", "curious", "character"].includes(id)}<u class={id}></u>{/if}</span>

<style>
  .demo { position: relative; flex: none; width: 44px; height: 44px; border-radius: 13px; background: var(--field); display: grid; place-items: center; overflow: hidden; }
  i { width: 18px; height: 18px; border-radius: 6px; background: var(--accent); animation: breathing 3s ease-in-out infinite; }
  .none { animation: none; }
  .bounce-in, .slide-up, .slide-in, .fade-in, .drop { animation-delay: -1.4s !important; }
  u { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: var(--bright); left: 19px; top: 19px; animation: pointer 4s ease-in-out infinite; }
  .bounce-in { animation: bounce-in 2.8s infinite; }
  .slide-up { animation: slide-up 2.8s infinite; }
  .slide-in { animation: slide-in 2.8s infinite; }
  .fade-in { animation: fade-in 2.8s infinite; }
  .drop { animation: drop 2.8s infinite; }
  .write-in, .word-by-word { width: 28px; height: 6px; border-radius: 3px; animation-delay: -1.4s !important; }
  .write-in { animation: write 2.8s steps(7, end) infinite; }
  .one-by-one { width: 24px; height: 5px; border-radius: 3px; background: none; box-shadow: 0 -8px 0 var(--accent), 0 0 0 var(--accent), 0 8px 0 var(--accent); animation: rows 2.8s infinite; animation-delay: -1.4s !important; }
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
  .bouncy, .button { animation: press 2.4s infinite; border-radius: 9px; width: 26px; }
  i.playful, i.character { animation: follow 4s ease-in-out infinite; }
  i.curious { animation: lean 4s ease-in-out infinite; }
  i.shy { animation: shy 4s ease-in-out infinite; }
  u.shy { animation: chase 4s ease-in-out infinite; }
  @keyframes breathing { 50% { transform: scale(1.1, 1.14); } }
  @keyframes bounce-in { 0%, 8% { transform: scale(0); } 22% { transform: scale(1.22); } 32%, 100% { transform: none; } }
  @keyframes slide-up { 0%, 8% { transform: translateY(34px); } 30%, 100% { transform: none; } }
  @keyframes slide-in { 0%, 8% { transform: translateX(-36px); } 30%, 100% { transform: none; } }
  @keyframes fade-in { 0%, 8% { opacity: 0; } 42%, 100% { opacity: 1; } }
  @keyframes rows { 0%, 8% { box-shadow: 0 -8px 0 transparent, 0 0 0 transparent, 0 8px 0 transparent; } 18% { box-shadow: 0 -8px 0 var(--accent), 0 0 0 transparent, 0 8px 0 transparent; } 28% { box-shadow: 0 -8px 0 var(--accent), 0 0 0 var(--accent), 0 8px 0 transparent; } 38%, 100% { box-shadow: 0 -8px 0 var(--accent), 0 0 0 var(--accent), 0 8px 0 var(--accent); } }
  @keyframes write { 0%, 8% { clip-path: inset(0 100% 0 0); } 60%, 100% { clip-path: inset(0); } }
  @keyframes drop { 0%, 8% { transform: translateY(-36px); animation-timing-function: ease-in; } 22% { transform: none; animation-timing-function: ease-out; } 29% { transform: translateY(-8px); animation-timing-function: ease-in; } 36%, 100% { transform: none; } }
  @keyframes pop-out { 0%, 40% { transform: none; } 48% { transform: scale(1.22); } 60%, 92% { transform: scale(0); } 93% { transform: none; opacity: 0; } }
  @keyframes sink { 0%, 40% { transform: none; opacity: 1; } 62%, 92% { transform: translateY(20px); opacity: 0; } 93% { transform: none; opacity: 0; } }
  @keyframes slide-out { 0%, 40% { transform: none; opacity: 1; } 62%, 92% { transform: translateX(34px); opacity: 0; } 93% { transform: none; opacity: 0; } }
  @keyframes fade-out { 0%, 40% { opacity: 1; } 66%, 92% { opacity: 0; } }
  @keyframes fly-off { 0%, 38% { transform: none; } 47% { transform: translateY(5px) scaleY(0.8); } 64%, 92% { transform: translateY(-38px) scaleY(1.15); } 93% { transform: none; opacity: 0; } }
  @keyframes floating { 50% { transform: translateY(-7px) rotate(3deg); } }
  @keyframes swaying { from { transform: rotate(-14deg); } to { transform: rotate(14deg); } }
  @keyframes pulsing { 18% { transform: scale(1.22); } 40%, 100% { transform: none; } }
  @keyframes turning { to { transform: rotate(360deg); } }
  @keyframes press { 0%, 30% { transform: none; } 38% { transform: scale(1.2, 0.68); } 48% { transform: scale(0.9, 1.14); } 58%, 100% { transform: none; } }
  @keyframes pointer { 0%, 100% { transform: translate(-13px, -11px); } 33% { transform: translate(13px, -9px); } 66% { transform: translate(5px, 13px); } }
  @keyframes follow { 0%, 100% { transform: translate(-6px, -4px); } 38% { transform: translate(6px, -3px); } 71% { transform: translate(2px, 6px); } }
  @keyframes lean { 0%, 100% { transform: skewX(7deg); } 38% { transform: skewX(-9deg); } 71% { transform: scaleY(1.14); } }
  @keyframes shy { 0%, 25%, 100% { transform: translateX(-5px); } 45%, 80% { transform: translateX(9px) scale(0.86); } }
  @keyframes chase { 0%, 100% { transform: translate(-28px, 2px); } 45%, 80% { transform: translate(-9px, 0); } }
</style>
