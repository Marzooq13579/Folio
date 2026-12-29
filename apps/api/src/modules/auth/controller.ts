import type { ModuleDependencies } from "../dependencies.js";
import { credentialsSchema } from "@folio/contracts";
import { asyncRoute } from "../../middleware/http.js";
import { authenticate } from "./service.js";
import { revokeSession } from "./repository.js";

/** Creates the auth HTTP handlers and environment-sensitive cookie policy. */
export function authController(deps: ModuleDependencies) {
  const pool = deps.pool!;
  const cookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: deps.config.APP_ORIGIN.startsWith("https:"),
    path: "/",
  };
  const login = (register: boolean) =>
    asyncRoute(async (req, res) => {
      const { user, token } = await authenticate(pool, credentialsSchema.parse(req.body), register);
      res
        .cookie("folio_session", token, { ...cookie, maxAge: 7 * 24 * 60 * 60 * 1000 })
        .status(register ? 201 : 200)
        .json(user);
    });
  return {
    register: login(true),
    login: login(false),
    me: asyncRoute(async (_req, res) => {
      res.json(res.locals.user);
    }),
    logout: asyncRoute(async (req, res) => {
      await revokeSession(pool, req.cookies?.folio_session);
      res.clearCookie("folio_session", cookie).status(204).end();
    }),
  };
}
