import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { useCallback } from "react";
import { ConfirmAccountPage } from "./modules/auth/confirm-account-page";
import { sessionQuery } from "./modules/auth/session";
import { SignUpPage } from "./modules/auth/sign-up-page";
import { HomePage } from "./modules/home/home-page";
import { ErrorPage } from "./modules/shared/error-page";
import { Layout } from "./modules/shared/layout";
import { LoadingPage } from "./modules/shared/loading-page";
import { NotFoundPage } from "./modules/shared/not-found-page";

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Layout,
  notFoundComponent: NotFoundPage,
});

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/app", replace: true });
  },
});

/** Pages that are of no use to a signed-in user. Pages opened from email links do not go here. */
const visitorRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "visitor",
  beforeLoad: async ({ context }) => {
    // When the check fails, the page still opens.
    const user = await context.queryClient.fetchQuery(sessionQuery).catch(() => null);
    if (user) {
      throw redirect({ to: "/app", replace: true });
    }
  },
});

const signUpRoute = createRoute({
  getParentRoute: () => visitorRoute,
  path: "/auth/sign-up",
  component: SignUpPage,
});

const confirmAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth/confirm-account",
  validateSearch: ({ token }: Record<string, unknown>): { token?: string } => ({
    token: typeof token === "string" && token !== "" ? token : undefined,
  }),
  component: function ConfirmAccountRoute() {
    const { token } = confirmAccountRoute.useSearch();
    const navigate = confirmAccountRoute.useNavigate();
    const removeToken = useCallback(
      () => void navigate({ to: "/auth/confirm-account", search: {}, replace: true }),
      [navigate],
    );
    const openHome = useCallback(() => navigate({ to: "/app", replace: true }), [navigate]);
    return (
      <ConfirmAccountPage
        token={token}
        removeTokenFromAddress={removeToken}
        onConfirmed={openHome}
      />
    );
  },
});

/** The parent of every private page. The API also checks the session on every private request. */
const privateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.fetchQuery(sessionQuery);
    if (!user) {
      throw redirect({ to: "/auth/sign-up", replace: true });
    }
    return { user };
  },
  errorComponent: ErrorPage,
});

const homeRoute = createRoute({
  getParentRoute: () => privateRoute,
  path: "/",
  component: function HomeRoute() {
    const { user } = homeRoute.useRouteContext();
    return <HomePage firstName={user.firstName} />;
  },
});

/** Without this route, the router would skip the session check for unknown private addresses. */
const unknownPrivateRoute = createRoute({
  getParentRoute: () => privateRoute,
  path: "$",
  component: NotFoundPage,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  visitorRoute.addChildren([signUpRoute]),
  confirmAccountRoute,
  privateRoute.addChildren([homeRoute, unknownPrivateRoute]),
]);

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPendingComponent: LoadingPage,
    ...(history && { history }),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
