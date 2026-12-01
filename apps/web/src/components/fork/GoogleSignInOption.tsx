import { T } from "gt-react";
import { useEffect, useState } from "react";

import { Button } from "~/components/ui/button";

/** Offers Sign in with Google above the pairing form when this server has it switched on. */
export function GoogleSignInOption() {
  const [available, setAvailable] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the server once which sign-in methods it offers
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/auth/google/available", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { google?: unknown } | null) => {
        if (!cancelled) setAvailable(body?.google === true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  if (!available) return null;
  return (
    <div className="mt-6 space-y-3">
      <Button className="w-full" render={<a href="/api/auth/google/start" />}>
        <T>Sign in with Google</T>
      </Button>
      <p className="text-center text-muted-foreground text-xs">
        <T>or pair with a token</T>
      </p>
    </div>
  );
}
