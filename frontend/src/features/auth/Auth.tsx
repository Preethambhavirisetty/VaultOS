import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { cache, client } from "../../lib/client";
import { Button } from "../../components/ui/button";
import GlassCard from "../../components/GlassCard";
export default function Auth({ registering }: { registering: boolean }) {
  const schema = z.object({
    email: z.email(),
    password: z
      .string()
      .min(registering ? 15 : 1)
      .max(256),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });
  const navigate = useNavigate();
  const auth = useMutation({
    mutationFn: async (value: z.infer<typeof schema>) =>
      (
        await client.POST(registering ? "/api/register" : "/api/login", {
          body: value,
        })
      ).data!,
    onSuccess: (user) => {
      cache.setQueryData(["me"], user);
      navigate("/");
    },
  });
  return (
    <main className="auth min-h-svh flex flex-col">
      <header className="brand">
        <i>V</i> VaulyOS
      </header>
      <section className="flex flex-1 items-center justify-center px-5 py-12">
        <GlassCard as="div" className="panel w-full max-w-md">
          <h1>{registering ? "Create an account" : "Welcome back"}</h1>
          <form
            className="mt-8 grid gap-5"
            onSubmit={form.handleSubmit((value) => auth.mutate(value))}
          >
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                required
                {...form.register("email")}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                autoComplete={registering ? "new-password" : "current-password"}
                {...form.register("password")}
              />
            </label>
            {registering && <small>Use at least 15 characters.</small>}
            {Object.entries(form.formState.errors).map(([field, e]) => (
              <p key={field} role="alert">
                {e.message}
              </p>
            ))}
            {auth.error && <p role="alert">{auth.error.message}</p>}
            <Button disabled={auth.isPending}>
              {registering ? "Create account" : "Sign in"}
            </Button>
          </form>
          <Button asChild>
            <Link
              className="authSwitch block"
              to={registering ? "/login" : "/register"}
            >
              {registering
                ? "Already registered? Sign in"
                : "New to VaulyOS? Create an account"}
            </Link>
          </Button>
        </GlassCard>
      </section>
    </main>
  );
}
