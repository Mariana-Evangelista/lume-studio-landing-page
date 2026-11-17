import { createHashHistory, type History, type Listener } from "history";
import { useMemo } from "react";
import { Studio } from "sanity";

import type { StudioSettings } from "../../types/global";
import { createStudioConfig } from "../studio-config";

/**
 * Sanity expects a `history.listen(location)` callback while the `history`
 * package emits `{ action, location }`. This adapter keeps hash routing inside
 * the prerendered /admin page so Studio deep links never request site routes.
 */
const createStudioHashHistory = (): History => {
  const history = createHashHistory();

  return {
    get action() {
      return history.action;
    },
    get location() {
      return history.location;
    },
    createHref: history.createHref,
    get push() {
      return history.push;
    },
    get replace() {
      return history.replace;
    },
    get go() {
      return history.go;
    },
    get back() {
      return history.back;
    },
    get forward() {
      return history.forward;
    },
    get block() {
      return history.block;
    },
    listen(listener: Listener) {
      return history.listen(({ location }) => {
        (listener as unknown as (value: unknown) => void)(location);
      });
    },
  };
};

interface AdminStudioProps {
  settings: StudioSettings;
}

/**
 * Client-only Studio island. It reuses the same config builder as
 * `sanity.config.ts`, with the server-resolved settings passed as props so no
 * process environment has to exist in the browser bundle.
 */
export default function AdminStudio({ settings }: AdminStudioProps) {
  const config = useMemo(() => createStudioConfig(settings), [settings]);
  const history = useMemo(() => createStudioHashHistory(), []);

  return (
    <div className="h-dvh w-full overflow-auto">
      <Studio config={config} unstable_history={history} />
    </div>
  );
}
