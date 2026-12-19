import { registerRelay } from "./server.ts";

export default function plugin(bb: Parameters<typeof registerRelay>[0]) {
  registerRelay(bb, "offset");
}
