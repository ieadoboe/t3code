import { createFileRoute } from "@tanstack/react-router";

import { LayersPage } from "../components/fork/LayersPage";

export const Route = createFileRoute("/_chat/layers")({
  component: LayersPage,
});
