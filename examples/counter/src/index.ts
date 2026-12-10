import { createMachine } from "@aufi/dom";
import { machine } from "./machine";

const rendererRoot = document.getElementById("app");
if (!rendererRoot) throw new Error("Missing #app");

createMachine(machine, { rendererRoot });
