import { mount } from "svelte";
import App from "./App.svelte";
import Chat from "./Chat.svelte";
import "./app.css";
import { claude } from "./lib/claude";
import { dress } from "./lib/look";
import { size } from "./lib/size.svelte";

dress();
size.wear();
export default mount(claude ? Chat : App, { target: document.getElementById("app")! });
