import { createAppMounter } from "./mount-client";
import type { AppClient } from "./types";

const clients = import.meta.glob<AppClient>("./*/client.ts");
export const mountApp = createAppMounter(clients);
