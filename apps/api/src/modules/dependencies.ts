import type { Config } from "../config.js";
import type { Pool } from "pg";
import type { ModelProvider } from "./assistant/provider.js";
export interface ModuleDependencies {
  config: Config;
  pool?: Pool;
  model?: ModelProvider;
  draining?: () => boolean;
}
