import { QueryCache, QueryClient, QueryClientProvider, MutationCache } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { HttpError } from "../lib/http";
/** Clears private cached data if the server rejects the session. */
function logoutOnUnauthorized(error: unknown) {
  if (
    error instanceof HttpError &&
    error.status === 401 &&
    !["/login", "/register"].includes(location.pathname)
  ) {
    void client.cancelQueries();
    client.clear();
    location.assign("/login");
  }
}
const client = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.queryKey[0] !== "auth") logoutOnUnauthorized(error);
    },
  }),
  mutationCache: new MutationCache({ onError: logoutOnUnauthorized }),
  defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});
/** Supplies the shared query cache. */
export function Providers({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
