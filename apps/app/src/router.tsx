import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
  useNavigate,
} from "@tanstack/react-router";
import { useCallback } from "react";
import { ConfirmAccountPage } from "./modules/auth/confirm-account-page";
import { ForgotPasswordPage } from "./modules/auth/forgot-password-page";
import { parseLinkToken } from "./modules/auth/link-token";
import { PrivateLayout } from "./modules/auth/private-layout";
import { ResetPasswordPage } from "./modules/auth/reset-password-page";
import { isSignedOutError, sessionQuery, wasReplaced } from "./modules/auth/session";
import { parseSignInNotice, type SignInNotice } from "./modules/auth/sign-in-notice";
import { SignInPage } from "./modules/auth/sign-in-page";
import { SignUpPage } from "./modules/auth/sign-up-page";
import { HomePage } from "./modules/home/home-page";
import { ErrorPage } from "./modules/shared/error-page";
import { Layout } from "./modules/shared/layout";
import { LoadingPage } from "./modules/shared/loading-page";
import { NotFoundPage } from "./modules/shared/not-found-page";

/** Where the private area sends someone without an active session. */
function signInPage(isReplaced: boolean) {
  const search: { notice?: SignInNotice } = isReplaced ? { notice: "signed-out-elsewhere" } : {};
  return { to: "/auth/sign-in", search, replace: true } as const;
}

/** Opens the private area for a session that has just started. */
function useOpenHome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useCallback(() => {
    // Nothing of an earlier user or session may stay.
    queryClient.removeQueries();
    return navigate({ to: "/app", replace: true });
  }, [navigate, queryClient]);
}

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
    const session = await context.queryClient.fetchQuery(sessionQuery).catch(() => null);
    if (session?.user) {
      throw redirect({ to: "/app", replace: true });
    }
    return { wasReplaced: session?.wasReplaced ?? false };
  },
});

const signUpRoute = createRoute({
  getParentRoute: () => visitorRoute,
  path: "/auth/sign-up",
  component: SignUpPage,
});

const signInRoute = createRoute({
  getParentRoute: () => visitorRoute,
  path: "/auth/sign-in",
  validateSearch: ({ notice }: Record<string, unknown>): { notice?: SignInNotice } => ({
    notice: parseSignInNotice(notice),
  }),
  component: function SignInRoute() {
    const { notice } = signInRoute.useSearch();
    // Someone who opens this page directly after being replaced learns the reason here.
    const { wasReplaced: isReplaced } = signInRoute.useRouteContext();
    const navigate = signInRoute.useNavigate();
    const removeNotice = useCallback(
      () => void navigate({ to: "/auth/sign-in", search: {}, replace: true }),
      [navigate],
    );
    return (
      <SignInPage
        notice={notice ?? (isReplaced ? "signed-out-elsewhere" : undefined)}
        removeNoticeFromAddress={removeNotice}
        onSignedIn={useOpenHome()}
      />
    );
  },
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => visitorRoute,
  path: "/auth/forgot-password",
  component: ForgotPasswordPage,
});

const confirmAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth/confirm-account",
  validateSearch: parseLinkToken,
  component: function ConfirmAccountRoute() {
    const { token } = confirmAccountRoute.useSearch();
    const navigate = confirmAccountRoute.useNavigate();
    const removeToken = useCallback(
      () => void navigate({ to: "/auth/confirm-account", search: {}, replace: true }),
      [navigate],
    );
    const openHome = useOpenHome();
    return (
      <ConfirmAccountPage
        token={token}
        removeTokenFromAddress={removeToken}
        onConfirmed={openHome}
      />
    );
  },
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth/reset-password",
  validateSearch: parseLinkToken,
  component: function ResetPasswordRoute() {
    const { token } = resetPasswordRoute.useSearch();
    const navigate = resetPasswordRoute.useNavigate();
    const queryClient = useQueryClient();
    const removeToken = useCallback(
      () => void navigate({ to: "/auth/reset-password", search: {}, replace: true }),
      [navigate],
    );
    const openSignIn = useCallback(async () => {
      await navigate({
        to: "/auth/sign-in",
        search: { notice: "password-changed" },
        replace: true,
      });
      // The reset ended the session. This page uses a query too, so they are removed afterwards.
      queryClient.removeQueries();
    }, [navigate, queryClient]);
    return (
      <ResetPasswordPage
        token={token}
        removeTokenFromAddress={removeToken}
        onPasswordChanged={openSignIn}
      />
    );
  },
});

/** The parent of every private page. The API also checks the session on every private request. */
const privateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  beforeLoad: async ({ context }) => {
    const { user, wasReplaced: isReplaced } = await context.queryClient.fetchQuery(sessionQuery);
    if (!user) {
      context.queryClient.removeQueries();
      throw redirect(signInPage(isReplaced));
    }
    return { user };
  },
  component: function PrivateRouteLayout() {
    const { user } = privateRoute.useRouteContext();
    const navigate = privateRoute.useNavigate();
    const queryClient = useQueryClient();
    const leave = useCallback(
      (isReplaced: boolean) => {
        queryClient.removeQueries();
        return navigate(signInPage(isReplaced));
      },
      [navigate, queryClient],
    );
    return <PrivateLayout email={user.email} onSignedOut={leave} />;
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
  visitorRoute.addChildren([signUpRoute, signInRoute, forgotPasswordRoute]),
  confirmAccountRoute,
  resetPasswordRoute,
  privateRoute.addChildren([homeRoute, unknownPrivateRoute]),
]);

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPendingComponent: LoadingPage,
    ...(history && { history }),
  });

  // Any private request can find out that the session has ended.
  const leaveWhenSignedOut = (error: unknown) => {
    if (isSignedOutError(error) && router.latestLocation.pathname.startsWith("/app")) {
      queryClient.removeQueries();
      void router.navigate(signInPage(wasReplaced(error)));
    }
  };
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "error") {
      leaveWhenSignedOut(event.action.error);
    }
  });
  queryClient.getMutationCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "error") {
      leaveWhenSignedOut(event.action.error);
    }
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
