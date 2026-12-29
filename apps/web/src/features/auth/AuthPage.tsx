import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { credentialsSchema, userSchema } from "@folio/contracts";
import { api, mutate } from "../../lib/http";
import { queryKeys } from "../../lib/queryKeys";
import { ErrorPanel } from "../../components/ui/Common";
/** Handles registration and login with persistent labels and validation. */
export function AuthPage({ register = false }: { register?: boolean }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  const navigate = useNavigate(),
    location = useLocation(),
    client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      mutate(
        api + "/auth/" + (register ? "register" : "login"),
        userSchema,
        "POST",
        credentialsSchema.parse({ email, password }),
      ),
    onSuccess: (user) => {
      client.clear();
      client.setQueryData(queryKeys.me, user);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith("/") && !from.startsWith("//") ? from : "/", { replace: true });
    },
  });
  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <div className="brand">
          Folio<span className="brand-mark">.</span>
        </div>
        <h1>{register ? "Create your workspace" : "Welcome back"}</h1>
        <p className="muted">Your notes, priorities and knowledge in one place.</p>
        <form
          className="form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <label>
            Email address
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (mutation.isError) mutation.reset();
              }}
            />
          </label>
          <label>
            Password
            <input
              required
              minLength={10}
              maxLength={128}
              aria-describedby={register ? "password-hint" : undefined}
              type={show ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (mutation.isError) mutation.reset();
              }}
            />
          </label>
          {register && (
            <small className="muted" id="password-hint">
              Use 10–128 characters.
            </small>
          )}
          <label className="check">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
            Show password
          </label>
          <ErrorPanel error={mutation.error} />
          <button disabled={mutation.isPending}>
            {mutation.isPending ? "Please wait…" : register ? "Create account" : "Sign in"}
          </button>
        </form>
        <p>
          {register ? "Already registered?" : "New to Folio?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </div>
    </main>
  );
}
