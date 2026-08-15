import { cleanupToolProcesses } from "./tool-processes.mjs";

const allTools = {
  labelgen: Number(process.env.BAKELABEL_PORT || 6601),
  flyergen: Number(process.env.BAKEFLYER_PORT || 6602),
};
const requested = process.argv.slice(2);
const ids = requested.length ? requested : Object.keys(allTools);
const unknown = ids.filter((id) => !(id in allTools));

if (unknown.length) {
  console.error(`[cleanup-tools] onbekende tool(s): ${unknown.join(", ")}`);
  process.exit(2);
}

const tools = ids.map((id) => ({ id, port: allTools[id] }));
const killed = cleanupToolProcesses(tools);
if (killed.length === 0) {
  console.log(`[cleanup-tools] geen achtergebleven ${ids.join("/")}-processen`);
} else {
  for (const item of killed) {
    console.log(`[cleanup-tools] ${item.id} pid ${item.pid} op poort ${item.port} gestopt`);
  }
}
