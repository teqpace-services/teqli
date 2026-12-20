import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { dress } from "./lib/look";

dress();
export default mount(App, { target: document.getElementById("app")! });
